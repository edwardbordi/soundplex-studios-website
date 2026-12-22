/**
 * What do the rooms' HighLevel calendars hold, and what will the site make of it?
 *
 *   npx -y tsx --conditions=react-server --env-file=.env.local scripts/check-room-calendars.ts
 *
 * Prints, per room: how many bookings HighLevel returned for the site's window (1st of last
 * month to 3 months out), each one's date, time and title, whether it matched a recurring
 * production in Studio Productions (content/events), and how it will show on the site. Also prints any HighLevel
 * fields that look like a repeat rule, so we can see whether HighLevel sends each date of a
 * repeating appointment or only the first. Reads only; changes nothing. Prints no secrets.
 */
import { getRoomBookings } from "../src/lib/highlevel/room-calendar";
import { askHighLevel, roomCalendars } from "../src/lib/highlevel/ask";
import { getRsvpCounts, rsvpCalendars } from "../src/lib/highlevel/rsvp";
import { fromRoomBookings } from "../src/lib/events/from-bookings";
import { productionsByTitle } from "../src/lib/events/productions";
import { getAllEvents } from "../src/lib/events/events";
import { SITE_TIMEZONE } from "../src/lib/site-config";

async function main() {
  const rooms = roomCalendars();
  if (!Object.keys(rooms).length) {
    console.log("No room calendars: check HIGHLEVEL_TOKEN, HIGHLEVEL_LOCATION_ID and ROOM_CALENDAR_IDS in .env.local.");
    return;
  }
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 93);
  console.log(`Window: ${from.toDateString()} → ${to.toDateString()}\n`);

  const bookings = await getRoomBookings(from, to);
  const items = fromRoomBookings(bookings, productionsByTitle(getAllEvents().map((e) => e.frontmatter)));
  const fmt = (d: Date) =>
    d.toLocaleString("en-US", { timeZone: SITE_TIMEZONE, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  for (const [room, id] of Object.entries(rooms)) {
    const mine = bookings.filter((b) => b.room === room);
    console.log(`== ${room} (${id}): ${mine.length} booking(s)`);
    for (const b of mine) {
      const item = items.find((i) => i.id === b.id);
      const shows = item?.visibility === "private" ? "Private booking" : `${item?.title} [${item?.visibility}]`;
      console.log(`  ${fmt(b.start)} – ${fmt(b.end).split(", ").pop()}  "${b.title || "(no title)"}" ${b.source === "block" ? "(blocked time)" : ""} → ${shows}`);
      const repeat = Object.entries(b.raw).filter(([k]) => /recur|rrule|repeat|series|master/i.test(k));
      if (repeat.length) console.log(`     repeat fields: ${JSON.stringify(Object.fromEntries(repeat))}`);
    }
    console.log("");
  }
  if (bookings[0]) console.log("Fields HighLevel sends on a booking:", Object.keys(bookings[0].raw).join(", "));

  // The RSVP calendars: who's coming, and the headcount the site works out per session.
  const rsvpCals = rsvpCalendars();
  const cfg = askHighLevel();
  if (cfg && Object.keys(rsvpCals).length) {
    console.log("\n==== RSVPs ====");
    const counts = await getRsvpCounts(from, to);
    for (const [room, id] of Object.entries(rsvpCals)) {
      const res = await fetch(
        `https://services.leadconnectorhq.com/calendars/events?locationId=${cfg.locationId}&calendarId=${id}&startTime=${from.getTime()}&endTime=${to.getTime()}`,
        { headers: { Authorization: `Bearer ${cfg.token}`, Version: "2021-04-15", Accept: "application/json" } },
      );
      const events = ((await res.json().catch(() => ({}))) as { events?: Record<string, unknown>[] }).events ?? [];
      console.log(`== RSVPs ${room} (${id}): ${events.length} appointment(s)${res.ok ? "" : ` [HighLevel ${res.status}]`}`);
      for (const e of events) {
        const start = new Date(String(e.startTime));
        console.log(`  ${fmt(start)}  status=${e.appointmentStatus}  title="${e.title}"  description="${e.description ?? ""}"`);
      }
    }
    if (counts?.size) console.log("\nHeadcount per session (what the site shows):", Object.fromEntries(counts));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
