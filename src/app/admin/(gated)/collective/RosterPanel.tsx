"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Card, StatusPill } from "@realiizlabs/admin/shell";
import { importRoster, inviteFromRoster, inviteLinks, refreshMembersPage, removeFromRoster, type RosterRow } from "@/lib/members/admin-actions";
import { parseMemberCsv, type ParsedMember } from "@/lib/members/csv";
import { formatPhone } from "@/lib/phone";
import RowMenu from "./RowMenu";

/**
 * Studio → Members: the imported list (Ed, 2026-12-22). Load everyone from a CSV first (no emails,
 * no logins), then invite one, some or all when ready. Invites go one at a time with progress,
 * through the same path as "Invite member", so each person gets the invite email and the wizard.
 *
 * Or (Ed, 2026-12-21) copy each person's own invite link and send it from an email address with a
 * good sending history, so nothing lands in spam while the site's sending address warms up. The
 * link lasts two weeks; the account is made when they open it and press the button.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type Preview = ParsedMember & { status: "new" | "member" | "listed" | "bad" | "dupe"; pick: boolean };

export default function RosterPanel({
  importing,
  onCloseImport,
  initial,
  rosterError,
  memberEmails,
  showList,
  onCount,
}: {
  importing: boolean;
  onCloseImport: () => void;
  initial: RosterRow[];
  rosterError: string | null;
  memberEmails: string[];
  /** Studio's "Waiting to join" filter (Ed, 2026-12-25): true shows the list open, false hides it. Unset keeps the collapsible card. */
  showList?: boolean;
  /** Tells the page how many are waiting, for the filter's count. */
  onCount?: (n: number) => void;
}) {
  const [rows, setRows] = useState(initial);
  const [preview, setPreview] = useState<Preview[] | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; failed: number } | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>(Object.fromEntries(initial.filter((r) => r.last_error).map((r) => [r.id, r.last_error as string])));
  const [linked, setLinked] = useState<Set<string>>(new Set(initial.filter((r) => r.invite_expires_at && new Date(r.invite_expires_at) > new Date()).map((r) => r.id)));
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    onCount?.(rows.length);
  }, [rows.length, onCount]);
  const stop = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const muted = { color: "var(--text-muted)" } as const;
  const name = (r: { first_name: string; last_name: string }) => `${r.first_name} ${r.last_name}`.trim();

  // ── Import: read the file, show a preview, then add the ticked rows to the list ──
  const readFile = async (file: File | undefined) => {
    setFileNote(null);
    setSummary(null);
    if (!file) return;
    const { rows: parsed, missing } = parseMemberCsv(await file.text());
    if (missing.length) return setFileNote(`Couldn’t find a ${missing.join(" or ")} column. The first row with column names needs one.`);
    if (!parsed.length) return setFileNote("That file has no people in it.");
    const members = new Set(memberEmails.map((e) => e.toLowerCase()));
    const listed = new Set(rows.map((r) => r.email.toLowerCase()));
    const seen = new Set<string>();
    setPreview(
      parsed.map((p) => {
        const status: Preview["status"] = !EMAIL_RE.test(p.email) || !p.first_name ? "bad" : members.has(p.email) ? "member" : seen.has(p.email) ? "dupe" : listed.has(p.email) ? "listed" : "new";
        seen.add(p.email);
        return { ...p, phone: formatPhone(p.phone), status, pick: status === "new" };
      }),
    );
  };

  const addToList = async () => {
    if (!preview) return;
    const chosen = preview.filter((p) => p.pick);
    if (!chosen.length) return setFileNote("Tick at least one person.");
    setBusy(true);
    const res = await importRoster(chosen.map(({ first_name, last_name, email, phone, business }) => ({ first_name, last_name, email, phone, business })));
    setBusy(false);
    if (!res.ok) return setFileNote(res.error);
    setFileNote(null);
    setSummary(`Added ${res.added + res.updated} to the list${res.skipped.length ? ` (skipped ${res.skipped.length} already members or invited)` : ""}. No emails were sent. Loading the list…`);
    window.location.reload(); // pick up the new rows, with their ids
  };

  // ── Invite: one at a time, with progress; failures stay on the list with the reason ──
  const allPicked = rows.length > 0 && rows.every((r) => picked.has(r.id));
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(rows.map((r) => r.id)));
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const send = async (ids: string[]) => {
    if (!ids.length) return;
    const one = rows.find((r) => r.id === ids[0]);
    if (!window.confirm(ids.length === 1 && one ? `Send the invite email to ${name(one)} now?` : `Send the invite email to ${ids.length} people now? Each gets their own email.`)) return;
    stop.current = false;
    setBusy(true);
    setSummary(null);
    let done = 0;
    let failed = 0;
    setProgress({ done, total: ids.length, failed });
    for (const id of ids) {
      if (stop.current) break;
      const res = await inviteFromRoster(id);
      done++;
      if (res.ok) {
        setRows((list) => list.filter((r) => r.id !== id));
        setPicked((s) => {
          const n = new Set(s);
          n.delete(id);
          return n;
        });
      } else {
        failed++;
        setErrors((e) => ({ ...e, [id]: res.error }));
        // The hourly email limit: no point trying the rest now.
        if (/limit/i.test(res.error)) stop.current = true;
      }
      setProgress({ done, total: ids.length, failed });
    }
    await refreshMembersPage();
    setBusy(false);
    setProgress(null);
    const sent = done - failed;
    setSummary(`${sent} invite${sent === 1 ? "" : "s"} sent${failed ? `, ${failed} didn’t go (reasons below)` : ""}${stop.current && done < ids.length ? `. Stopped with ${ids.length - done} left` : ""}.`);
  };

  // ── Invite links: copy one, copy everyone ticked, or download them all for a mail merge ──
  const getLinks = async (ids: string[]) => {
    setSummary(null);
    const res = await inviteLinks(ids);
    if (!res.ok) {
      setSummary(null);
      setErrors((e) => ({ ...e, [ids[0]]: res.error }));
      return null;
    }
    setLinked((s) => new Set([...s, ...res.links.map((l) => l.id)]));
    return res.links;
  };
  const flash = (key: string) => {
    setCopied(key);
    window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
  };
  const copyOne = async (r: RosterRow) => {
    const links = await getLinks([r.id]);
    if (!links?.[0]) return;
    await navigator.clipboard.writeText(links[0].link);
    flash(r.id);
  };
  const copyPicked = async () => {
    const links = await getLinks(rows.filter((r) => picked.has(r.id)).map((r) => r.id));
    if (!links?.length) return;
    await navigator.clipboard.writeText(links.map((l) => `${l.name} <${l.email}>\n${l.link}`).join("\n\n"));
    flash("picked");
    setSummary(`Copied ${links.length} invite link${links.length === 1 ? "" : "s"}. Each one works for that person only, for two weeks.`);
  };
  const downloadPicked = async () => {
    const links = await getLinks(rows.filter((r) => picked.has(r.id)).map((r) => r.id));
    if (!links?.length) return;
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const byId = new Map(rows.map((r) => [r.id, r]));
    const csv = [
      "First name,Last name,Email,Invite link,Link expires",
      ...links.map((l) => {
        const r = byId.get(l.id);
        return [r?.first_name ?? "", r?.last_name ?? "", l.email, l.link, l.expires.slice(0, 10)].map(cell).join(",");
      }),
    ].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "plex-invite-links.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    setSummary(`Downloaded ${links.length} invite link${links.length === 1 ? "" : "s"}. Each one works for that person only, for two weeks.`);
  };

  const remove = async (r: RosterRow) => {
    if (!window.confirm(`Take ${name(r)} off the list? No email has gone to them.`)) return;
    const res = await removeFromRoster(r.id);
    if (res.ok) setRows((list) => list.filter((x) => x.id !== r.id));
  };

  if (rosterError === "missing") {
    return importing ? (
      <div className="mb-6">
        <Card title="Import a member list">
          <p className="text-sm">Run the member list migration first (supabase/migrations/20261222000001_member_roster.sql), then reload this page.</p>
        </Card>
      </div>
    ) : null;
  }

  const pickedCount = preview?.filter((p) => p.pick).length ?? 0;
  const STATUS: Record<Preview["status"], { tone: "up" | "warn" | "neutral"; text: string }> = {
    new: { tone: "up", text: "New" },
    member: { tone: "neutral", text: "Already a member" },
    listed: { tone: "neutral", text: "Already on the list" },
    dupe: { tone: "neutral", text: "Listed twice" },
    bad: { tone: "warn", text: "Email or name missing" },
  };

  return (
    <>
      {importing && (
        <div className="mb-6">
          <Card title="Import a member list">
            <p className="text-sm" style={muted}>
              A CSV with First name, Last name, Email, and optionally Phone and Business name (a HighLevel contacts export works as is). Nobody gets an email yet: they wait under “Imported, waiting to join” until they accept an invite.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={(e) => void readFile(e.target.files?.[0])} className="text-sm" />
              <Button variant="ghost" onClick={() => { setPreview(null); setFileNote(null); onCloseImport(); }}>
                Cancel
              </Button>
            </div>
            {fileNote && <p className="mt-3 text-sm text-red-600">{fileNote}</p>}

            {preview && (
              <>
                <div className="rz-table-wrap mt-4">
                  <table className="rz-table">
                    <thead>
                      <tr>
                        <th className="rz-fit" />
                        <th>Name</th>
                        <th>Business</th>
                        <th>Email</th>
                        <th className="rz-fit">Phone</th>
                        <th className="rz-fit" />
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map((p, i) => (
                        <tr key={`${p.email}-${i}`} style={p.status === "new" ? undefined : { opacity: 0.6 }}>
                          <td className="rz-fit">
                            <Check
                              checked={p.pick}
                              disabled={p.status !== "new"}
                              label={`Import ${name(p)}`}
                              onChange={() => setPreview((list) => list && list.map((x, j) => (j === i ? { ...x, pick: !x.pick } : x)))}
                            />
                          </td>
                          <td>{name(p) || "—"}</td>
                          <td className="rz-muted">{p.business}</td>
                          <td className="rz-muted">{p.email}</td>
                          <td className="rz-muted rz-fit">{p.phone}</td>
                          <td className="rz-fit">
                            <StatusPill tone={STATUS[p.status].tone}>{STATUS[p.status].text}</StatusPill>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <Button variant="primary" disabled={busy || !pickedCount} onClick={() => void addToList()}>
                    {busy ? "Adding…" : `Add ${pickedCount} to the list`}
                  </Button>
                  <span className="text-sm" style={muted}>No emails go out yet.</span>
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {summary && (
        <p role="status" className="mb-4 text-sm text-emerald-700">
          {summary}
        </p>
      )}

      {showList && rows.length === 0 && (
        <p className="text-sm" style={muted}>
          No one is waiting. Use Import list to add people who haven’t joined yet.
        </p>
      )}
      {rows.length > 0 && showList !== false && (
        <div className="mb-6">
          <Card>
            {/* Collapsible (Ed, 2026-12-22): closed, it's one line, so the member list isn't pushed far down.
                Under Studio's "Waiting to join" filter it's simply open, with no header (2026-12-25). */}
            {showList === undefined && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="flex w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent p-0 text-left font-[inherit]"
            >
              <span className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
                Imported, waiting to join ({rows.length})
              </span>
              <span className="flex items-center gap-2 text-sm" style={muted}>
                {open ? "Hide" : "Show list"}
                <svg viewBox="0 0 16 16" className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m4 6 4 4 4-4" />
                </svg>
              </span>
            </button>
            )}
            {(open || showList || progress) && (
            <>
            <p className={`mb-4 text-sm ${showList ? "" : "mt-2"}`} style={muted}>
              Imported and waiting. Send the invite email from here, or copy each person’s own invite link and send it yourself from your usual email. A link works for that one person, for two weeks. Either way, they choose a password, then the welcome wizard walks them through their profile.
            </p>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <Button variant="primary" disabled={busy || picked.size === 0} onClick={() => void send(rows.filter((r) => picked.has(r.id)).map((r) => r.id))}>
                {picked.size ? `Send invite to ${picked.size}` : "Send invite"}
              </Button>
              <Button variant="secondary" disabled={busy || picked.size === 0} onClick={() => void copyPicked()}>
                {copied === "picked" ? "Copied" : picked.size ? `Copy ${picked.size} link${picked.size === 1 ? "" : "s"}` : "Copy links"}
              </Button>
              <Button variant="ghost" disabled={busy || picked.size === 0} onClick={() => void downloadPicked()}>
                Download links
              </Button>
              {progress && (
                <>
                  <span className="text-sm">
                    Sent {progress.done - progress.failed} of {progress.total}
                    {progress.failed ? ` · ${progress.failed} didn’t go` : ""}…
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      stop.current = true;
                    }}
                  >
                    Stop
                  </Button>
                </>
              )}
            </div>
            <div className="rz-table-wrap">
              <table className="rz-table">
                <thead>
                  <tr>
                    <th className="rz-fit">
                      <Check checked={allPicked} onChange={toggleAll} disabled={busy} label="Select everyone" />
                    </th>
                    <th>Name</th>
                    <th>Business</th>
                    <th>Email</th>
                    <th className="rz-fit">Phone</th>
                    <th className="rz-fit" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="rz-fit">
                        <Check checked={picked.has(r.id)} onChange={() => toggle(r.id)} disabled={busy} label={`Select ${name(r)}`} />
                      </td>
                      <td>
                        {name(r)}
                        {linked.has(r.id) && !errors[r.id] && <div className="mt-1"><StatusPill tone="up">Link made</StatusPill></div>}
                        {errors[r.id] && <div className="mt-1 text-xs" style={{ color: "var(--status-down)" }}>{errors[r.id]}</div>}
                      </td>
                      <td className="rz-muted">{r.business}</td>
                      <td className="rz-muted">{r.email}</td>
                      <td className="rz-muted rz-fit">{r.phone ?? ""}</td>
                      <td className="rz-fit">
                        {/* The one action used for everyone stays in view; the rest sit behind ⋯ (Ed, 2026-12-23). */}
                        <span className="inline-flex items-center gap-1.5">
                          <Button size="sm" variant="secondary" disabled={busy} onClick={() => void copyOne(r)}>
                            {copied === r.id ? "Copied" : "Copy link"}
                          </Button>
                          <RowMenu
                            label={`More for ${name(r)}`}
                            disabled={busy}
                            items={[
                              { label: "Send invite email", onClick: () => void send([r.id]) },
                              { label: "Remove from the list…", onClick: () => void remove(r), danger: true },
                            ]}
                          />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

/**
 * A checkbox drawn from Studio's own colors (Ed, 2026-12-22: the browser's native one stayed dark
 * in light mode). Empty = the surface with a border; ticked = the accent with a white tick.
 */
function Check({ checked, onChange, disabled, label }: { checked: boolean; onChange: () => void; disabled?: boolean; label: string }) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={onChange}
      disabled={disabled}
      aria-label={label}
      className="m-0 block h-[18px] w-[18px] cursor-pointer appearance-none rounded-[4px] border bg-center bg-no-repeat align-middle transition-colors disabled:cursor-not-allowed disabled:opacity-40"
      style={{
        borderColor: checked ? "var(--signal)" : "var(--border)",
        backgroundColor: checked ? "var(--signal)" : "var(--surface-1)",
        backgroundImage: checked
          ? "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.5 8.5 6.5 11.5 12.5 5' fill='none' stroke='white' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")"
          : "none",
        backgroundSize: "14px",
      }}
    />
  );
}
