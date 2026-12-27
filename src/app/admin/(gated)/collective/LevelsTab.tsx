"use client";

import { useState, useTransition } from "react";
import { Button, Card, EmptyState } from "@realiizlabs/admin/shell";
import { deleteLevel, orderLevels, saveLevel } from "@/lib/members/level-actions";
import { LEVEL_COLORS, LEVEL_ICONS, RENEWALS, levelTag, type Level, type LevelColor, type LevelIcon, type Renewal } from "@/lib/members/levels";
import { LevelGlyph } from "@/app/members/LevelBadges";
import Dropdown from "./Dropdown";
import LevelChip from "./LevelChip";
import RowMenu from "./RowMenu";

/**
 * Studio → Members → Levels (Ed, 2026-12-27): George's membership levels. Add, edit, reorder and
 * remove them, and set each level's fees. The order decides which badge shows first. A level
 * can't be removed while members hold it. Fees are for George's records now; applying them at
 * checkout and booking is the next phase.
 */
type Draft = {
  id?: string;
  name: string;
  color: LevelColor;
  icon: LevelIcon;
  renewal: Renewal;
  membership_fee: string;
  booking_discount: string;
  ticket_discount: string;
  fee_notes: string;
};
const blank: Draft = { name: "", color: "gold", icon: "star", renewal: "yearly", membership_fee: "", booking_discount: "", ticket_discount: "", fee_notes: "" };
const toDraft = (l: Level): Draft => ({
  id: l.id,
  name: l.name,
  color: l.color,
  icon: l.icon,
  renewal: l.renewal,
  membership_fee: l.membership_fee === null ? "" : String(l.membership_fee),
  booking_discount: l.booking_discount === null ? "" : String(l.booking_discount),
  ticket_discount: l.ticket_discount === null ? "" : String(l.ticket_discount),
  fee_notes: l.fee_notes,
});
const usd = (n: number | null) => (n === null ? "" : `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`);
const per = (r: Renewal) => (r === "monthly" ? "/mo" : r === "yearly" ? "/yr" : " once");

export default function LevelsTab({ initial, error }: { initial: Level[]; error: string | null }) {
  const [levels, setLevels] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (error) return <p className="text-sm text-red-600">{error}</p>;

  const save = () => {
    if (!draft) return;
    start(async () => {
      const res = await saveLevel(draft);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      setMsg({ ok: true, text: res.message ?? "Saved." });
      setDraft(null);
      window.location.reload();
    });
  };
  const remove = (l: Level) => {
    if (!window.confirm(`Remove the ${l.name} level?`)) return;
    start(async () => {
      const res = await deleteLevel(l.id);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      setLevels((list) => list.filter((x) => x.id !== l.id));
      setMsg({ ok: true, text: res.message ?? "Removed." });
    });
  };
  const move = (i: number, by: -1 | 1) => {
    const next = [...levels];
    const j = i + by;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setLevels(next);
    start(async () => {
      const res = await orderLevels(next.map((l) => l.id));
      if (!res.ok) setMsg({ ok: false, text: res.error });
    });
  };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[60ch] text-sm" style={{ color: "var(--text-muted)" }}>
          Each level shows as a small badge next to the member&apos;s name in the members area. A member can hold more than one. The order here is the order the badges show in.
        </p>
        {!draft && (
          <Button size="sm" variant="primary" onClick={() => setDraft({ ...blank })}>
            Add level
          </Button>
        )}
      </div>

      {msg && (
        <p role="status" className={`mb-4 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>
          {msg.text}
        </p>
      )}

      {draft && (
        <div className="mb-6">
          <Card title={draft.id ? `Edit ${draft.name || "level"}` : "Add a level"}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="acct-field">
                <label htmlFor="lv-name" className="acct-label">Name</label>
                <input id="lv-name" className="acct-input" maxLength={40} value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="Founding member" />
              </div>
              <div className="acct-field">
                <span className="acct-label">How it renews</span>
                <Dropdown label="How it renews" value={draft.renewal} options={RENEWALS} onChange={(v) => set("renewal", v)} />
              </div>
              <div className="acct-field sm:col-span-2">
                <span className="acct-label">Badge color</span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Badge color">
                  {(Object.keys(LEVEL_COLORS) as LevelColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={draft.color === c}
                      aria-label={LEVEL_COLORS[c].label}
                      title={LEVEL_COLORS[c].label}
                      onClick={() => set("color", c)}
                      className="h-8 w-8 rounded-full"
                      style={{ background: LEVEL_COLORS[c].fill, boxShadow: draft.color === c ? "0 0 0 2px var(--surface-1), 0 0 0 4px var(--text-primary)" : "none" }}
                    />
                  ))}
                </div>
              </div>
              <div className="acct-field sm:col-span-2">
                <span className="acct-label">Badge icon</span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Badge icon">
                  {(Object.keys(LEVEL_ICONS) as LevelIcon[]).map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      role="radio"
                      aria-checked={draft.icon === ic}
                      aria-label={LEVEL_ICONS[ic]}
                      title={LEVEL_ICONS[ic]}
                      onClick={() => set("icon", ic)}
                      className="grid h-9 w-9 place-items-center rounded-[6px] border"
                      style={{ borderColor: draft.icon === ic ? "var(--signal)" : "var(--border)", background: draft.icon === ic ? "var(--surface-2)" : "var(--surface-1)", color: "var(--text-primary)" }}
                    >
                      <LevelGlyph icon={ic} size={18} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="acct-field">
                <label htmlFor="lv-fee" className="acct-label">Membership fee ($ {draft.renewal === "monthly" ? "per month" : draft.renewal === "yearly" ? "per year" : "one time"})</label>
                <input id="lv-fee" className="acct-input" inputMode="decimal" value={draft.membership_fee} onChange={(e) => set("membership_fee", e.target.value)} placeholder="Leave empty if none" />
              </div>
              <div className="acct-field">
                <label htmlFor="lv-rate" className="acct-label">Room booking discount (% off each room&apos;s rate)</label>
                <input id="lv-rate" className="acct-input" inputMode="decimal" value={draft.booking_discount} onChange={(e) => set("booking_discount", e.target.value)} placeholder="Leave empty for none" />
              </div>
              <div className="acct-field">
                <label htmlFor="lv-disc" className="acct-label">Ticket discount (%)</label>
                <input id="lv-disc" className="acct-input" inputMode="decimal" value={draft.ticket_discount} onChange={(e) => set("ticket_discount", e.target.value)} placeholder="Leave empty for none" />
              </div>
              <div className="acct-field">
                <label htmlFor="lv-notes" className="acct-label">Other fees or notes</label>
                <input id="lv-notes" className="acct-input" maxLength={500} value={draft.fee_notes} onChange={(e) => set("fee_notes", e.target.value)} placeholder="Anything else this level pays or gets" />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button variant="primary" disabled={pending} onClick={save}>
                {pending ? "Saving…" : draft.id ? "Save level" : "Add level"}
              </Button>
              <Button variant="secondary" disabled={pending} onClick={() => setDraft(null)}>
                Cancel
              </Button>
              {draft.name.trim() && (
                <span className="flex items-center gap-2 text-sm" style={{ color: "var(--text-muted)" }}>
                  Preview <LevelChip level={draft} />
                  <span className="font-mono text-[12px]">HighLevel tag: {levelTag(draft.name)}</span>
                </span>
              )}
            </div>
          </Card>
        </div>
      )}

      {levels.length === 0 ? (
        <EmptyState title="No levels yet">Add the first one above.</EmptyState>
      ) : (
        <div className="rz-table-wrap">
          <table className="rz-table">
            <thead>
              <tr>
                <th className="rz-fit">Order</th>
                <th>Level</th>
                <th className="rz-fit">Renews</th>
                <th className="rz-fit">Membership fee</th>
                <th className="rz-fit">Room booking</th>
                <th className="rz-fit">Tickets</th>
                <th className="rz-fit">Members</th>
                <th className="rz-fit" />
              </tr>
            </thead>
            <tbody>
              {levels.map((l, i) => (
                <tr key={l.id}>
                  <td className="rz-fit">
                    <span className="inline-flex gap-1">
                      <button type="button" className="rounded px-1.5 disabled:opacity-30" style={{ color: "var(--text-secondary)" }} disabled={pending || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${l.name} up`}>
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
                      </button>
                      <button type="button" className="rounded px-1.5 disabled:opacity-30" style={{ color: "var(--text-secondary)" }} disabled={pending || i === levels.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${l.name} down`}>
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                      </button>
                    </span>
                  </td>
                  <td>
                    <span style={{ color: "var(--text-primary)" }}><LevelChip level={l} /></span>
                    {l.fee_notes && <div className="rz-muted mt-1 text-[12px]">{l.fee_notes}</div>}
                  </td>
                  <td className="rz-fit rz-muted">{RENEWALS.find((r) => r.value === l.renewal)?.label.replace("Renews ", "")}</td>
                  <td className="rz-fit">{l.membership_fee === null ? <span className="rz-muted">None</span> : `${usd(l.membership_fee)}${per(l.renewal)}`}</td>
                  <td className="rz-fit">{l.booking_discount === null ? <span className="rz-muted">Standard rate</span> : `${l.booking_discount}% off`}</td>
                  <td className="rz-fit">{l.ticket_discount === null ? <span className="rz-muted">Full price</span> : `${l.ticket_discount}% off`}</td>
                  <td className="rz-fit">{l.members ?? 0}</td>
                  <td className="rz-fit">
                    <RowMenu
                      label={`Actions for ${l.name}`}
                      disabled={pending}
                      items={[
                        { label: "Edit", onClick: () => setDraft(toDraft(l)) },
                        { label: "Remove…", onClick: () => remove(l), danger: true },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-[12.5px]" style={{ color: "var(--text-muted)" }}>
        Fees are saved with each level now. Charging them automatically at checkout and booking comes next.
      </p>
    </>
  );
}
