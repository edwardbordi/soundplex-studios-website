"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CATEGORIES, categoriesOf } from "../../../../lib/members/categories";
import { startConversation } from "../../../../lib/members/messages";
import { loadFavorites, setFavorite } from "../../../../lib/members/favorites";
import StarButton from "../../StarButton";
import { usePresence, type Presence } from "../../../../lib/members/presence";
import { ROOMS } from "../../../../lib/venue/data";
import { linkHref } from "../../../../lib/members/full-profile";
import { isWebsite, socialHref } from "../../../../lib/social";
import ContactIcons from "../../ContactIcons";
import MemberCard from "../../MemberCard";
import PresenceAvatar from "../PresenceAvatar";
import { useLevels } from "../../LevelBadges";
import FilterPanel, { ActiveFilters, filterCount, toggleIn, type FilterSel } from "../FilterPanel";
import { Em, PANEL, PageHead } from "../shared";

/** The card's foot: where they are right now, if they're at the Plex (and let members see). */
function presenceNote(at: Presence | undefined) {
  if (!at) return undefined;
  const room = ROOMS.find((r) => r.id === at.room)?.name ?? "the Plex";
  return (
    <>
      <span className={`h-2 w-2 shrink-0 rounded-full ${at.kind === "here" ? "bg-[#4cc773]" : "bg-[#d4a030]"}`} aria-hidden="true" />
      {at.kind === "here" ? `At the Plex · ${room}` : `On the way · ${room}`}
    </>
  );
}

/** Members: the Plex Collective as cards, searchable by name, what they do, offer or look for. */
export type DirMember = {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
  business?: string | null;
  offers: string;
  looking: string;
  photo_url: string | null;
  socials: string[];
  /** Full profile (2026-12-22): service tags and their own website. */
  services: string[];
  website?: string | null;
  phone: string | null;
  contact_email: string | null;
  /** Whether I can message them right now (their privacy settings and blocks). */
  can_message: boolean;
};

const whereLabel = (v: string) => (v === "here" ? "At the Plex now" : v === "onway" ? "On their way" : `In ${ROOMS.find((r) => r.id === v)?.name ?? v}`);
const catLabel = (v: string) => CATEGORIES.find((c) => c.id === v)?.label ?? v;

/** Cards or a compact list (Ed, 2026-12-22), remembered on this device. */
type View = "cards" | "list";
const VIEW_KEY = "sp-members-view";
const TOGGLE = "grid h-[42px] w-[42px] place-items-center transition-colors";

export default function Directory({ list, meId }: { list: DirMember[]; meId: string }) {
  const router = useRouter();
  const [view, setView] = useState<View>("cards");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "list") queueMicrotask(() => setView("list"));
    } catch {
      /* cards */
    }
  }, []);
  const pickView = (v: View) => {
    setView(v);
    setOpen(null);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* this visit only */
    }
  };
  const presence = usePresence();
  const { levels, byMember } = useLevels();
  const holds = (m: DirMember, levelId: string) => (byMember.get(m.id) ?? []).some((x) => x.level.id === levelId);
  const [q, setQ] = useState("");
  // My people (Ed, 2026-12-28): stars, private to you. null until the favorites migration has run.
  const [favs, setFavs] = useState<Set<string> | null>(null);
  useEffect(() => {
    void loadFavorites().then(setFavs);
  }, []);
  const toggleFav = async (id: string) => {
    if (!favs) return;
    const on = !favs.has(id);
    const flip = (yes: boolean) =>
      setFavs((f) => {
        const next = new Set(f);
        if (yes) next.add(id);
        else next.delete(id);
        return next;
      });
    flip(on);
    if (!(await setFavorite(id, on))) flip(!on);
  };
  const starFor = (m: DirMember) => (favs && m.id !== meId ? { on: favs.has(m.id), onToggle: () => void toggleFav(m.id) } : undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<{ id: string; text: string } | null>(null);
  // Opens (or starts) your private conversation with them.
  const message = async (id: string) => {
    setErr(null);
    setBusy(id);
    const r = await startConversation(id);
    if (r.ok) return router.push(`/members/messages/${r.id}`);
    setBusy(null);
    setErr({ id, text: r.error });
  };

  // ── Filters (Ed, 2026-10-31): where they are, what they offer / look for, what they do ──
  const [flt, setFlt] = useState<FilterSel>({});
  const [panel, setPanel] = useState(false);
  const facts = useMemo(
    () => new Map(list.map((m) => [m.id, { offers: categoriesOf(`${m.role} ${m.offers}`), looking: categoriesOf(m.looking), role: m.role.trim() }])),
    [list],
  );
  // Every service tag in use, most common first, for the "Services" filter.
  const services = useMemo(() => {
    const n = new Map<string, { label: string; count: number }>();
    for (const m of list) for (const s of m.services) {
      const k = s.toLowerCase();
      n.set(k, { label: n.get(k)?.label ?? s, count: (n.get(k)?.count ?? 0) + 1 });
    }
    return [...n.entries()].sort((a, b) => b[1].count - a[1].count || a[1].label.localeCompare(b[1].label)).map(([k, v]) => ({ k, label: v.label }));
  }, [list]);

  const passes = (m: DirMember, f: FilterSel, skip?: string) => {
    const x = facts.get(m.id);
    if (!x) return true;
    const at = presence.get(m.id);
    const on = (k: string) => (k === skip ? [] : (f[k] ?? []));
    if (on("offers").length && !on("offers").some((c) => x.offers.has(c))) return false;
    if (on("looking").length && !on("looking").some((c) => x.looking.has(c))) return false;
    if (on("services").length && !on("services").some((k) => m.services.some((s) => s.toLowerCase() === k))) return false;
    if (on("where").length && !on("where").some((w) => (w === "here" ? at?.kind === "here" : w === "onway" ? at?.kind === "on_way" : at?.kind === "here" && at.room === w))) return false;
    if (on("msg").length && !m.can_message) return false;
    if (on("fav").length && !favs?.has(m.id)) return false;
    if (on("level").length && !on("level").some((l) => holds(m, l))) return false;
    return true;
  };

  const needle = q.trim().toLowerCase();
  const searched = needle ? list.filter((m) => [m.first_name, m.last_name, m.role, m.business ?? "", m.offers, m.looking, ...m.services].join(" ").toLowerCase().includes(needle)) : list;
  const shown = searched.filter((m) => passes(m, flt));
  // Counts next to each option: how many you'd see if you ticked it (the other groups still apply).
  const countFor = (key: string, test: (m: DirMember) => boolean) => searched.filter((m) => passes(m, flt, key) && test(m)).length;
  const active = filterCount(flt);

  const chips = [
    ...(flt.where ?? []).map((v) => ({ key: "where", v, label: whereLabel(v) })),
    ...(flt.offers ?? []).map((v) => ({ key: "offers", v, label: `Offers: ${catLabel(v)}` })),
    ...(flt.looking ?? []).map((v) => ({ key: "looking", v, label: `Looking for: ${catLabel(v)}` })),
    ...(flt.services ?? []).map((v) => ({ key: "services", v, label: services.find((s) => s.k === v)?.label ?? v })),
    ...(flt.msg ?? []).map((v) => ({ key: "msg", v, label: "Open to messages" })),
    ...(flt.fav ?? []).map((v) => ({ key: "fav", v, label: "My people" })),
    ...(flt.level ?? []).map((v) => ({ key: "level", v, label: levels.find((l) => l.id === v)?.name ?? "Level" })),
  ];

  return (
    <>
      <PageHead
        eyebrow="The Plex Collective"
        title={
          <>
            The <Em>members.</Em>
          </>
        }
        sub={`${list.length} member${list.length === 1 ? "" : "s"}. Find a drummer, a designer, a co-host, a second set of ears.`}
        right={
          // On a phone, search gets the whole first line and the view switch and Filters sit under it
          // (Ed, 2026-12-27: the box was squeezed until its hint read "Search name, s").
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
            <label className="relative block min-w-0 basis-full sm:w-72 sm:flex-none sm:basis-auto">
              <span className="sr-only">Search members</span>
              <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--mx-faint)" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name, skill, need…"
                className="w-full rounded-[4px] border border-(--mx-line-strong) bg-(--mx-field) py-2.5 pl-9 pr-3 text-[15px] text-(--mx-text) outline-none placeholder:text-(--mx-faint) focus:border-(--mx-gold)"
              />
            </label>
            <div className="flex shrink-0 overflow-hidden rounded-[4px] border border-(--mx-line-strong)" role="group" aria-label="Show members as">
              <button type="button" onClick={() => pickView("cards")} aria-pressed={view === "cards"} title="Cards" className={`${TOGGLE} ${view === "cards" ? "bg-(--mx-raised) text-(--mx-gold-text)" : "text-(--mx-faint) hover:text-(--mx-text)"}`}>
                <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
                  <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
                  <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
                  <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
                </svg>
                <span className="sr-only">Cards</span>
              </button>
              <button type="button" onClick={() => pickView("list")} aria-pressed={view === "list"} title="List" className={`${TOGGLE} border-l border-(--mx-line-strong) ${view === "list" ? "bg-(--mx-raised) text-(--mx-gold-text)" : "text-(--mx-faint) hover:text-(--mx-text)"}`}>
                <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
                </svg>
                <span className="sr-only">List</span>
              </button>
            </div>
            <FilterPanel
              open={panel}
              setOpen={setPanel}
              title="Filter members"
              noun="member"
              resultCount={shown.length}
              selected={flt}
              onToggle={(k, v) => setFlt((f) => toggleIn(f, k, v))}
              onClear={() => setFlt({})}
              groups={[
                ...(favs ? [{ key: "fav", title: "My people", options: [{ v: "fav", label: "People I starred", n: countFor("fav", (m) => favs.has(m.id)) }] }] : []),
                ...(levels.length
                  ? [{ key: "level", title: "Membership level", options: levels.map((l) => ({ v: l.id, label: l.name, n: countFor("level", (m) => holds(m, l.id)) })) }]
                  : []),
                {
                  key: "where",
                  title: "Where they are",
                  options: [
                    { v: "here", label: "At the Plex now", n: countFor("where", (m) => presence.get(m.id)?.kind === "here") },
                    ...ROOMS.map((r) => ({ v: r.id, label: `In ${r.name}`, n: countFor("where", (m) => presence.get(m.id)?.kind === "here" && presence.get(m.id)?.room === r.id) })),
                    { v: "onway", label: "On their way", n: countFor("where", (m) => presence.get(m.id)?.kind === "on_way") },
                  ],
                },
                { key: "offers", title: "Offers", options: CATEGORIES.map((c) => ({ v: c.id, label: c.label, n: countFor("offers", (m) => !!facts.get(m.id)?.offers.has(c.id)) })) },
                { key: "looking", title: "Looking for", options: CATEGORIES.map((c) => ({ v: c.id, label: c.label, n: countFor("looking", (m) => !!facts.get(m.id)?.looking.has(c.id)) })) },
                ...(services.length
                  ? [{ key: "services", title: "Services", options: services.map((s) => ({ v: s.k, label: s.label, n: countFor("services", (m) => m.services.some((x) => x.toLowerCase() === s.k)) })) }]
                  : []),
                { key: "msg", title: "Messages", options: [{ v: "open", label: "Open to messages from me", n: countFor("msg", (m) => m.can_message) }] },
              ]}
            />
          </div>
        }
      />

      <ActiveFilters chips={chips} onRemove={(k, v) => setFlt((f) => toggleIn(f, k, v))} onClear={() => setFlt({})} />

      {shown.length === 0 ? (
        <div className={`${PANEL} p-8 text-center text-(--mx-muted)`}>{needle || active ? "No one matches. Try fewer filters or a different search." : "No members yet."}</div>
      ) : view === "list" ? (
        // The list (Ed, 2026-12-22): one row each, contact icons on the right. Tap a row for the full card.
        <ul className={`${PANEL} divide-y divide-(--mx-line) overflow-hidden`}>
          {shown.map((m) => {
            const me = m.id === meId;
            const name = `${m.first_name} ${m.last_name}`.trim();
            const site = m.website ? null : m.socials.find((x) => isWebsite(x));
            const isOpen = open === m.id;
            const note = presenceNote(presence.get(m.id));
            return (
              <li key={m.id}>
                <div className="flex items-center gap-4 px-4 py-3 sm:px-5">
                  <button type="button" onClick={() => setOpen(isOpen ? null : m.id)} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <PresenceAvatar id={m.id} photo={m.photo_url} name={m.first_name} size={44} bg="var(--mx-raised)" />
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-medium text-(--mx-text)">
                        {name}
                        {/* The same chip as the member card (Ed, 2026-12-27: not "(you)" in plain text). */}
                        {me ? <span className="ml-2 inline-block rounded-[3px] bg-(--mx-hover) px-1.5 py-px align-middle text-[11px] uppercase tracking-wider text-(--mx-muted)">You</span> : null}
                      </span>
                      <span className="block truncate text-[13.5px] text-(--mx-gold-text)">{[m.role, m.business].filter(Boolean).join(" · ")}</span>
                      {m.services.length ? (
                        <span className="block truncate text-[13px] text-(--mx-muted) max-sm:hidden">{m.services.join(" · ")}</span>
                      ) : m.offers ? (
                        <span className="block truncate text-[13px] text-(--mx-muted) max-sm:hidden">Offers: {m.offers}</span>
                      ) : null}
                      {note ? <span className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-(--mx-faint)">{note}</span> : null}
                    </span>
                  </button>
                  {starFor(m) ? <StarButton on={starFor(m)!.on} name={m.first_name || name} onToggle={starFor(m)!.onToggle} /> : null}
                  <div className="shrink-0 max-sm:hidden">
                    <ContactIcons
                      name={m.first_name || name}
                      phone={m.phone}
                      email={m.contact_email}
                      canMessage={!me && m.can_message}
                      onMessage={() => void message(m.id)}
                      busy={busy === m.id}
                      website={linkHref(m.website) ?? (site ? socialHref(site) : null)}
                    />
                  </div>
                </div>
                {err?.id === m.id && !isOpen ? <p className="px-5 pb-3 text-[13px] text-[#e2735e]">{err.text}</p> : null}
                {isOpen ? (
                  <div className="px-4 pb-4 sm:px-5">
                    <MemberCard
                      m={m}
                      you={me}
                      canMessage={!me && m.can_message}
                      onMessage={() => void message(m.id)}
                      busy={busy === m.id}
                      error={err?.id === m.id ? err.text : undefined}
                      editHref={me ? "/members/settings" : undefined}
                      note={note}
                      profileHref={`/members/directory/${m.id}`}
                      star={starFor(m)}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        // Masonry (Ed, 2026-10-31): each card is as tall as its own content, packed into
        // columns (1 on phones, 2 on tablets, 3 on wide screens).
        <ul className="columns-1 gap-5 sm:columns-2 xl:columns-3">
          {shown.map((m) => {
            const me = m.id === meId;
            // The same card as the Settings preview (MemberCard, Ed 2026-10-31). Message only if
            // they allow it; your own card shows Edit profile instead.
            return (
              <li key={m.id} className="mb-5 break-inside-avoid">
                <MemberCard
                  m={m}
                  you={me}
                  canMessage={!me && m.can_message}
                  onMessage={() => void message(m.id)}
                  busy={busy === m.id}
                  error={err?.id === m.id ? err.text : undefined}
                  editHref={me ? "/members/settings" : undefined}
                  note={presenceNote(presence.get(m.id))}
                  profileHref={`/members/directory/${m.id}`}
                  star={starFor(m)}
                />
              </li>
            );
          })}
        </ul>
      )}
      {list.length <= 1 && <p className="mt-6 text-[13.5px] text-(--mx-faint)">As George invites members, they’ll show up here.</p>}
    </>
  );
}
