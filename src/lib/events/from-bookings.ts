import type { RoomBooking } from "../highlevel/room-calendar";
import type { CalItem } from "./constants";
import { calItemFor, titleKey } from "./productions";
import type { EventItem } from "./schema";

/**
 * The rooms' HighLevel bookings → calendar items. Each appointment takes its details from the
 * Studio Production whose title matches its own (productionsByTitle). No match, a private
 * production, or blocked time → "Private booking": room + times only.
 * `going` is how many have RSVP'd per session key (lib/highlevel/rsvp.ts); absent = unknown.
 */
export function fromRoomBookings(
  bookings: RoomBooking[],
  byTitle: Map<string, EventItem>,
  opts: { going?: Map<string, number>; stripe?: boolean } = {},
): CalItem[] {
  return bookings.map((b): CalItem => {
    const fm = b.source === "appointment" ? byTitle.get(titleKey(b.title)) : undefined;
    if (!fm) {
      return { id: b.id, room: b.room, startISO: b.start.toISOString(), endISO: b.end.toISOString(), title: "Private booking", kind: "private", kindLabel: "Private", visibility: "private" };
    }
    return calItemFor(fm, { id: b.id, room: b.room, start: b.start, end: b.end }, opts);
  });
}
