import Link from "next/link";
import { Button, Card, LinkButton, PageHeader, StatusPill } from "@realiizlabs/admin/shell";
import { studio } from "@/lib/admin/studio";
import { SITE_TIMEZONE } from "@/lib/site-config";
import { customFrom, KINDS, onlyKind, productionsReport, RANGES, type Kind, type Range, type Row } from "@/lib/events/report";

/**
 * Studio → Reports → Productions: who's coming and what tickets brought in, per production per
 * date (src/lib/events/report.ts). RSVPs and tickets from HighLevel's RSVP calendars; money from
 * Stripe. Read-only.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const n = (v: number) => v.toLocaleString("en-US");
const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const muted = { color: "var(--text-muted)" } as const;
const strong = { color: "var(--text-primary)" } as const;
const mono = { fontFamily: "var(--rz-font-mono)" } as const;
const FIELD_H = 36;
const dateField = {
  height: FIELD_H,
  padding: "0 10px",
  border: "1px solid var(--border)",
  borderRadius: "var(--rz-radius-sm, 8px)",
  background: "var(--surface-1)",
  color: "var(--text-primary)",
  font: "inherit",
} as const;
const when = (ms: number) =>
  new Date(ms).toLocaleString("en-US", { timeZone: SITE_TIMEZONE, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-[var(--rz-radius,10px)] border p-5" style={{ borderColor: "var(--border)", background: "var(--surface-1)" }}>
      <p className="text-xs tracking-wide uppercase" style={{ ...muted, ...mono }}>
        {label}
      </p>
      <p className="mt-2 text-3xl font-semibold tabular-nums" style={strong}>
        {value}
      </p>
      {note ? (
        <p className="mt-1 text-sm" style={muted}>
          {note}
        </p>
      ) : null}
    </div>
  );
}

function How({ r }: { r: Row }) {
  return (
    <span className="inline-flex items-center gap-2">
      <StatusPill tone={r.admission === "ticket" ? "up" : "neutral"}>{r.admission === "ticket" ? "Ticket" : "RSVP"}</StatusPill>
      {r.membersOnly ? <StatusPill tone="neutral">Members</StatusPill> : null}
    </span>
  );
}

export default async function ProductionsReportPage({ searchParams }: { searchParams: Promise<{ range?: string; type?: string; from?: string; to?: string }> }) {
  await studio.requireAdmin();
  const { range: asked, type: askedType, from: askedFrom, to: askedTo } = await searchParams;
  const custom = asked === "custom" ? customFrom(askedFrom, askedTo) : null;
  const range: Range = RANGES.some(([k]) => k === asked) ? (asked as Range) : "upcoming";
  const kind: Kind = KINDS.some(([k]) => k === askedType) ? (askedType as Kind) : "all";
  const report = onlyKind(await productionsReport(range, undefined, custom), kind);
  const pick = custom ? `&from=${custom.from}&to=${custom.to}` : "";
  const link = (r: Range, k: Kind) => `/admin/reports/productions?range=${r}${r === "custom" ? pick : ""}${k === "all" ? "" : `&type=${k}`}`;
  const day = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: SITE_TIMEZONE });
  const { totals } = report;
  const net = totals.grossCents - totals.refundedCents;
  const stripeOn = report.stripe === "on";

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/admin/reports" className="no-underline" style={{ color: "inherit" }}>
            Reports
          </Link>
        }
        title="Productions"
        subtitle="Who's coming and what tickets brought in, for every production that takes RSVPs or tickets."
        actions={
          <>
            <LinkButton href={`/admin/reports/productions/csv?range=${range}${range === "custom" ? pick : ""}&type=${kind}`} variant="secondary" size="sm">
              Download spreadsheet
            </LinkButton>
            <LinkButton href={link(range, kind)} variant="secondary" size="sm">
              Refresh
            </LinkButton>
          </>
        }
      />

      <nav className="rz-tabs" role="tablist" aria-label="Date range">
        {RANGES.map(([key, label]) => (
          <a key={key} href={link(key, kind)} role="tab" aria-selected={range === key} className="rz-tabs__tab no-underline">
            {label}
          </a>
        ))}
      </nav>
      {/* Any two days, only under "Pick dates" (Ed, 2026-12-22). A plain form: it reloads the page with
          ?range=custom&from&to. The fields and the button share one height so the row lines up. */}
      {range === "custom" ? (
        <form method="get" action="/admin/reports/productions" className="mb-5 flex flex-wrap items-center gap-2 text-sm" style={muted}>
          <input type="hidden" name="range" value="custom" />
          {kind !== "all" ? <input type="hidden" name="type" value={kind} /> : null}
          <label htmlFor="rp-from">From</label>
          <input id="rp-from" type="date" name="from" required defaultValue={day(report.from)} style={dateField} />
          <label htmlFor="rp-to" className="ml-1">
            to
          </label>
          <input id="rp-to" type="date" name="to" required defaultValue={day(report.to)} style={dateField} />
          <Button type="submit" variant="primary" size="sm" style={{ height: FIELD_H, marginLeft: 4 }}>
            Show
          </Button>
        </form>
      ) : null}
      <nav className="rz-tabs" role="tablist" aria-label="How people get in">
        {KINDS.map(([key, label]) => (
          <a key={key} href={link(range, key)} role="tab" aria-selected={kind === key} className="rz-tabs__tab no-underline">
            {label}
          </a>
        ))}
      </nav>

      {!report.rsvpOk ? (
        <p className="text-sm" style={muted}>
          HighLevel didn&apos;t answer just now, so RSVP and seat counts show as 0. Refresh to try again.
        </p>
      ) : null}
      {report.stripe === "off" ? (
        <p className="text-sm" style={muted}>
          Card payments aren&apos;t connected yet, so ticket sales show once Stripe is set up.
        </p>
      ) : report.stripe === "error" ? (
        <p className="text-sm" style={muted}>
          Stripe didn&apos;t answer just now, so ticket sales show as $0. Refresh to try again.
        </p>
      ) : null}

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Dates" value={n(totals.sessions)} note={range === "upcoming" ? "coming up" : range === "all" ? "since RSVPs began" : "held"} />
        <Tile label="RSVPs" value={n(totals.rsvps)} note="free sign-ups" />
        <Tile label="Tickets sold" value={stripeOn ? n(totals.tickets) : "–"} note={stripeOn ? "paid, not refunded" : "Stripe not connected"} />
        <Tile
          label="Ticket sales"
          value={stripeOn ? money(net) : "–"}
          note={stripeOn ? (totals.refundedCents ? `after ${money(totals.refundedCents)} refunded` : "nothing refunded") : "Stripe not connected"}
        />
      </div>

      <Card title="By date" className="mt-6">
        {report.rows.length === 0 ? (
          <p className="text-sm" style={muted}>
            No {kind === "rsvp" ? "RSVP productions" : kind === "ticket" ? "ticketed productions" : "productions that take RSVPs or tickets"} {range === "upcoming" ? "in the next 90 days" : range === "all" ? "yet" : "in these dates"}.
          </p>
        ) : (
          <div className="rz-table-wrap">
            <table className="rz-table">
              <thead>
                <tr>
                  <th>Production</th>
                  <th>When</th>
                  <th>Room</th>
                  <th>How</th>
                  <th>RSVPs</th>
                  <th>Tickets</th>
                  <th>Sales</th>
                  <th>Refunded</th>
                  <th>Spots left</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <Link href={`/admin/events/${r.slug}`}>{r.title}</Link>
                    </td>
                    <td className="rz-fit">{when(r.startMs)}</td>
                    <td className="rz-fit">{r.roomName}</td>
                    <td className="rz-fit">
                      <How r={r} />
                    </td>
                    <td className="tabular-nums">{r.admission === "rsvp" || r.rsvps ? n(r.rsvps) : "–"}</td>
                    <td className="tabular-nums">{r.admission === "ticket" && stripeOn ? n(r.tickets) : "–"}</td>
                    <td className="tabular-nums">{r.admission === "ticket" && stripeOn ? money(r.grossCents) : "–"}</td>
                    <td className="tabular-nums">{r.refundedCents ? money(r.refundedCents) : "–"}</td>
                    <td className="tabular-nums">{`${n(r.left)} of ${n(r.capacity)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 text-sm" style={muted}>
        Counts start December 19, 2026, when RSVPs on the site began. RSVPs and seats come from each room&apos;s RSVPs calendar in HighLevel. Ticket sales and refunds come from Stripe. Updated{" "}
        {new Date(report.generatedAt).toLocaleTimeString("en-US", { timeZone: SITE_TIMEZONE, hour: "numeric", minute: "2-digit" })}.
      </p>
    </>
  );
}
