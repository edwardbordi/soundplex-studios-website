"use client";

import { useMemo, useState } from "react";
import { Card, EmptyState, StatusPill, type PillTone } from "@realiizlabs/admin/shell";
import type { ReferralReport as Report } from "@/lib/members/admin-actions";
import Dropdown from "./Dropdown";

/**
 * Studio → Members → Referrals (Ed, 2026-12-25): the Collective's referrals at a glance (the four
 * numbers that matter, how referrals move from sent to closed, the last six months, the opted-in
 * top connectors) and every referral in one table underneath. Deal values show only where the
 * member chose to count them, and the referred person's contact details are never shown.
 * Studio only: none of this reaches the public website.
 */
const money = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
};
const STAGE: Record<string, { label: string; tone: PillTone }> = {
  made: { label: "Sent", tone: "neutral" },
  connected: { label: "Connected", tone: "info" },
  talking: { label: "Talking", tone: "info" },
  closed: { label: "Closed", tone: "up" },
  not_fit: { label: "Not a fit", tone: "plain" },
};
const tile = "rounded-[var(--rz-radius,10px)] border p-5";
const tileStyle = { borderColor: "var(--border)", background: "var(--surface-1)" } as const;
const muted = { color: "var(--text-muted)" } as const;
const strong = { color: "var(--text-primary)" } as const;
const gold = "var(--signal, #d4a030)";

export default function ReferralReport({ report, error }: { report: Report | null; error: string | null }) {
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("all");
  const rows = useMemo(() => {
    if (!report) return [];
    const t = q.trim().toLowerCase();
    return report.rows.filter((r) => (stage === "all" || (stage === "open" ? ["made", "connected", "talking"].includes(r.stage) : r.stage === stage)) && (!t || `${r.giver} ${r.receiver} ${r.prospect}`.toLowerCase().includes(t)));
  }, [report, q, stage]);

  if (error === "not-configured") return <EmptyState title="The members database isn’t connected yet" />;
  if (error) return <p className="text-sm" style={{ color: "var(--status-down)" }}>{error}</p>;
  if (!report || report.made === 0) {
    return <EmptyState title="No referrals yet">Members send them from Referrals in the members area. The numbers and every referral show here as they come in.</EmptyState>;
  }

  const r = report;
  const kpis = [
    { k: "Referrals sent", v: String(r.made), sub: `${r.thisMonth} this month` },
    { k: "Connected", v: String(r.connected), sub: `${pct(r.connected, r.made)}% of those sent` },
    { k: "Closed", v: String(r.closed), sub: `${pct(r.closed, r.made)}% close rate` },
    { k: "Business counted", v: r.valueCount ? money(r.valueCents) : "None yet", sub: r.valueCount ? `From ${r.valueCount} closed, where members chose to count it` : "Members choose whether to count a value" },
  ];
  const funnel = [
    { k: "Sent", n: r.made },
    { k: "Connected", n: r.connected },
    { k: "Closed", n: r.closed },
  ];
  const peak = Math.max(1, ...r.months.map((m) => m.sent));

  return (
    <div className="space-y-6">
      {/* The four numbers. */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((x) => (
          <div key={x.k} className={tile} style={tileStyle}>
            <p className="text-xs font-medium uppercase tracking-[0.14em]" style={muted}>
              {x.k}
            </p>
            <p className="mt-3 text-[34px] font-semibold leading-none tracking-tight" style={strong}>
              {x.v}
            </p>
            <p className="mt-2 text-sm" style={muted}>
              {x.sub}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Sent → connected → closed. */}
        <Card title="How referrals move">
          <div className="space-y-4">
            {funnel.map((f) => (
              <div key={f.k}>
                <div className="flex items-baseline justify-between text-sm">
                  <span style={strong}>{f.k}</span>
                  <span style={muted}>
                    {f.n} · {pct(f.n, r.made)}%
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full" style={{ background: "var(--surface-3, var(--surface-2))" }}>
                  <div className="h-full rounded-full" style={{ width: `${Math.max(pct(f.n, r.made), f.n ? 3 : 0)}%`, background: gold }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3 border-t pt-4 text-sm" style={{ borderColor: "var(--border)" }}>
            {[
              ["Open now", r.open],
              ["Not a fit", r.notFit],
              ["Fees marked paid", r.feesPaid],
            ].map(([k, v]) => (
              <div key={k as string}>
                <p className="text-lg font-semibold" style={strong}>
                  {v}
                </p>
                <p style={muted}>{k}</p>
              </div>
            ))}
          </div>
        </Card>

        {/* The last six months. */}
        <Card title="The last six months">
          <div className="flex h-44 items-end gap-3" role="img" aria-label={r.months.map((m) => `${m.label}: ${m.sent} sent, ${m.closed} closed`).join("; ")}>
            {r.months.map((m) => (
              <div key={m.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <span className="text-xs" style={muted}>
                  {m.sent || ""}
                </span>
                <div className="relative w-full max-w-[44px] overflow-hidden rounded-t-[4px]" style={{ height: `${(m.sent / peak) * 100}%`, minHeight: m.sent ? 4 : 0, background: "var(--surface-3, var(--surface-2))" }}>
                  <div className="absolute inset-x-0 bottom-0" style={{ height: m.sent ? `${Math.min(100, (m.closed / m.sent) * 100)}%` : 0, background: gold }} />
                </div>
                <span className="text-xs" style={muted}>
                  {m.label}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-5 text-xs" style={muted}>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "var(--surface-3, var(--surface-2))" }} /> Sent
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: gold }} /> Closed
            </span>
          </div>
        </Card>
      </div>

      {r.top.length > 0 && (
        <Card title="Top connectors" meta="Members who chose to be listed">
          <ol className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {r.top.map((t, i) => (
              <li key={t.name + i} className="flex items-center gap-3 text-sm">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold" style={i === 0 ? { background: gold, color: "#141414" } : { background: "var(--surface-2)", color: "var(--text-secondary)" }}>
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate" style={strong}>
                  {t.name}
                </span>
                <span style={muted}>
                  {t.closed} closed of {t.given}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {/* Every referral. */}
      <Card title={<>Every referral <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>{r.rows.length}</span></>}>
        <div className="rz-listctl mb-4">
          <input type="search" className="rz-listctl__search" style={{ width: 340 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by member or who was referred" aria-label="Search referrals" />
          <Dropdown
            label="Stage"
            value={stage}
            onChange={setStage}
            options={[
              { value: "all", label: "Every stage" },
              { value: "open", label: "Open" },
              { value: "made", label: "Sent" },
              { value: "connected", label: "Connected" },
              { value: "talking", label: "Talking" },
              { value: "closed", label: "Closed" },
              { value: "not_fit", label: "Not a fit" },
            ]}
          />
        </div>
        {rows.length === 0 ? (
          <p className="text-sm" style={muted}>
            No referrals match.
          </p>
        ) : (
          <div className="rz-table-wrap">
            <table className="rz-table">
              <thead>
                <tr>
                  <th className="rz-fit">Sent</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Referred</th>
                  <th className="rz-fit">Stage</th>
                  <th>Terms</th>
                  <th className="rz-fit">Fee</th>
                  <th className="rz-fit">Value</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.id}>
                    <td className="rz-fit">{fmtDate(x.createdAt)}</td>
                    <td>{x.giver}</td>
                    <td>{x.receiver}</td>
                    <td>
                      {x.prospect}
                      {x.kind === "intro" && <span className="rz-muted"> · intro</span>}
                    </td>
                    <td className="rz-fit">
                      <StatusPill tone={STAGE[x.stage]?.tone ?? "neutral"}>{STAGE[x.stage]?.label ?? x.stage}</StatusPill>
                    </td>
                    <td className="rz-muted" style={{ maxWidth: 280 }} title={x.terms ?? undefined}>
                      <span className="line-clamp-2">{x.terms ?? "Not set"}</span>
                    </td>
                    <td className="rz-fit">{x.stage !== "closed" ? <span className="rz-muted">–</span> : x.feePaidAt ? `Paid ${fmtDate(x.feePaidAt)}` : x.terms && !/^No referral fee/.test(x.terms) ? <span className="rz-muted">Not yet</span> : <span className="rz-muted">No fee</span>}</td>
                    <td className="rz-fit">{x.valueCents != null ? money(x.valueCents) : x.valuePrivate ? <span className="rz-muted">Private</span> : <span className="rz-muted">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 text-xs" style={muted}>
          Values show only where the member chose to count them. Contact details for the people referred are never shown here. None of this appears on the public website.
        </p>
      </Card>
    </div>
  );
}
