/**
 * Puts George's recurring bookings (his sheet, 2026-12-18) into the rooms' HighLevel calendars.
 *
 *   Preview (changes nothing):
 *     npx -y tsx --env-file=.env.local scripts/load-george-bookings.ts
 *   Create them:
 *     npx -y tsx --env-file=.env.local scripts/load-george-bookings.ts --go
 *
 * Safe to run twice: a booking whose title already exists on that calendar is skipped.
 * Each one is a single repeating HighLevel appointment (no end date), so George edits or cancels
 * the whole series, or one date, in HighLevel like any other appointment. HighLevel's automations
 * are switched off for these (toNotify: false): nobody gets a confirmation text or email.
 * They're all booked to one contact, "SoundPlex Room Bookings", found or created here.
 *
 * Dates still waiting on George use the pattern's next matching day (see the sheet's
 * Calendar preview tab). Reads HIGHLEVEL_TOKEN, HIGHLEVEL_LOCATION_ID and ROOM_CALENDAR_IDS;
 * prints no secrets. The token needs calendars, calendar events write and contacts write.
 */

const BASE = "https://services.leadconnectorhq.com";
const ZONE = "America/New_York";
const GO = process.argv.includes("--go");

type Room = "studio-a" | "sound-lounge" | "wood-room";
type Booking = { title: string; room: Room; date: string; start: string; end: string; rrule?: string; host?: string };

// Business Networking skips the Thursdays Gourmet Mama is on (6 PM local, as UTC).
const GOURMET_MAMA = ["2027-02-04", "2027-04-08", "2027-06-10", "2027-08-12", "2027-10-07", "2027-12-09"];

const BOOKINGS: Booking[] = [
  { title: "Voorhees Living Mag – Media Day", room: "studio-a", date: "2027-01-19", start: "15:00", end: "18:00", rrule: "FREQ=MONTHLY;BYDAY=3TU", host: "Leslie Cohen" },
  { title: "Voorhees Living Mag – Media Day", room: "sound-lounge", date: "2027-01-19", start: "15:00", end: "18:00", rrule: "FREQ=MONTHLY;BYDAY=3TU", host: "Leslie Cohen" },
  { title: "Neoterica Art Academy", room: "wood-room", date: "2027-01-13", start: "09:00", end: "17:00", rrule: "FREQ=WEEKLY;BYDAY=MO,WE", host: "Lisa Silas, Matt Riggs" },
  { title: "Holistic Workshop – Various Topics", room: "wood-room", date: "2027-02-02", start: "18:00", end: "20:00", rrule: "FREQ=WEEKLY;BYDAY=TU", host: "Denise Brough, Theresa Higgins, Stacey Skilton" },
  { title: "Kind Kamera", room: "studio-a", date: "2027-02-09", start: "18:00", end: "20:00", rrule: "FREQ=MONTHLY;BYDAY=2TU", host: "George Koch, Cristina Vann" },
  { title: "Plex Member Meetings", room: "sound-lounge", date: "2027-01-06", start: "12:00", end: "17:00", rrule: "FREQ=WEEKLY;BYDAY=WE", host: "Plex Members" },
  { title: "Plex Member Meetings", room: "wood-room", date: "2027-01-06", start: "18:00", end: "21:00", rrule: "FREQ=WEEKLY;BYDAY=WE", host: "Plex Members" },
  { title: "Music Production", room: "studio-a", date: "2027-01-04", start: "12:00", end: "15:00", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR", host: "Randy Weaver, Michel Anthony" },
  { title: "Plex Membership Promotional Meeting", room: "sound-lounge", date: "2027-01-13", start: "18:00", end: "20:00", rrule: "FREQ=MONTHLY;BYDAY=2WE", host: "George Koch, Cristina Vann" },
  { title: "Plex Membership Promotional Meeting", room: "sound-lounge", date: "2027-02-20", start: "11:00", end: "14:00", rrule: "FREQ=MONTHLY;BYDAY=3SA", host: "George Koch, Cristina Vann" },
  {
    title: "Business Networking – Various Themes", room: "wood-room", date: "2027-01-21", start: "18:00", end: "20:00",
    rrule: `FREQ=WEEKLY;BYDAY=TH\nEXDATE:${GOURMET_MAMA.map((d) => utcStamp(d, "18:00")).join(",")}`,
  },
  { title: "Energy Sessions", room: "sound-lounge", date: "2027-02-07", start: "12:00", end: "14:00", rrule: "FREQ=MONTHLY;BYDAY=1SU,3SU", host: "Stacey Skilton" },
  { title: "Business Workshops", room: "wood-room", date: "2027-02-09", start: "15:00", end: "18:00", rrule: "FREQ=WEEKLY;BYDAY=TU", host: "Plex Members" },
  { title: "Business Workshops", room: "wood-room", date: "2027-02-11", start: "14:00", end: "17:00", rrule: "FREQ=WEEKLY;BYDAY=TH", host: "Plex Members" },
  { title: "SoundPlex Unplugged", room: "studio-a", date: "2027-02-25", start: "18:00", end: "20:00", rrule: "FREQ=MONTHLY;INTERVAL=2;BYDAY=4TH", host: "SoundPlex Staff" },
  ...GOURMET_MAMA.map((date): Booking => ({ title: "Gourmet Mama", room: "wood-room", date, start: "17:00", end: "20:00", host: "Kelly Lyons, SoundPlex Staff" })),
  // George's corrected first dates (his sheet, 2026-12-19): the series above start later, so the
  // first session is added on its own. Neoterica starts Mon 1/11; the Saturday promo, Sat 1/16.
  { title: "Neoterica Art Academy", room: "wood-room", date: "2027-01-11", start: "09:00", end: "17:00", host: "Lisa Silas, Matt Riggs" },
  { title: "Plex Membership Promotional Meeting", room: "sound-lounge", date: "2027-01-16", start: "11:00", end: "14:00", host: "George Koch, Cristina Vann" },
];

/** "2027-01-19" + "15:00" in New York → "2027-01-19T15:00:00-05:00". */
function local(date: string, time: string): string {
  const guess = new Date(`${date}T${time}:00Z`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(guess)
      .map((p) => [p.type, p.value]),
  );
  const asLocal = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  const offMin = Math.round((asLocal - guess.getTime()) / 60000); // e.g. -300
  const sign = offMin < 0 ? "-" : "+";
  const abs = Math.abs(offMin);
  return `${date}T${time}:00${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}
function utcStamp(date: string, time: string): string {
  return new Date(local(date, time)).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

async function hl(path: string, init: { method?: string; body?: unknown; version?: string } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: {
      Authorization: `Bearer ${process.env.HIGHLEVEL_TOKEN}`,
      Version: init.version ?? "2021-04-15",
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, json };
}

async function main() {
  const locationId = process.env.HIGHLEVEL_LOCATION_ID;
  if (!process.env.HIGHLEVEL_TOKEN || !locationId) throw new Error("HIGHLEVEL_TOKEN and HIGHLEVEL_LOCATION_ID must be in .env.local");
  const cals = JSON.parse(process.env.ROOM_CALENDAR_IDS || "{}") as Record<Room, string>;
  for (const r of ["studio-a", "sound-lounge", "wood-room"] as Room[]) if (!cals[r]) throw new Error(`ROOM_CALENDAR_IDS has no ${r}`);

  console.log(GO ? "CREATING bookings in HighLevel.\n" : "PREVIEW only. Run again with --go to create them.\n");

  // What's already there (so a second run skips what the first one made).
  const from = Date.parse("2026-12-01T00:00:00Z");
  const to = Date.parse("2028-01-01T00:00:00Z");
  const existing = new Map<Room, { title: string; start: number }[]>();
  for (const r of Object.keys(cals) as Room[]) {
    const out: { title: string; start: number }[] = [];
    for (let a = from; a < to; a += 30 * 86_400_000) {
      const q = `locationId=${locationId}&calendarId=${cals[r]}&startTime=${a}&endTime=${Math.min(a + 30 * 86_400_000, to)}`;
      const res = await hl(`/calendars/events?${q}`);
      if (!res.ok) throw new Error(`Couldn't read the ${r} calendar (HighLevel ${res.status}). Does the token have calendar events read?`);
      for (const e of (res.json.events as Record<string, unknown>[]) ?? []) out.push({ title: String(e.title ?? ""), start: Date.parse(String(e.startTime)) });
    }
    existing.set(r, out);
  }

  // Each calendar's one team member (personal calendars need the appointment assigned to them).
  const owner = new Map<Room, string | undefined>();
  for (const r of Object.keys(cals) as Room[]) {
    const res = await hl(`/calendars/${cals[r]}`);
    const cal = (res.json.calendar ?? {}) as { teamMembers?: { userId?: string }[] };
    owner.set(r, cal.teamMembers?.[0]?.userId);
  }

  // One contact for all of them.
  let contactId: string | undefined;
  const found = await hl(`/contacts/?locationId=${locationId}&query=${encodeURIComponent("SoundPlex Room Bookings")}&limit=5`, { version: "2021-07-28" });
  contactId = ((found.json.contacts as { id: string; firstName?: string; lastName?: string }[]) ?? []).find(
    (c) => `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim().toLowerCase() === "soundplex room bookings",
  )?.id;
  if (!contactId && GO) {
    const made = await hl("/contacts/", {
      version: "2021-07-28",
      body: { locationId, firstName: "SoundPlex", lastName: "Room Bookings", tags: ["room-bookings"], source: "Website room calendars" },
    });
    contactId = (made.json.contact as { id?: string } | undefined)?.id;
    if (!contactId) throw new Error(`Couldn't create the contact (HighLevel ${made.status}). Does the token have contacts write?`);
    console.log(`Created contact "SoundPlex Room Bookings".`);
  }
  console.log(`Contact: ${contactId ? "SoundPlex Room Bookings" : "(will be created on --go)"}\n`);

  let made = 0, skipped = 0, failed = 0;
  for (const b of BOOKINGS) {
    const startTime = local(b.date, b.start);
    const endTime = local(b.date, b.end);
    const label = `${b.date} ${b.start}–${b.end}  ${b.room.padEnd(12)} ${b.title}${b.rrule ? `  [${b.rrule.split("\n")[0]}${b.rrule.includes("EXDATE") ? " + skips Gourmet Mama" : ""}]` : ""}`;
    // Same title, same weekday and start time in the same room = already there (Business
    // Workshops has two series in the WoodRoom, Tuesday and Thursday, so the title alone isn't enough).
    const slot = (t: number) => new Date(t).toLocaleString("en-US", { timeZone: ZONE, weekday: "short", hour: "numeric", minute: "2-digit" });
    const dup = existing
      .get(b.room)
      ?.some((e) => e.title.trim().toLowerCase() === b.title.toLowerCase() && (b.rrule ? slot(e.start) === slot(Date.parse(startTime)) : e.start === Date.parse(startTime)));
    if (dup) {
      console.log(`  skip (already there)  ${label}`);
      skipped++;
      continue;
    }
    if (!GO) {
      console.log(`  would create          ${label}`);
      continue;
    }
    const res = await hl("/calendars/events/appointments", {
      body: {
        calendarId: cals[b.room],
        locationId,
        contactId,
        ...(owner.get(b.room) ? { assignedUserId: owner.get(b.room) } : {}),
        title: b.title,
        startTime,
        endTime,
        appointmentStatus: "confirmed",
        ...(b.host ? { description: `Host: ${b.host}` } : {}),
        ...(b.rrule ? { rrule: `RRULE:${b.rrule}` } : {}),
        ignoreFreeSlotValidation: true,
        ignoreDateRange: true,
        toNotify: false,
      },
    });
    if (res.ok) {
      console.log(`  created               ${label}`);
      made++;
    } else {
      console.log(`  FAILED (${res.status})          ${label}\n      ${JSON.stringify(res.json).slice(0, 300)}`);
      failed++;
    }
  }
  console.log(`\n${GO ? `Created ${made}, skipped ${skipped}, failed ${failed}.` : `${BOOKINGS.length - skipped} to create, ${skipped} already there.`}`);
  if (GO && made) console.log("Next: npx -y tsx --conditions=react-server --env-file=.env.local scripts/check-room-calendars.ts");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
