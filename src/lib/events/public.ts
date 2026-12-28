import { eventWhen, formatWhen, splitEvents } from "@realiizlabs/admin/events";
import { SITE_TIMEZONE } from "../site-config";
import { getAllEvents } from "./events";
import { kindLabel, outsideLinkOf, type EventItem } from "./schema";
import { ROOM_NAMES, type EventCard, type CalItem } from "./constants";
import { getRoomBookings } from "../highlevel/room-calendar";
import { getRsvpCounts } from "../highlevel/rsvp";
import { stripeConfigured } from "../stripe";
import { fromRoomBookings } from "./from-bookings";
import { calItemFor, ownSlots, productionsByTitle } from "./productions";

// Server-only. Client widgets import ROOM_NAMES / EventCard from ./constants, never from here.
export { ROOM_NAMES, type EventCard };

/** Public productions: the ones with pages, in the sitemap and in search results. */
export function getPublicEvents(): EventItem[] {
  return getAllEvents()
    .map((e) => e.frontmatter)
    .filter((e) => e.visibility === "public");
}

/**
 * Everything on the calendar from the 1st of last month to three months out, in every visibility, shaped
 * for What's On. Private bookings leave the server as "Private event" + room + times ONLY —
 * no title, no host, nothing else. Members-only items keep their details (the page shows a lock
 * until a member logs in; the members-area wave tightens this to server-side).
 */
export async function getCalendarItems(now = new Date()): Promise<CalItem[]> {
  // From the 1st of last month — the calendar shows this whole month (and last) filled in.
  const from = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  // Whole days, so every page in a render asks HighLevel the exact same thing (Next shares one answer).
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 93).getTime();
  const [bookings, going] = await Promise.all([getRoomBookings(new Date(from), new Date(to)), getRsvpCounts(new Date(from), new Date(to))]);
  const all = getAllEvents().map((e) => e.frontmatter);
  const opts = { going, stripe: stripeConfigured(), now: now.getTime() };
  // HighLevel's appointments first: each one shows once, with its production's details.
  const out: CalItem[] = fromRoomBookings(bookings, productionsByTitle(all), opts);
  // Then the dates productions set in Studio that HighLevel doesn't hold (yet): the site books
  // them within minutes (lib/highlevel/production-sync.ts), and they show from the start.
  const taken = new Set(bookings.filter((b) => b.source === "appointment").map((b) => `${b.room}@${b.start.getTime()}`));
  for (const fm of all) {
    for (const slot of ownSlots(fm, new Date(from), new Date(to))) {
      const k = `${slot.room}@${slot.start.getTime()}`;
      if (taken.has(k)) continue;
      taken.add(k);
      out.push(calItemFor(fm, { id: `${fm.slug}-${slot.room}-${slot.start.getTime()}`, room: slot.room, start: slot.start, end: slot.end }, opts));
    }
  }
  return out.sort((a, b) => a.startISO.localeCompare(b.startISO));
}

/** A running production (repeats, or dated in HighLevel): its page lists its dates, it's never "past". */
export const isRunning = (fm: EventItem) => fm.dates === "highlevel" || fm.repeat !== "none";

/** One production's dates on the calendar (its page's "Upcoming dates"), soonest first. */
export async function getProductionDates(slug: string, now = new Date()): Promise<CalItem[]> {
  const items = await getCalendarItems(now);
  return items.filter((i) => i.slug === slug && Date.parse(i.endISO) > now.getTime());
}

export function toCard(fm: EventItem): EventCard {
  const when = eventWhen(fm, { defaultZone: SITE_TIMEZONE });
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: when.zone, weekday: "short", day: "numeric", month: "short" }).formatToParts(when.start);
  const part = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    slug: fm.slug,
    title: fm.title,
    summary: fm.summary,
    kind: fm.kind ?? "other",
    kindLabel: kindLabel(fm),
    date: fm.date,
    startISO: when.start.toISOString(),
    ...(when.end ? { endISO: when.end.toISOString() } : {}),
    whenText: formatWhen(when),
    weekday: part("weekday"),
    day: part("day"),
    month: part("month"),
    room: fm.venue ?? "wood-room",
    roomName: ROOM_NAMES[fm.venue ?? "wood-room"] ?? fm.venue ?? "",
    ...(fm.producer ? { producer: fm.producer } : {}),
    ...(fm.price ? { price: fm.price } : {}),
    ...(outsideLinkOf(fm) && fm.ticketLabel ? { ticketLabel: fm.ticketLabel } : {}),
    ...(outsideLinkOf(fm) ? { url: outsideLinkOf(fm) } : {}),
    ...(fm.heroImage ? { heroImage: fm.heroImage, heroImageAlt: fm.heroImageAlt ?? fm.title } : {}),
    mood: fm.mood ?? [],
    cancelled: fm.cancelled === true,
    closed: fm.closed === true,
    ...(fm.rescheduledTo ? { rescheduledTo: fm.rescheduledTo } : {}),
    ...(fm.location ? { location: fm.location } : {}),
  };
}

export function getUpcomingAndPast(now = new Date()) {
  // Running productions are neither: their dates come from the calendar, not one date.
  const { upcoming, past } = splitEvents(getPublicEvents().filter((e) => !isRunning(e)), now, { defaultZone: SITE_TIMEZONE });
  return { upcoming: upcoming.map(toCard), past: past.map(toCard) };
}
