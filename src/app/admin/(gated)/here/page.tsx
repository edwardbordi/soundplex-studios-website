import { PageHeader } from "@realiizlabs/admin/shell";
import { studio } from "@/lib/admin/studio";
import { membersAdmin, membersAdminConfigured } from "@/lib/members/server";
import { SITE_TIMEZONE } from "@/lib/site-config";
import { RefreshButton } from "./RefreshButton";

/**
 * Studio → Who's here (Ed, 2026-12-20): for George (and Ed) only. Everyone in the building right
 * now, by room, by name, INCLUDING members hidden from other members; then each member's visits
 * over the last 30 days. Reads with the service role (Studio's admin gate first), so nothing here
 * is ever sent to a member. Visit history comes from public.check_in_log (migration
 * 20261220000002), which a trigger fills as members check in, move and leave.
 */
export const dynamic = "force-dynamic";

const ROOM_NAMES: Record<string, string> = { "wood-room": "WoodRoom", "studio-a": "Studio A", "sound-lounge": "SoundLounge" };
const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("en-US", { timeZone: SITE_TIMEZONE, ...opts });
const time = (iso: string) => fmt(iso, { hour: "numeric", minute: "2-digit" });
const day = (iso: string) => fmt(iso, { weekday: "short", month: "short", day: "numeric" });
const hrs = (ms: number) => (ms < 3_600_000 ? `${Math.max(1, Math.round(ms / 60_000))} min` : `${(ms / 3_600_000).toFixed(1).replace(/\.0$/, "")} h`);

type Person = { id: string; first_name: string; last_name: string; show_me: boolean; status: string };
type Live = { member_id: string; room: string; kind: "here" | "on_way"; created_at: string; expires_at: string };
type Stay = { member_id: string; room: string; kind: string; started_at: string; expires_at: string | null; ended_at: string | null };

/** The page's data, read fresh on every visit (outside the component: it reads the clock). */
async function load() {
  const sb = membersAdmin();
  const now = Date.now();
  const since = new Date(now - 30 * 86_400_000).toISOString();
  const [{ data: liveRows }, { data: logRows, error: logErr }, { data: peopleRows }] = await Promise.all([
    sb.from("check_ins").select("member_id, room, kind, created_at, expires_at").gt("expires_at", new Date(now).toISOString()),
    sb.from("check_in_log").select("member_id, room, kind, started_at, expires_at, ended_at").gte("started_at", since).order("started_at", { ascending: false }).limit(2000),
    sb.from("members").select("id, first_name, last_name, show_me, status"),
  ]);
  return { now, liveRows, logRows, logErr, peopleRows };
}

export default async function WhosHerePage() {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) {
    return (
      <>
        <PageHeader title="Who's here" subtitle="The members project isn't connected yet." />
      </>
    );
  }
  const { now, liveRows, logRows, logErr, peopleRows } = await load();
  const people = new Map(((peopleRows ?? []) as Person[]).map((p) => [p.id, p]));
  const name = (id: string) => {
    const p = people.get(id);
    return p ? `${p.first_name} ${p.last_name}`.trim() : "Former member";
  };
  const live = (liveRows ?? []) as Live[];
  const stays = ((logRows ?? []) as Stay[]).filter((s) => s.kind === "here");
  const end = (s: Stay) => (s.ended_at ? Date.parse(s.ended_at) : s.expires_at ? Math.min(now, Date.parse(s.expires_at)) : now);

  // Per member: visits (days), time in the building, last seen.
  const byMember = new Map<string, { days: Set<string>; ms: number; last: string; rooms: Map<string, number> }>();
  for (const s of stays) {
    const m = byMember.get(s.member_id) ?? { days: new Set<string>(), ms: 0, last: s.started_at, rooms: new Map<string, number>() };
    m.days.add(day(s.started_at));
    const ms = Math.max(0, end(s) - Date.parse(s.started_at));
    m.ms += ms;
    m.rooms.set(s.room, (m.rooms.get(s.room) ?? 0) + ms);
    if (s.started_at > m.last) m.last = s.started_at;
    byMember.set(s.member_id, m);
  }
  const summary = [...byMember.entries()].sort((a, b) => b[1].last.localeCompare(a[1].last));

  const card = { borderColor: "var(--border)", background: "var(--surface-1)" } as const;
  const muted = { color: "var(--text-muted)" } as const;

  return (
    <>
      <PageHeader
        title="Who's here"
        subtitle={`Members in the building right now, and their visits over the last 30 days. Only you can see this page. Updated ${time(new Date(now).toISOString())}.`}
        actions={<RefreshButton />}
      />

      <section className="mb-8 grid gap-4 md:grid-cols-3">
        {Object.entries(ROOM_NAMES).map(([slug, room]) => {
          const inRoom = live.filter((l) => l.room === slug);
          const hereNow = inRoom.filter((l) => l.kind === "here");
          const coming = inRoom.filter((l) => l.kind === "on_way");
          return (
            <div key={slug} className="rounded-[var(--rz-radius,12px)] border p-5" style={card}>
              <p className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
                {room} <span className="text-sm font-normal" style={muted}>· {hereNow.length} here</span>
              </p>
              <ul className="mt-3 space-y-1.5 text-sm">
                {hereNow.map((l) => (
                  <li key={l.member_id} className="flex justify-between gap-3">
                    <span>
                      {name(l.member_id)}
                      {people.get(l.member_id)?.show_me === false && <span style={muted}> (hidden from members)</span>}
                    </span>
                    <span style={muted}>since {time(l.created_at)}</span>
                  </li>
                ))}
                {coming.map((l) => (
                  <li key={l.member_id} className="flex justify-between gap-3" style={muted}>
                    <span>{name(l.member_id)} (on the way)</span>
                    <span>{time(l.created_at)}</span>
                  </li>
                ))}
                {!inRoom.length && <li style={muted}>Nobody right now.</li>}
              </ul>
            </div>
          );
        })}
      </section>

      <section className="rounded-[var(--rz-radius,12px)] border p-5" style={card}>
        <p className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
          Visits, last 30 days
        </p>
        {logErr ? (
          <p className="mt-2 text-sm" style={muted}>
            Visit history starts once the check-in log is set up (supabase/migrations/20261220000002_check_in_log.sql).
          </p>
        ) : !summary.length ? (
          <p className="mt-2 text-sm" style={muted}>
            No check-ins yet. Visits show here as members check in.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left" style={muted}>
                  <th className="py-2 pr-4 font-medium">Member</th>
                  <th className="py-2 pr-4 font-medium">Days in</th>
                  <th className="py-2 pr-4 font-medium">Time in the building</th>
                  <th className="py-2 pr-4 font-medium">Mostly in</th>
                  <th className="py-2 font-medium">Last seen</th>
                </tr>
              </thead>
              <tbody>
                {summary.map(([id, m]) => {
                  const top = [...m.rooms.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
                  return (
                    <tr key={id} className="border-t" style={{ borderColor: "var(--border)" }}>
                      <td className="py-2 pr-4">{name(id)}</td>
                      <td className="py-2 pr-4">{m.days.size}</td>
                      <td className="py-2 pr-4">{hrs(m.ms)}</td>
                      <td className="py-2 pr-4">{top ? ROOM_NAMES[top] ?? top : ""}</td>
                      <td className="py-2">
                        {day(m.last)}, {time(m.last)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
