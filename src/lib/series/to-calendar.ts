import { KIND_LABELS, ROOM_CAPACITY, rsvpKey, type CalItem } from "../events/constants";
import type { RoomBooking } from "../highlevel/room-calendar";
import { seriesByTitle } from "./series";
import { titleKey, type SeriesItem } from "./schema";

/**
 * The rooms' HighLevel bookings → calendar items. Each appointment takes its details from the
 * recurring production (content/series) whose name matches its title. No match, a production
 * that isn't `ready`, a private one, or blocked time → "Private booking": room + times only.
 * `going` is how many have RSVP'd per session key (lib/highlevel/rsvp.ts); absent = unknown.
 * Kept free of the admin package so scripts/check-room-calendars.ts can run it directly.
 */
export function fromRoomBookings(
  bookings: RoomBooking[],
  series: Map<string, SeriesItem> = seriesByTitle(),
  going?: Map<string, number>,
): CalItem[] {
  return bookings.map((b): CalItem => {
    const base = { id: b.id, room: b.room, startISO: b.start.toISOString(), endISO: b.end.toISOString() };
    const s = b.source === "appointment" ? series.get(titleKey(b.title)) : undefined;
    if (!s || !s.ready || s.visibility === "private") {
      return { ...base, title: "Private booking", kind: "private", kindLabel: "Private", visibility: "private" };
    }
    const key = rsvpKey(b.room, b.start.getTime());
    return {
      ...base,
      title: s.title,
      kind: s.kind,
      kindLabel: KIND_LABELS[s.kind] ?? KIND_LABELS.other,
      visibility: s.visibility,
      ...(s.summary ? { summary: s.summary } : {}),
      ...(s.producer ? { producer: s.producer } : {}),
      ...(s.hostNote ? { hostNote: s.hostNote } : {}),
      ...(s.heroImage ? { heroImage: s.heroImage, heroImageAlt: s.heroImageAlt ?? s.title } : {}),
      ...(s.admission === "ticket" && s.ticketPrice ? { price: s.ticketPrice } : s.admission === "rsvp" ? { price: "Free" } : {}),
      ...(s.admission === "none"
        ? {}
        : {
            rsvp: {
              key,
              admission: s.admission,
              capacity: s.capacity ?? ROOM_CAPACITY[b.room] ?? 50,
              ...(going?.has(key) ? { going: going.get(key) } : going ? { going: 0 } : {}),
              ...(s.ticketUrl ? { ticketUrl: s.ticketUrl } : {}),
              ...(s.ticketPrice ? { ticketPrice: s.ticketPrice } : {}),
            },
          }),
    };
  });
}
