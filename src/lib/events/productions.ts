import { eventWhen } from "@realiizlabs/admin/events";
import { SITE_TIMEZONE } from "../site-config";
import { KIND_LABELS, ROOM_CAPACITY, rsvpKey, type CalItem } from "./constants";
import { kindLabel, ticketPriceOf, type EventItem } from "./schema";
import { occurrences, type Occurrence } from "./schedule";

/**
 * Studio Productions (content/events) as the "what" for everything on the rooms' calendars
 * (Ed, 2026-12-22: one list). A production's dates either live in Studio (the site books the
 * room in HighLevel) or in HighLevel (George books it there under the production's name).
 * Either way a HighLevel appointment belongs to the production whose title (or one of its
 * "other HighLevel titles") matches its own, ignoring case, spaces and punctuation.
 *
 * Kept free of fs and server-only imports, so scripts and tests can use it directly.
 */

/** "Voorhees Living Mag – Media Day" and "voorhees living mag - media day" are the same title. */
export function titleKey(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Title → production. When two share a title (an imported one-off called "Gourmet Mama" and the
 * running production), the running one wins: dates in HighLevel, then repeating, then the latest.
 */
export function productionsByTitle(all: EventItem[]): Map<string, EventItem> {
  const rank = (e: EventItem) => (e.dates === "highlevel" ? 3 : e.repeat !== "none" ? 2 : 1);
  const map = new Map<string, EventItem>();
  for (const e of all) {
    for (const t of [e.title, ...(e.dates === "highlevel" ? e.alsoMatches : [])]) {
      const k = titleKey(t);
      const cur = map.get(k);
      if (!cur || rank(e) > rank(cur) || (rank(e) === rank(cur) && e.date > cur.date)) map.set(k, e);
    }
  }
  return map;
}

/** "$15", "$12.50". */
export const dollars = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** A production on the calendar at one time in one room. */
export type Slot = { id: string; room: string; start: Date; end: Date };

/**
 * What the calendar shows for one slot of a production. Private: room and times only. Otherwise
 * its details, plus the RSVP / ticket panel while it hasn't ended (`pay`: "stripe" when the site
 * can take card payments, else "link" to the production's own ticket link if it has one).
 */
export function calItemFor(fm: EventItem, slot: Slot, opts: { going?: Map<string, number>; stripe?: boolean; now?: number } = {}): CalItem {
  const base = { id: slot.id, room: slot.room, startISO: slot.start.toISOString(), endISO: slot.end.toISOString() };
  if (fm.visibility === "private") {
    return { ...base, title: "Private booking", kind: "private", kindLabel: "Private", visibility: "private" };
  }
  const key = rsvpKey(slot.room, slot.start.getTime());
  const now = opts.now ?? Date.now();
  const open = fm.admission !== "none" && !fm.cancelled && !fm.closed && slot.end.getTime() > now;
  const paid = ticketPriceOf(fm);
  const ticketPrice = paid !== undefined ? dollars(paid) : undefined;
  const pay = fm.admission === "ticket" ? (opts.stripe && paid !== undefined ? "stripe" : fm.url ? "link" : undefined) : undefined;
  const price = fm.admission === "ticket" ? (ticketPrice ?? fm.price) : fm.admission === "rsvp" ? "Free" : fm.price;
  return {
    ...base,
    ...(fm.visibility === "public" ? { slug: fm.slug } : {}),
    title: fm.title,
    kind: fm.kind ?? "other",
    kindLabel: fm.kind ? kindLabel(fm) : KIND_LABELS.other,
    visibility: fm.visibility === "members" ? "members" : "public",
    summary: fm.summary,
    ...(price ? { price } : {}),
    ...(fm.admission !== "ticket" && fm.url ? { url: fm.url } : {}),
    ...(fm.ticketLabel ? { ticketLabel: fm.ticketLabel } : {}),
    ...(fm.hostNote ? { hostNote: fm.hostNote } : {}),
    ...(fm.producer ? { producer: fm.producer } : {}),
    ...(fm.heroImage ? { heroImage: fm.heroImage, heroImageAlt: fm.heroImageAlt ?? fm.title } : {}),
    ...(fm.cancelled ? { cancelled: true } : {}),
    ...(fm.closed ? { closed: true } : {}),
    ...(open && (fm.admission === "rsvp" || pay)
      ? {
          rsvp: {
            key,
            admission: fm.admission as "rsvp" | "ticket",
            capacity: fm.capacity ?? ROOM_CAPACITY[slot.room] ?? 50,
            ...(opts.going?.has(key) ? { going: opts.going.get(key) } : opts.going ? { going: 0 } : {}),
            ...(pay ? { pay } : {}),
            ...(pay === "link" && fm.url ? { ticketUrl: fm.url } : {}),
            ...(ticketPrice ? { ticketPrice } : {}),
          },
        }
      : {}),
  };
}

/**
 * The slots a production puts on the calendar by itself (dates set in Studio), in [from, to].
 * Older imported ones with no end time keep their two-hour default. Productions dated in
 * HighLevel have none: their slots come from HighLevel's appointments.
 */
export function ownSlots(fm: EventItem, from: Date, to: Date): Occurrence[] {
  if (fm.dates === "highlevel") return [];
  if (fm.startTime && fm.endTime) return occurrences(fm, from, to);
  if (fm.repeat !== "none") return [];
  const when = eventWhen(fm, { defaultZone: SITE_TIMEZONE });
  const end = when.end ?? new Date(when.start.getTime() + 2 * 3_600_000);
  if (end < from || when.start > to) return [];
  return [{ date: fm.date, room: fm.venue ?? "wood-room", start: when.start, end }];
}
