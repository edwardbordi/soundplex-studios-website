"use client";

import { Fragment, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Button, Card, EmptyState, PageHeader, StatusPill } from "@realiizlabs/admin/shell";
import { inviteByLink, inviteMember, memberInviteLink, removeMember, resendInvite, reviewWall, sendPasswordReset, setMemberStatus, type AdminMember, type RosterRow } from "@/lib/members/admin-actions";
import RosterPanel from "./RosterPanel";
import RowMenu from "./RowMenu";
import CollectiveTabs from "./CollectiveTabs";
import { profileProgress } from "@/lib/members/profile";
import { bulkLevel, setMemberLevel } from "@/lib/members/level-actions";
import type { Level, LevelAssignment } from "@/lib/members/levels";
import Check from "./Check";
import Dropdown from "./Dropdown";
import LevelChip from "./LevelChip";
import ColumnPicker from "./ColumnPicker";
import InviteButton, { type InviteMode } from "./InviteButton";
import { formatPhone } from "@/lib/phone";

type MemberRow = AdminMember;

/** The columns George can show or hide (Ed, 2026-12-27), remembered on this computer. */
type Col = "level" | "since" | "renews" | "invited" | "status" | "wall";
const COLS: { key: Col; label: string }[] = [
  { key: "level", label: "Level" },
  { key: "since", label: "Member since" },
  { key: "renews", label: "Renews" },
  { key: "invited", label: "Invited" },
  { key: "status", label: "Status" },
  { key: "wall", label: "Public wall" },
];
/** Shown until George picks his own (Ed, 2026-12-27): member, level, since and status. */
const DEFAULT_COLS: Col[] = ["level", "since", "status"];
const COLS_KEY = "sp-studio-member-cols-v2";

/**
 * The Members screen inside Studio, built from Studio's own pieces (PageHeader, Tabs, the
 * rz-table, StatusPill) so it matches the Connection Wall and every other list (Ed, 2026-10-28).
 */
type Filter = "all" | "active" | "paused" | "waiting";

const fullName = (m: MemberRow) => [m.first_name, m.last_name].filter(Boolean).join(" ") || m.email;
/** "Dec 22", with the year only when it isn't this year: keeps the Invited column narrow. */
const fmtDate = (iso: string) => {
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
};

export default function MembersManager({
  initial,
  configured,
  loadError,
  roster = [],
  rosterError = null,
  levels = [],
  assignments = [],
  tabs = false,
}: {
  initial: MemberRow[];
  configured: boolean;
  loadError: string | null;
  roster?: RosterRow[];
  rosterError?: string | null;
  /** Member levels (Ed, 2026-12-27): George's levels, and who holds which. */
  levels?: Level[];
  assignments?: LevelAssignment[];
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
  // Invite by link (Ed, 2026-12-27): which way the form sends, and the link it made.
  const inviteForm = useRef<HTMLFormElement>(null);
  const inviteMode = useRef<InviteMode>("email");
  const [madeLink, setMadeLink] = useState<{ link: string; expires: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);
  // "Copy invite link" from a row (Ed, 2026-12-27): shown above the list, copied when the browser allows.
  const [rowLink, setRowLink] = useState<{ link: string; expires: string; name: string; copied: boolean } | null>(null);
  const copyRowLink = (m: MemberRow) =>
    start(async () => {
      const res = await memberInviteLink(m.id);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      let ok = false;
      try {
        await navigator.clipboard.writeText(res.link);
        ok = true;
      } catch {
        ok = false;
      }
      setMsg(null);
      setRowLink({ ...res, copied: ok });
    });
  const [importing, setImporting] = useState(false);
  // ── Member levels (Ed, 2026-12-27) ──
  const [assigns, setAssigns] = useState(assignments);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkPick, setBulkPick] = useState<string>(levels[0]?.id ?? "");
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [inviteLevel, setInviteLevel] = useState<string>("");
  /** The member whose level is open for editing: the chosen level ("" = none) and its renewal date. */
  const [editing, setEditing] = useState<{ id: string; level: string; date: string; since: string } | null>(null);
  const [cols, setCols] = useState<Set<Col>>(() => new Set(DEFAULT_COLS));
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(COLS_KEY) ?? "null");
      if (Array.isArray(saved)) queueMicrotask(() => setCols(new Set(saved.filter((k: string) => COLS.some((c) => c.key === k)) as Col[])));
    } catch {
      /* the defaults */
    }
  }, []);
  const toggleCol = (k: Col) =>
    setCols((cur) => {
      const n = new Set(cur);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      try {
        localStorage.setItem(COLS_KEY, JSON.stringify([...n]));
      } catch {
        /* this visit only */
      }
      return n;
    });
  // Level columns only when levels exist.
  const has = (k: Col) => cols.has(k) && (levels.length > 0 || !["level", "since", "renews"].includes(k));
  const colCount = (levels.length > 0 ? 1 : 0) + 1 + COLS.filter((c) => has(c.key)).length + 1;
  const levelById = new Map(levels.map((l) => [l.id, l]));
  const levelsOf = (id: string) =>
    assigns
      .filter((a) => a.member_id === id && levelById.has(a.level_id))
      .map((a) => ({ a, l: levelById.get(a.level_id) as Level }))
      .sort((x, y) => x.l.position - y.l.position);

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
    .filter((m) => levelFilter === "all" || (levelFilter === "none" ? levelsOf(m.id).length === 0 : assigns.some((a) => a.member_id === m.id && a.level_id === levelFilter)))
    .filter((m) => !needle || `${m.first_name} ${m.last_name} ${m.email} ${m.role} ${m.business ?? ""}`.toLowerCase().includes(needle));
  const count = (s: "active" | "paused") => members.filter((m) => m.status === s).length;

  const invite = (form: HTMLFormElement) => {
    const data = new FormData(form);
    if (inviteMode.current === "link") {
      start(async () => {
        const res = await inviteByLink(data);
        if (!res.ok) return setMsg({ ok: false, text: res.error });
        setMsg(null);
        setCopied(false);
        setMadeLink({ link: res.link, expires: res.expires, name: res.name });
        form.reset();
        setInviteLevel("");
      });
      return;
    }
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

  // A member's ONE level (levels are a ladder: a higher one includes everything below), edited
  // in place under their row.
  const openLevels = (m: MemberRow) => {
    const cur = levelsOf(m.id)[0];
    setEditing({ id: m.id, level: cur?.l.id ?? "", date: cur && cur.l.renewal !== "permanent" ? (cur.a.renews_on ?? "") : "", since: cur?.a.since?.slice(0, 10) ?? "" });
  };
  const saveLevels = (m: MemberRow) => {
    if (!editing) return;
    start(async () => {
      const res = await setMemberLevel(m.id, editing.level || null, editing.date || null, editing.since || null);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      window.location.reload(); // renewal dates are worked out on the server
    });
  };
  // Levels: the ticked members, all at once.
  const bulk = (action: "add" | "remove") => {
    const lv = levelById.get(bulkPick);
    if (!lv) return;
    const ids = [...picked];
    start(async () => {
      const res = await bulkLevel(ids, lv.id, action);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      setAssigns((list) =>
        action === "remove"
          ? list.filter((a) => !(a.level_id === lv.id && ids.includes(a.member_id)))
          : [
              ...list.filter((a) => !ids.includes(a.member_id) || a.level_id === lv.id),
              ...ids.filter((id) => !list.some((a) => a.member_id === id && a.level_id === lv.id)).map((id) => ({ member_id: id, level_id: lv.id, since: new Date().toISOString().slice(0, 10) })),
            ],
      );
      setPicked(new Set());
      setMsg({ ok: true, text: res.message ?? "Done." });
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
          ref={inviteForm}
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
            {levels.length > 0 && (
              <div className="acct-field mt-4">
                <span className="acct-label">Membership level</span>
                <Dropdown label="Membership level" value={inviteLevel} onChange={setInviteLevel} options={[{ value: "", label: "No level" }, ...levels.map((l) => ({ value: l.id, label: l.name }))]} />
                {inviteLevel && <input type="hidden" name="level_ids" value={inviteLevel} />}
              </div>
            )}
            {madeLink && (
              <div className="mt-4 rounded-[8px] border p-4" style={{ borderColor: "var(--signal)", background: "var(--surface-2)" }}>
                <p className="text-sm" style={{ color: "var(--text-primary)" }}>
                  {madeLink.name}&apos;s invite link is ready. Send it to them by text or from your own email. They&apos;re on the <strong>Waiting to join</strong> list until they open it.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input readOnly value={madeLink.link} className="acct-input" style={{ flex: "1 1 320px", fontFamily: "var(--rz-font-mono)", fontSize: ".8rem" }} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(madeLink.link);
                        setCopied(true);
                      } catch {
                        setCopied(false);
                      }
                    }}
                  >
                    {copied ? "Copied" : "Copy link"}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => window.location.reload()}>Done</Button>
                </div>
                <p className="mt-2 text-[12.5px]" style={{ color: "var(--text-muted)" }}>
                  It works for that one person until {new Date(madeLink.expires).toLocaleDateString("en-US", { month: "short", day: "numeric" })}. You can copy it again later from the Waiting to join list.
                </p>
              </div>
            )}
            <div className="mt-4 flex items-center gap-3">
              <InviteButton
                pending={pending}
                onPick={(mode) => {
                  inviteMode.current = mode;
                  inviteForm.current?.requestSubmit();
                }}
              />
              <span className="text-sm" style={{ color: "var(--text-muted)" }}>Just the basics. Email them an invite, or make a link to send yourself. Either way they choose a password, then a short welcome walks them through their profile.</span>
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

      {rowLink && (
        <div className="mb-4 rounded-[8px] border p-4" style={{ borderColor: "var(--signal)", background: "var(--surface-1)" }} role="status">
          <p className="text-sm" style={{ color: "var(--text-primary)" }}>
            {rowLink.copied ? `${rowLink.name}'s invite link is copied.` : `${rowLink.name}'s invite link is ready.`} Text it to them or send it from your own email. It signs them straight in to set up their account.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input readOnly value={rowLink.link} className="acct-input" style={{ flex: "1 1 320px", fontFamily: "var(--rz-font-mono)", fontSize: ".8rem" }} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(rowLink.link);
                  setRowLink((r) => (r ? { ...r, copied: true } : r));
                } catch {
                  /* select the box and copy by hand */
                }
              }}
            >
              {rowLink.copied ? "Copied" : "Copy link"}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setRowLink(null)}>Close</Button>
          </div>
          <p className="mt-2 text-[12.5px]" style={{ color: "var(--text-muted)" }}>
            It works for that one person until {new Date(rowLink.expires).toLocaleDateString("en-US", { month: "short", day: "numeric" })}.
          </p>
        </div>
      )}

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
        {levels.length > 0 && filter !== "waiting" && (
          <Dropdown
            label="Level"
            value={levelFilter}
            onChange={setLevelFilter}
            options={[{ value: "all", label: "All levels" }, ...levels.map((l) => ({ value: l.id, label: l.name })), { value: "none", label: "No level" }]}
          />
        )}
        {filter !== "waiting" && (
          <span style={{ marginLeft: "auto" }}>
            <ColumnPicker columns={levels.length ? COLS : COLS.filter((c) => !["level", "since", "renews"].includes(c.key))} shown={cols} onToggle={toggleCol} />
          </span>
        )}
      </div>

      {/* Tick members, then give them a level or take one off (Ed, 2026-12-27). */}
      {filter !== "waiting" && picked.size > 0 && levels.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[8px] border px-4 py-2.5 text-sm" style={{ borderColor: "var(--border)", background: "var(--surface-1)" }}>
          <span style={{ color: "var(--text-primary)" }}>{picked.size} selected</span>
          <Dropdown label="Level" value={bulkPick} onChange={setBulkPick} options={levels.map((l) => ({ value: l.id, label: l.name }))} />
          <Button size="sm" variant="primary" disabled={pending} onClick={() => bulk("add")}>Give level</Button>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => bulk("remove")}>Take it off</Button>
          <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>Giving a level replaces the one they had.</span>
          <button type="button" className="ml-auto text-[13px] underline" style={{ color: "var(--text-muted)" }} onClick={() => setPicked(new Set())}>Clear</button>
        </div>
      )}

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
                  {levels.length > 0 && (
                    <th className="rz-fit">
                      <Check
                        checked={shown.length > 0 && shown.every((m) => picked.has(m.id))}
                        onChange={() => setPicked((p) => (shown.every((m) => p.has(m.id)) ? new Set() : new Set(shown.map((m) => m.id))))}
                        label="Select all shown"
                      />
                    </th>
                  )}
                  <th>Member</th>
                  {has("level") && <th className="rz-fit">Level</th>}
                  {has("since") && <th className="rz-fit">Since</th>}
                  {has("renews") && <th className="rz-fit">Renews</th>}
                  {has("invited") && <th className="rz-fit">Invited</th>}
                  {has("status") && <th className="rz-fit">Status</th>}
                  {has("wall") && <th className="rz-fit">Public wall</th>}
                  <th className="rz-fit" />
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 ? (
                  <tr>
                    <td colSpan={colCount} className="rz-muted">Nobody matches that.</td>
                  </tr>
                ) : (
                  shown.map((m) => (
                    <Fragment key={m.id}>
                    <tr>
                      {levels.length > 0 && (
                        <td className="rz-fit">
                          <Check
                            checked={picked.has(m.id)}
                            onChange={() => setPicked((p) => { const n = new Set(p); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })}
                            label={`Select ${fullName(m)}`}
                          />
                        </td>
                      )}
                      <td>
                        <span>{fullName(m)}</span>
                        {(m.role || m.business) && <span className="rz-muted"> · {[m.role, m.business].filter(Boolean).join(", ")}</span>}
                        <div className="rz-muted rz-slug">{m.email}</div>
                      </td>
                      {has("level") && (
                        <td className="rz-fit">
                          {levelsOf(m.id)[0] ? (
                            <LevelChip level={levelsOf(m.id)[0].l} />
                          ) : (
                            <button type="button" className="text-[12.5px] underline" style={{ color: "var(--text-muted)" }} onClick={() => openLevels(m)}>Set level</button>
                          )}
                        </td>
                      )}
                      {has("since") && <td className="rz-muted rz-fit">{levelsOf(m.id)[0]?.a.since.slice(0, 4) ?? ""}</td>}
                      {has("renews") && (
                        <td className="rz-muted rz-fit">
                          {levelsOf(m.id)[0] ? (levelsOf(m.id)[0].a.renews_on ? fmtDate(levelsOf(m.id)[0].a.renews_on as string) : levelsOf(m.id)[0].l.renewal === "permanent" ? "Permanent" : "") : ""}
                        </td>
                      )}
                      {has("invited") && (
                        <td className="rz-muted rz-fit" title={m.invited_by ? `Invited by ${m.invited_by}` : undefined}>
                          {fmtDate(m.created_at)}
                        </td>
                      )}
                      {has("status") && (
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
                      )}
                      {has("wall") && (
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
                      )}
                      <td className="rz-fit">
                        <RowMenu
                          label={`Actions for ${fullName(m)}`}
                          disabled={pending}
                          items={[
                            ...(levels.length ? [{ label: "Change level", onClick: () => openLevels(m) }] : []),
                            ...(m.status === "active"
                              ? m.pending
                                ? [
                                    { label: "Resend invite", onClick: () => email(m, "invite") },
                                    { label: "Copy invite link", onClick: () => copyRowLink(m) },
                                  ]
                                : [{ label: "Send password reset", onClick: () => email(m, "reset") }]
                              : []),
                            m.status === "active" ? { label: "Pause membership", onClick: () => status(m, "paused") } : { label: "Reactivate", onClick: () => status(m, "active") },
                            { label: "Remove…", onClick: () => remove(m), danger: true },
                          ]}
                        />
                      </td>
                    </tr>
                    {editing?.id === m.id && (
                      <tr>
                        <td colSpan={colCount} style={{ background: "var(--surface-2)" }}>
                          <p className="mb-2 text-[12.5px]" style={{ color: "var(--text-secondary)" }}>Level for {fullName(m)} <span style={{ color: "var(--text-muted)" }}>(each level includes everything below it)</span></p>
                          <div className="flex flex-col gap-2" role="radiogroup" aria-label={`Level for ${fullName(m)}`}>
                            {[...levels.map((l) => ({ id: l.id, l })), { id: "", l: null as Level | null }].map(({ id, l }) => {
                              const on = editing.level === id;
                              return (
                                <div key={id || "none"} className="flex flex-wrap items-center gap-3">
                                  <button
                                    type="button"
                                    role="radio"
                                    aria-checked={on}
                                    onClick={() => setEditing((e) => (e ? { ...e, level: id, date: "" } : e))}
                                    className="inline-flex items-center gap-2"
                                  >
                                    <span className="grid h-[18px] w-[18px] place-items-center rounded-full border" style={{ borderColor: on ? "var(--signal)" : "var(--border)", background: "var(--surface-1)" }}>
                                      {on && <span className="h-[9px] w-[9px] rounded-full" style={{ background: "var(--signal)" }} />}
                                    </span>
                                    {l ? <LevelChip level={l} /> : <span className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>No level</span>}
                                  </button>
                                  {on && l && l.renewal !== "permanent" && (
                                    <label className="inline-flex items-center gap-2 text-[12.5px]" style={{ color: "var(--text-muted)" }}>
                                      Renews on
                                      <input
                                        type="date"
                                        className="acct-input"
                                        style={{ height: 30, width: 160, padding: "0 8px" }}
                                        value={editing.date}
                                        onChange={(ev) => setEditing((e) => (e ? { ...e, date: ev.target.value } : e))}
                                      />
                                      {!editing.date && <span>(leave empty: keeps the current date, or a {l.renewal === "monthly" ? "month" : "year"} from today)</span>}
                                    </label>
                                  )}
                                  {on && l && l.renewal === "permanent" && <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>Permanent</span>}
                                </div>
                              );
                            })}
                          </div>
                          {editing.level && (
                            <label className="mt-3 inline-flex flex-wrap items-center gap-2 text-[12.5px]" style={{ color: "var(--text-muted)" }}>
                              Member since
                              <input
                                type="date"
                                className="acct-input"
                                style={{ height: 30, width: 160, padding: "0 8px" }}
                                max={new Date().toISOString().slice(0, 10)}
                                value={editing.since}
                                onChange={(ev) => setEditing((e) => (e ? { ...e, since: ev.target.value } : e))}
                              />
                              <span>{editing.since ? "Shown as \u201cFounding member since\u201d on their badge." : "(leave empty for today)"}</span>
                            </label>
                          )}
                          <div className="mt-3 flex gap-2">
                            <Button size="sm" variant="primary" disabled={pending} onClick={() => saveLevels(m)}>{pending ? "Saving…" : "Save level"}</Button>
                            <Button size="sm" variant="secondary" disabled={pending} onClick={() => setEditing(null)}>Cancel</Button>
                          </div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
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
