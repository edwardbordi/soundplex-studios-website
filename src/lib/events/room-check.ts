import { productionsByTitle, titleKey } from "./productions";
import type { EventItem } from "./schema";

/**
 * Studio → Reports → Room check (Ed, 2026-12-28: "this will come back and bite us"). Two lists from
 * the rooms' HighLevel calendars, which hold everything: productions booked from Studio, ones
 * George books by hand, member bookings and blocked time.
 *
 *  - clashes:   two bookings in the same room at overlapping times. The site books Studio
 *               productions without checking free time (so a production always gets its room),
 *               which means a clash can only be caught here.
 *  - unmatched: appointments whose title matches no production, so the site shows them as
 *               "Private booking". Right for a rental; wrong for a public event booked only in
 *               HighLevel. Grouped by title, so a weekly class is one line.
 *
 * Pure: no fetching, so it can be tested and reused.
 */

export type CheckBooking = { id: string; room: string; title: string; start: Date; end: Date; source: "appointment" | "block" };
export type Clash = { room: string; a: CheckBooking; b: CheckBooking };
export type Unmatched = { title: string; rooms: string[]; count: number; next: Date };

const label = (b: CheckBooking) => (b.source === "block" ? b.title || "Blocked time" : b.title || "Untitled booking");

export function roomCheck(bookings: CheckBooking[], productions: EventItem[], now = new Date()): { clashes: Clash[]; unmatched: Unmatched[] } {
  const upcoming = bookings.filter((b) => b.end > now);

  const clashes: Clash[] = [];
  const byRoom = new Map<string, CheckBooking[]>();
  for (const b of upcoming) byRoom.set(b.room, [...(byRoom.get(b.room) ?? []), b]);
  for (const [room, list] of byRoom) {
    list.sort((x, y) => x.start.getTime() - y.start.getTime());
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length && list[j].start < list[i].end; j++) {
        clashes.push({ room, a: { ...list[i], title: label(list[i]) }, b: { ...list[j], title: label(list[j]) } });
      }
    }
  }
  clashes.sort((x, y) => x.a.start.getTime() - y.a.start.getTime());

  const byTitle = productionsByTitle(productions);
  const groups = new Map<string, Unmatched>();
  for (const b of upcoming) {
    if (b.source !== "appointment") continue;
    const key = titleKey(b.title);
    if (key && byTitle.has(key)) continue;
    const g = groups.get(key) ?? { title: b.title.trim() || "Untitled booking", rooms: [], count: 0, next: b.start };
    g.count++;
    if (!g.rooms.includes(b.room)) g.rooms.push(b.room);
    if (b.start < g.next) g.next = b.start;
    groups.set(key, g);
  }
  const unmatched = [...groups.values()].sort((x, y) => x.next.getTime() - y.next.getTime());
  return { clashes, unmatched };
}
