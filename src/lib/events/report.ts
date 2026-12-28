import "server-only";
import { getRoomBookings } from "../highlevel/room-calendar";
import { getRsvpBreakdown } from "../highlevel/rsvp";
import { listTicketSales, ticketsRefunded } from "../stripe";
import { ROOM_CAPACITY, ROOM_NAMES, rsvpKey } from "./constants";
import { getAllEvents } from "./events";
import { ownSlots, productionsByTitle, titleKey } from "./productions";
import { localInstant } from "./schedule";
import type { EventItem } from "./schema";

/**
 * Studio → Reports → Productions (Ed, 2026-12-22: "he'll need a way to report on that easily").
 * One row per production per date: free RSVPs and paid tickets from the rooms' RSVP calendars in
 * HighLevel, and the money from Stripe (sales, refunds), joined on the session key (room@startMs)
 * that both carry. Read-only, read at request time.
 */

export type Range = "upcoming" | "last-30" | "last-90" | "all" | "custom";
/** A picked range: two days, YYYY-MM-DD, both included. */
export type Custom = { from: string; to: string };
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** The picked days, when both are real dates; swapped if they came in backwards. */
export function customFrom(from?: string | null, to?: string | null): Custom | null {
  if (!from || !to || !DAY_RE.test(from) || !DAY_RE.test(to)) return null;
  return from <= to ? { from, to } : { from: to, to: from };
}
export const RANGES: [Range, string][] = [
  ["upcoming", "Next 90 days"],
  ["last-30", "Last 30 days"],
  ["last-90", "Last 90 days"],
  ["all", "All time"],
  ["custom", "Pick dates"],
];

/**
 * When site RSVPs began (2026-12-19). Nothing before it has sign-up data, so the report starts
 * here: the productions imported from the old site would otherwise show as dates with 0 RSVPs.
 */
export const REPORT_START = Date.parse("2026-12-19T00:00:00-05:00");

export type Kind = "all" | "rsvp" | "ticket";
export const KINDS: [Kind, string][] = [
  ["all", "All"],
  ["rsvp", "RSVP"],
  ["ticket", "Tickets"],
];

export type Row = {
  key: string;
  slug: string;
  title: string;
  roomName: string;
  startMs: number;
  admission: "rsvp" | "ticket" | "elsewhere" | "none";
  membersOnly: boolean;
  capacity: number;
  /** Free RSVPs on the RSVP calendar. */
  rsvps: number;
  /** Paid tickets, from Stripe (not counting fully refunded ones). */
  tickets: number;
  grossCents: number;
  refundedCents: number;
  /** Seats left: capacity minus everyone on the RSVP calendar. */
  left: number;
};

export type ProductionsReport = {
  range: Range;
  from: number;
  to: number;
  rows: Row[];
  totals: { sessions: number; rsvps: number; tickets: number; grossCents: number; refundedCents: number };
  /** false: HighLevel's RSVP calendars didn't answer (counts show as unknown). */
  rsvpOk: boolean;
  /** off: no Stripe key; error: Stripe didn't answer. */
  stripe: "on" | "off" | "error";
  generatedAt: number;
};

const DAY = 86_400_000;

/** [from, to] for a range, never earlier than REPORT_START. All time: from the start to a year out. */
export function windowFor(range: Range, now: number, custom?: Custom | null): [number, number] {
  // Pick dates with nothing picked yet: show the next 90 days until they choose.
  if (range === "custom" && !custom) return windowFor("upcoming", now);
  if (range === "custom" && custom) {
    return [Math.max(localInstant(custom.from, "00:00").getTime(), REPORT_START), localInstant(custom.to, "23:59").getTime() + 59_999];
  }
  const [from, to] =
    range === "last-30" ? [now - 30 * DAY, now] : range === "last-90" ? [now - 90 * DAY, now] : range === "all" ? [REPORT_START, now + 365 * DAY] : [now, now + 90 * DAY];
  return [Math.max(from, REPORT_START), to];
}

export async function productionsReport(range: Range, now = Date.now(), custom?: Custom | null): Promise<ProductionsReport> {
  const [from, to] = windowFor(range, now, custom);
  const all = getAllEvents().map((e) => e.frontmatter);
  const byTitle = productionsByTitle(all);
  const [bookings, counts, sales] = await Promise.all([
    getRoomBookings(new Date(from), new Date(to)),
    getRsvpBreakdown(new Date(from), new Date(to)),
    // Tickets are bought ahead: look back six months before the window for their sales.
    listTicketSales(from - 180 * DAY),
  ]);

  // The sessions: every booked date of a production that takes sign-ups (RSVP or ticket).
  const sessions = new Map<string, { fm: EventItem; room: string; startMs: number }>();
  const counts_ = (fm: EventItem | undefined): fm is EventItem => Boolean(fm && fm.admission !== "none" && fm.admission !== "elsewhere" && fm.visibility !== "private");
  for (const b of bookings) {
    if (b.source !== "appointment") continue;
    const fm = byTitle.get(titleKey(b.title));
    if (counts_(fm)) sessions.set(rsvpKey(b.room, b.start.getTime()), { fm, room: b.room, startMs: b.start.getTime() });
  }
  for (const fm of all) {
    if (!counts_(fm)) continue;
    for (const s of ownSlots(fm, new Date(from), new Date(to))) {
      const k = rsvpKey(s.room, s.start.getTime());
      if (!sessions.has(k)) sessions.set(k, { fm, room: s.room, startMs: s.start.getTime() });
    }
  }

  // Money per session.
  const money = new Map<string, { tickets: number; gross: number; refunded: number; slug: string }>();
  for (const s of sales ?? []) {
    const m = money.get(s.key) ?? { tickets: 0, gross: 0, refunded: 0, slug: s.slug };
    m.gross += s.amountCents;
    m.refunded += s.refundedCents;
    // A purchase can hold several tickets (Ed, 2026-12-27); refunded ones don't count.
    m.tickets += s.quantity - ticketsRefunded(s.quantity, s.amountCents, s.refundedCents);
    money.set(s.key, m);
  }
  // A sale for a date no longer on the calendar (canceled after people paid) still belongs in the report.
  for (const [k, m] of money) {
    const startMs = Number(k.split("@")[1]);
    if (sessions.has(k) || startMs < from || startMs > to) continue;
    const fm = all.find((e) => e.slug === m.slug);
    if (fm) sessions.set(k, { fm, room: k.split("@")[0], startMs });
  }

  const rows: Row[] = [...sessions.entries()].map(([key, s]) => {
    const c = counts?.get(key);
    const m = money.get(key);
    const capacity = s.fm.capacity ?? ROOM_CAPACITY[s.room] ?? 50;
    return {
      key,
      slug: s.fm.slug,
      title: s.fm.title,
      roomName: ROOM_NAMES[s.room] ?? s.room,
      startMs: s.startMs,
      admission: s.fm.admission,
      membersOnly: s.fm.visibility === "members",
      capacity,
      rsvps: c?.free ?? 0,
      tickets: m?.tickets ?? 0,
      grossCents: m?.gross ?? 0,
      refundedCents: m?.refunded ?? 0,
      left: Math.max(0, capacity - (c?.seats ?? 0)),
    };
  });
  // Coming up: soonest first. Looking back: latest first. All time: in date order.
  rows.sort((a, b) => (range === "last-30" || range === "last-90" ? b.startMs - a.startMs : a.startMs - b.startMs));

  return {
    range,
    from,
    to,
    rows,
    totals: rows.reduce(
      (t, r) => ({ sessions: t.sessions + 1, rsvps: t.rsvps + r.rsvps, tickets: t.tickets + r.tickets, grossCents: t.grossCents + r.grossCents, refundedCents: t.refundedCents + r.refundedCents }),
      { sessions: 0, rsvps: 0, tickets: 0, grossCents: 0, refundedCents: 0 },
    ),
    rsvpOk: counts !== undefined,
    stripe: sales === null ? (process.env.STRIPE_SECRET_KEY?.trim() ? "error" : "off") : "on",
    generatedAt: now,
  };
}

/** Only the RSVP or only the ticket productions, with the totals worked out again for what's left. */
export function onlyKind(r: ProductionsReport, kind: Kind): ProductionsReport {
  if (kind === "all") return r;
  const rows = r.rows.filter((x) => x.admission === kind);
  return {
    ...r,
    rows,
    totals: rows.reduce(
      (t, x) => ({ sessions: t.sessions + 1, rsvps: t.rsvps + x.rsvps, tickets: t.tickets + x.tickets, grossCents: t.grossCents + x.grossCents, refundedCents: t.refundedCents + x.refundedCents }),
      { sessions: 0, rsvps: 0, tickets: 0, grossCents: 0, refundedCents: 0 },
    ),
  };
}

/** The report as a spreadsheet (CSV), one row per production date. */
export function reportCsv(r: ProductionsReport, zone: string): string {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["Production", "Date", "Time", "Room", "How people get in", "Members only", "RSVPs", "Tickets sold", "Ticket sales ($)", "Refunded ($)", "Net ($)", "Capacity", "Spots left"];
  const lines = r.rows.map((x) => {
    const d = new Date(x.startMs);
    return [
      x.title,
      d.toLocaleDateString("en-CA", { timeZone: zone }),
      d.toLocaleTimeString("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }),
      x.roomName,
      x.admission === "ticket" ? "Ticket" : "RSVP",
      x.membersOnly ? "Yes" : "No",
      x.rsvps,
      x.tickets,
      (x.grossCents / 100).toFixed(2),
      (x.refundedCents / 100).toFixed(2),
      ((x.grossCents - x.refundedCents) / 100).toFixed(2),
      x.capacity,
      x.left,
    ]
      .map(cell)
      .join(",");
  });
  return [head.join(","), ...lines].join("\n") + "\n";
}
