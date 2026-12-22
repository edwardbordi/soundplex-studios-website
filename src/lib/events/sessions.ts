import "server-only";
import { getRoomBookings } from "../highlevel/room-calendar";
import { rsvpCalendars } from "../highlevel/rsvp";
import { ROOM_CAPACITY } from "./constants";
import { getAllEvents } from "./events";
import { ownSlots, productionsByTitle, titleKey } from "./productions";
import type { EventItem } from "./schema";

/**
 * The real session behind an RSVP key (room@startMs), and its production, or why not. Used by
 * /api/rsvp and /api/tickets, so a sign-up or a payment is only ever for something that's really
 * on: a HighLevel appointment whose title matches a production, or a date a production set in
 * Studio (which counts even in the minute before the site has booked it in HighLevel).
 */
export type Session = {
  room: string;
  start: Date;
  end: Date;
  production: EventItem;
  capacity: number;
  membersOnly: boolean;
};

export async function findSession(key: string): Promise<Session | { error: string }> {
  const [room, ms] = key.split("@");
  const startMs = Number(ms);
  if (!room || !Number.isFinite(startMs)) return { error: "That session isn't on the calendar anymore." };
  if (!rsvpCalendars()[room]) return { error: "Sign-ups aren't open for this room yet." };

  const all = getAllEvents().map((e) => e.frontmatter);
  const bookings = await getRoomBookings(new Date(startMs - 3_600_000), new Date(startMs + 3_600_000));
  const b = bookings.find((x) => x.room === room && x.source === "appointment" && x.start.getTime() === startMs);
  let production = b ? productionsByTitle(all).get(titleKey(b.title)) : undefined;
  let end = b?.end;
  if (!production) {
    const at = new Date(startMs);
    for (const fm of all) {
      const slot = ownSlots(fm, new Date(startMs - 60_000), new Date(startMs + 60_000)).find((o) => o.room === room && o.start.getTime() === at.getTime());
      if (slot) {
        production = fm;
        end = slot.end;
        break;
      }
    }
  }
  if (!production || !end || production.visibility === "private") return { error: "That session isn't on the calendar anymore." };
  if (production.cancelled) return { error: "This one was canceled." };
  if (production.closed) return { error: "Sign-ups are closed for this one." };
  if (end.getTime() < Date.now()) return { error: "That session is over." };
  return {
    room,
    start: new Date(startMs),
    end,
    production,
    capacity: production.capacity ?? ROOM_CAPACITY[room] ?? 50,
    membersOnly: production.visibility === "members",
  };
}
