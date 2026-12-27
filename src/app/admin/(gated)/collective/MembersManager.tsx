"use client";

import { useCallback, useState, useTransition } from "react";
import { Button, Card, EmptyState, PageHeader, StatusPill } from "@realiizlabs/admin/shell";
import { inviteMember, removeMember, resendInvite, reviewWall, sendPasswordReset, setMemberStatus, type AdminMember, type RosterRow } from "@/lib/members/admin-actions";
import RosterPanel from "./RosterPanel";
import RowMenu from "./RowMenu";
import CollectiveTabs from "./CollectiveTabs";
import { profileProgress } from "@/lib/members/profile";
import { formatPhone } from "@/lib/phone";

type MemberRow = AdminMember;

/**
 * The Members screen inside Studio, built from Studio's own pieces (PageHeader, Tabs, the
 * rz-table, StatusPill) so it matches the Connection Wall and every other list (Ed, 2026-10-28).
 */
type Filter = "all" | "active" | "paused" | "waiting";

const fullName = (m: MemberRow) => [m.first_name, m.last_name].filter(Boolean).join(" ") || m.email;
/** "Dec 22", with the year only when it isn't this year: keeps the Invited column narrow. */
const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
};

export default function MembersManager({
  initial,
  configured,
  loadError,
  roster = [],
  rosterError = null,
  tabs = false,
}: {
  initial: MemberRow[];
  configured: boolean;
  loadError: string | null;
  roster?: RosterRow[];
  rosterError?: string | null;
  /** Members · Wall order · Referrals, under the page header (Ed, 2026-12-25), given this tab's buttons. */
  tabs?: boolean;
}) {
  const [members, setMembers] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [waiting, setWaiting] = useState(roster.length);
  const onCount = useCallback((n: number) => setWaiting(n), []);
  const [inviting, setInviting] = useState(false);
  const [importing, setImporting] = useState(false);

  if (!configured) {
    return (
      <>
        <PageHeader eyebrow="People/members" title="Members" />
        <Card title="The members database isn’t connected yet">
          <p>Add these to the site’s environment variables (Vercel → Settings → Environment Variables), then redeploy:</p>
          <ul className="mt-2 list-disc pl-6 font-mono text-sm">
            <li>NEXT_PUBLIC_MEMBERS_SUPABASE_URL</li>
            <li>NEXT_PUBLIC_MEMBERS_SUPABASE_ANON_KEY</li>
            <li>MEMBERS_SUPABASE_SERVICE_ROLE_KEY</li>
          </ul>
        </Card>
      </>
    );
  }

  const needle = q.trim().toLowerCase();
  const shown = members
    .filter((m) => filter === "all" || m.status === filter)
    .filter((m) => !needle || `${m.first_name} ${m.last_name} ${m.email} ${m.role} ${m.business ?? ""}`.toLowerCase().includes(needle));
  const count = (s: "active" | "paused") => members.filter((m) => m.status === s).length;

  const invite = (form: HTMLFormElement) => {
    const data = new FormData(form);
    start(async () => {
      const res = await inviteMember(data);
      setMsg(res.ok ? { ok: true, text: res.message ?? "Invite sent." } : { ok: false, text: res.error });
      if (res.ok) {
        form.reset();
        window.location.reload(); // pick up the new row (the server revalidated the list)
      }
    });
  };

  const status = (m: MemberRow, s: "active" | "paused") =>
    start(async () => {
      const res = await setMemberStatus(m.id, s);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      setMembers((list) => list.map((x) => (x.id === m.id ? { ...x, status: s } : x)));
      setMsg({ ok: true, text: s === "paused" ? `${m.first_name || m.email} is paused. They can sign in but see nothing.` : `${m.first_name || m.email} is active again.` });
    });

  const remove = (m: MemberRow) => {
    if (!window.confirm(`Remove ${m.first_name || m.email} completely? This deletes their login, profile, check-ins and RSVPs. To keep them for later, Pause instead.`)) return;
    start(async () => {
      const res = await removeMember(m.id);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      setMembers((list) => list.filter((x) => x.id !== m.id));
      setMsg({ ok: true, text: `${m.first_name || m.email} was removed.` });
    });
  };

  // Resend an invite (not set up yet) or send a password reset (set up, forgot it). Ed, 2026-11-07.
  const email = (m: MemberRow, kind: "invite" | "reset") => {
    if (kind === "reset" && !window.confirm(`Send ${m.first_name || m.email} an email to choose a new password?`)) return;
    start(async () => {
      const res = kind === "invite" ? await resendInvite(m.id) : await sendPasswordReset(m.id);
      setMsg(res.ok ? { ok: true, text: res.message ?? "Sent." } : { ok: false, text: res.error });
    });
  };

  // The public wall (Ed, 2026-12-21: "george must approve first"). Approving shows them on the
  // wall straight from their own profile; declining or taking them off keeps them off.
  const wall = (m: MemberRow, decision: "approved" | "declined" | "pending") =>
    start(async () => {
      const res = await reviewWall(m.id, decision);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      setMembers((list) => list.map((x) => (x.id === m.id ? { ...x, wall_review: decision === "pending" ? null : decision } : x)));
      setMsg({ ok: true, text: res.message ?? "Saved." });
    });
  const requests = members.filter((m) => m.status === "active" && m.on_wall && !m.wall_review);


  return (
    <>
      <PageHeader
        eyebrow="People/members"
        title="Members"
        subtitle="The Plex Collective. Invite someone once their membership is paid; they get an email to set up their account. Pause a membership that lapses; they keep their profile but see nothing."
      />
      {/* Import and Invite belong to the Members tab: on the tab row's right (Ed, 2026-12-25). */}
      {tabs && (
        <CollectiveTabs
          view="members"
          actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => { setImporting((v) => !v); setInviting(false); }}>
              {importing ? "Close import" : "Import list"}
            </Button>
            <Button size="sm" variant="primary" onClick={() => { setInviting((v) => !v); setImporting(false); }}>
              {inviting ? "Close" : "Invite member"}
            </Button>
          </>
          }
        />
      )}

      {inviting && (
        <form
          className="mb-6"
          onSubmit={(e) => {
            e.preventDefault();
            invite(e.currentTarget);
          }}
        >
          <Card title="Invite a member">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="acct-field">
                <label htmlFor="inv-first" className="acct-label">First name</label>
                <input id="inv-first" name="first_name" required className="acct-input" />
              </div>
              <div className="acct-field">
                <label htmlFor="inv-last" className="acct-label">Last name</label>
                <input id="inv-last" name="last_name" className="acct-input" />
              </div>
              <div className="acct-field">
                <label htmlFor="inv-role" className="acct-label">What they do</label>
                <input id="inv-role" name="role" placeholder="Producer, vocalist…" className="acct-input" />
              </div>
              <div className="acct-field">
                <label htmlFor="inv-email" className="acct-label">Email</label>
                <input id="inv-email" name="email" type="email" required className="acct-input" />
              </div>
              <div className="acct-field">
                <label htmlFor="inv-phone" className="acct-label">Phone</label>
                <input
                  id="inv-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  placeholder="(609) 555-0123"
                  maxLength={14}
                  className="acct-input"
                  onChange={(e) => {
                    e.currentTarget.value = formatPhone(e.currentTarget.value);
                  }}
                />
              </div>
              <div className="acct-field">
                <label htmlFor="inv-business" className="acct-label">Business</label>
                <input id="inv-business" name="business" maxLength={120} className="acct-input" />
              </div>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <Button type="submit" variant="primary" disabled={pending}>
                {pending ? "Sending…" : "Send invite"}
              </Button>
              <span className="text-sm" style={{ color: "var(--text-muted)" }}>Just the basics. They’ll get an email to choose a password, then a short welcome walks them through their profile.</span>
            </div>
          </Card>
        </form>
      )}

      {msg && (
        <p role="status" className={`mb-4 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>
          {msg.text}
        </p>
      )}
      {loadError && <p className="mb-4 text-sm text-red-600">Couldn’t load the list: {loadError}</p>}

      {/* Below the invite form (Ed, 2026-12-22): the form opens at the top, the list waits under it. */}
      {/* One filter row (Ed, 2026-12-25, option A): All · Active · Paused · Waiting to join, and a
          search. "Waiting to join" is the imported list, shown in place of the members table. */}
      {/* The same list controls as Studio's own lists (Studio Productions): search, then the switch. */}
      <div className="rz-listctl mb-5">
        <input
          type="search"
          className="rz-listctl__search"
          style={{ width: 300 }}
          placeholder="Search members"
          aria-label="Search members"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          disabled={filter === "waiting"}
        />
        <div className="rz-modeseg" role="tablist" aria-label="Show">
          {(
            [
              ["all", "All", members.length],
              ["active", "Active", count("active")],
              ["paused", "Paused", count("paused")],
              ["waiting", "Waiting to join", waiting],
            ] as const
          ).map(([id, text, n]) => (
            <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)}>
              {text} <span style={{ color: "var(--text-muted)" }}>{n}</span>
            </button>
          ))}
        </div>
      </div>

      <RosterPanel
        importing={importing}
        onCloseImport={() => setImporting(false)}
        initial={roster}
        rosterError={rosterError}
        memberEmails={members.map((m) => m.email)}
        showList={filter === "waiting"}
        onCount={onCount}
      />

      {filter !== "waiting" && requests.length > 0 && (
        <div className="mb-6">
          <Card title={<>Asking to be on the public wall <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>{requests.length}</span></>}>
            <p className="mb-4 text-sm" style={{ color: "var(--text-muted)" }}>
              Approve and they appear on the Connection Wall within a few minutes, exactly as shown here. Never their contact details.
            </p>
            <ul className="grid gap-4">
              {requests.map((m) => (
                <li key={m.id} className="flex gap-4 rounded-lg border p-4" style={{ borderColor: "var(--border)" }}>
                  {m.portrait_url || m.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a member's own upload, any host in the avatars bucket
                    <img src={(m.portrait_url || m.photo_url) ?? ""} alt="" className="h-28 w-[90px] shrink-0 rounded object-cover grayscale" />
                  ) : (
                    <div className="grid h-28 w-[90px] shrink-0 place-items-center rounded text-xs" style={{ background: "var(--surface-2)", color: "var(--text-muted)" }}>
                      No portrait
                    </div>
                  )}
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold" style={{ color: "var(--text-primary)" }}>
                      {fullName(m)}
                      {m.role && <span className="font-normal" style={{ color: "var(--text-muted)" }}> · {m.role}</span>}
                    </p>
                    {m.bio && <p className="mt-1">{m.bio}</p>}
                    {m.offers && <p className="mt-1"><span style={{ color: "var(--text-muted)" }}>Offers: </span>{m.offers}</p>}
                    {m.looking && <p className="mt-0.5"><span style={{ color: "var(--text-muted)" }}>Looking for: </span>{m.looking}</p>}
                    {profileProgress(m).missing.length > 0 && (
                      <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>Still missing: {profileProgress(m).missing.join(", ").toLowerCase()}</p>
                    )}
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" variant="primary" disabled={pending} onClick={() => wall(m, "approved")}>Approve</Button>
                      <Button size="sm" variant="secondary" disabled={pending} onClick={() => wall(m, "declined")}>Not now</Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {filter === "waiting" ? null : members.length === 0 ? (
        <EmptyState title="No members yet">Invite the first one above.</EmptyState>
      ) : (
        <>
          <div className="rz-table-wrap">
            <table className="rz-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th className="rz-fit">Invited</th>
                  <th className="rz-fit">Status</th>
                  <th className="rz-fit">Public wall</th>
                  <th className="rz-fit" />
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="rz-muted">Nobody matches that.</td>
                  </tr>
                ) : (
                  shown.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <span>{fullName(m)}</span>
                        {(m.role || m.business) && <span className="rz-muted"> · {[m.role, m.business].filter(Boolean).join(", ")}</span>}
                        <div className="rz-muted rz-slug">{m.email}</div>
                      </td>
                      <td className="rz-muted rz-fit" title={m.invited_by ? `Invited by ${m.invited_by}` : undefined}>
                        {fmtDate(m.created_at)}
                      </td>
                      <td className="rz-fit">
                        {m.status !== "active" ? (
                          <StatusPill tone="neutral">Paused</StatusPill>
                        ) : m.pending ? (
                          <StatusPill tone="warn" title="Invited, but hasn’t set up their account yet">Invited</StatusPill>
                        ) : profileProgress(m).percent < 100 ? (
                          <ProfileBar percent={profileProgress(m).percent} missing={profileProgress(m).missing} />
                        ) : (
                          <StatusPill tone="up">Profile complete</StatusPill>
                        )}
                      </td>
                      <td className="rz-fit">
                        {/* One switch (Ed, 2026-12-23: the pill plus "Take off" was cramped). On = shown on the
                            public wall. Only someone who asked for it in their profile can be switched on. */}
                        <label className="rz-switch" title={!m.on_wall ? "They haven't asked to be on the wall in their profile" : m.wall_review === "approved" ? "On the public wall. Switch off to take them off." : "Switch on to show them on the public wall"}>
                          <input
                            type="checkbox"
                            role="switch"
                            aria-label={`Show ${fullName(m)} on the public wall`}
                            checked={m.on_wall && m.wall_review === "approved"}
                            disabled={pending || !m.on_wall}
                            onChange={(e) => wall(m, e.target.checked ? "approved" : "declined")}
                          />
                          <span className="rz-switch__track" aria-hidden="true"><span className="rz-switch__thumb" /></span>
                          {m.on_wall && !m.wall_review && <StatusPill tone="warn">Asked</StatusPill>}
                          {!m.on_wall && <span className="rz-muted text-[12px]">Not asked</span>}
                        </label>
                      </td>
                      <td className="rz-fit">
                        <RowMenu
                          label={`Actions for ${fullName(m)}`}
                          disabled={pending}
                          items={[
                            ...(m.status === "active"
                              ? [m.pending
                                  ? { label: "Resend invite", onClick: () => email(m, "invite") }
                                  : { label: "Send password reset", onClick: () => email(m, "reset") }]
                              : []),
                            m.status === "active" ? { label: "Pause membership", onClick: () => status(m, "paused") } : { label: "Reactivate", onClick: () => status(m, "active") },
                            { label: "Remove…", onClick: () => remove(m), danger: true },
                          ]}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

/** "Joined" with a slim bar for how complete their profile is (Ed, 2026-12-23), not one long pill. */
function ProfileBar({ percent, missing }: { percent: number; missing: string[] }) {
  return (
    <span className="inline-flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)]" title={missing.length ? `Missing: ${missing.join(", ")}` : undefined}>
      Joined
      <span className="relative inline-block h-[5px] w-16 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden="true">
        <span className="absolute inset-y-0 left-0 rounded-full bg-[var(--signal)]" style={{ width: `${percent}%` }} />
      </span>
      <span className="tabular-nums text-[var(--text-muted)]">{percent}%</span>
    </span>
  );
}
