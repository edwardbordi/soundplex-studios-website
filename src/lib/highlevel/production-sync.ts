import "server-only";
import crypto from "node:crypto";
import { productionsByTitle, titleKey } from "../events/productions";
import { bookingRooms, localInstant, rruleFor, withOffset } from "../events/schedule";
import type { EventItem } from "../events/schema";
import { SITE_TIMEZONE } from "../site-config";
import { askHighLevel, calendarOwnerId, hl, roomCalendars } from "./ask";
import { CANCELLED, parseHlTime, slices } from "./room-calendar";

/**
 * Books the rooms for productions whose dates are set in Studio (Ed, 2026-12-22: "public events
 * are created only in Studio; the site books the room in HighLevel"). One HighLevel appointment
 * per production per room, repeating by its own rule (RRULE) when it repeats, on the room's
 * calendar, under the "SoundPlex Room Bookings" contact, with no messages sent (toNotify: false).
 *
 * Every appointment this makes carries a marker in its description: [studio:<slug>:<sig>],
 * sig = a short hash of what was booked. A run then:
 *   keeps     ours whose sig still matches the production,
 *   replaces  ours whose production changed (cancels the old one, books the new),
 *   cancels   ours whose production was canceled, deleted or moved out of the room,
 *   books     what's missing, unless George already booked the same thing by hand.
 * It never touches an appointment it didn't make, and never anything already over.
 *
 * Runs after a Publish in Studio (lib/admin/actions.ts), once a day from Vercel's cron
 * (/api/productions/sync), and by hand: scripts/sync-productions.ts (preview first).
 */

const MARK = /\[studio:([a-z0-9-]+):([a-f0-9]{10})\]/;
const CONTACT_NAME = "SoundPlex Room Bookings";

type Raw = Record<string, unknown>;
type Wanted = { slug: string; title: string; room: string; calendarId: string; startTime: string; endTime: string; rrule: string | null; sig: string; label: string };
type Ours = { id: string; slug: string; sig: string; room: string; title: string; nextStart: number };

export type SyncReport = { ran: boolean; why?: string; booked: string[]; kept: string[]; replaced: string[]; cancelled: string[]; alreadyInHighLevel: string[]; failed: string[] };

const today = (now: number) => new Date(now).toLocaleDateString("en-CA", { timeZone: SITE_TIMEZONE });
const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const fmtWhen = (ms: number) => new Date(ms).toLocaleString("en-US", { timeZone: SITE_TIMEZONE, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const slotOf = (ms: number) => new Date(ms).toLocaleString("en-US", { timeZone: SITE_TIMEZONE, weekday: "short", hour: "numeric", minute: "2-digit" });

/** What should be booked in HighLevel right now, from the productions. */
export function wantedBookings(all: EventItem[], cals: Record<string, string>, now = Date.now()): Wanted[] {
  const out: Wanted[] = [];
  for (const fm of all) {
    if (fm.dates !== "studio" || fm.cancelled || !fm.startTime || !fm.endTime) continue;
    const running = fm.repeat !== "none";
    if (running && fm.repeatUntil && fm.repeatUntil < today(now)) continue;
    const endDate = fm.endTime <= fm.startTime ? nextDay(fm.date) : fm.date;
    if (!running && localInstant(endDate, fm.endTime).getTime() < now) continue; // over: history
    const rrule = rruleFor(fm);
    for (const room of bookingRooms(fm.venue)) {
      const calendarId = cals[room];
      if (!calendarId) continue;
      const startTime = withOffset(fm.date, fm.startTime);
      const endTime = withOffset(endDate, fm.endTime);
      const sig = crypto.createHash("sha1").update(JSON.stringify([fm.title, room, startTime, endTime, rrule])).digest("hex").slice(0, 10);
      const label = `${fm.title} · ${room} · ${fmtWhen(Date.parse(startTime))}${rrule ? ` · ${rrule.split("\n")[0].replace("RRULE:", "")}` : ""}`;
      out.push({ slug: fm.slug, title: fm.title, room, calendarId, startTime, endTime, rrule, sig, label });
    }
  }
  return out;
}

async function listAppointments(locationId: string, calendarId: string, from: number, to: number): Promise<Raw[] | null> {
  const out: Raw[] = [];
  for (const [a, b] of slices(new Date(from), new Date(to))) {
    const r = await hl(`/calendars/events?locationId=${encodeURIComponent(locationId)}&calendarId=${encodeURIComponent(calendarId)}&startTime=${a}&endTime=${b}`, { version: "2021-04-15" });
    if (!r.ok) return null;
    out.push(...(((r.json.events as Raw[]) ?? []) as Raw[]));
  }
  return out;
}

const masterId = (r: Raw) => String(r.masterEventId ?? r.recurringEventId ?? r.id ?? "");
const textOf = (r: Raw) => [r.description, r.notes, r.appointmentDescription].filter((x) => typeof x === "string").join(" ");

async function roomBookingsContact(locationId: string, create: boolean): Promise<string | null> {
  const found = await hl(`/contacts/?locationId=${encodeURIComponent(locationId)}&query=${encodeURIComponent(CONTACT_NAME)}&limit=5`);
  const id = (((found.json.contacts as Raw[]) ?? []) as { id: string; firstName?: string; lastName?: string }[]).find(
    (c) => `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim().toLowerCase() === CONTACT_NAME.toLowerCase(),
  )?.id;
  if (id || !create) return id ?? null;
  const made = await hl("/contacts/", { body: { locationId, firstName: "SoundPlex", lastName: "Room Bookings", tags: ["room-bookings"], source: "Website room calendars" } });
  return ((made.json.contact as Raw | undefined)?.id as string | undefined) ?? null;
}

/**
 * Bring HighLevel in line with the productions. `dryRun` reports what it would do and changes
 * nothing. Never throws: a failure is a line in `failed`.
 */
export async function syncProductions(all: EventItem[], opts: { dryRun?: boolean; now?: number } = {}): Promise<SyncReport> {
  const report: SyncReport = { ran: false, booked: [], kept: [], replaced: [], cancelled: [], alreadyInHighLevel: [], failed: [] };
  const cfg = askHighLevel();
  const cals = roomCalendars();
  if (!cfg || !Object.keys(cals).length) return { ...report, why: "HighLevel isn't set up here (HIGHLEVEL_TOKEN, HIGHLEVEL_LOCATION_ID, ROOM_CALENDAR_IDS)." };
  const now = opts.now ?? Date.now();
  const wanted = wantedBookings(all, cals, now);
  const studioTitles = new Set(all.filter((e) => e.dates === "studio").map((e) => titleKey(e.title)));
  const byTitle = productionsByTitle(all);

  // What the room calendars hold from yesterday to a year out: ours (marked) and the rest.
  const from = now - 86_400_000;
  const to = now + 400 * 86_400_000;
  const ours = new Map<string, Ours>();
  const theirs: { room: string; title: string; start: number }[] = [];
  for (const [room, calendarId] of Object.entries(cals)) {
    const list = await listAppointments(cfg.locationId, calendarId, from, to);
    if (!list) return { ...report, why: `Couldn't read the ${room} calendar in HighLevel. Nothing changed.` };
    for (const r of list) {
      if (CANCELLED.has(String(r.appointmentStatus ?? "").toLowerCase()) || r.deleted === true) continue;
      const start = parseHlTime(r.startTime)?.getTime() ?? 0;
      const title = String(r.title ?? "").trim();
      let text = textOf(r);
      // The list may leave the description out: look at the appointment itself, but only for
      // titles that are productions booked from Studio (anything else can't be ours).
      if (!MARK.test(text) && studioTitles.has(titleKey(title))) {
        const one = await hl(`/calendars/events/appointments/${encodeURIComponent(masterId(r))}`, { version: "2021-04-15" });
        text = textOf(((one.json.appointment ?? one.json.event ?? one.json) as Raw) ?? {});
      }
      const m = text.match(MARK);
      if (!m) {
        theirs.push({ room, title, start });
        continue;
      }
      const id = masterId(r);
      const cur = ours.get(id);
      if (!cur) ours.set(id, { id, slug: m[1], sig: m[2], room, title, nextStart: start });
      else if (start >= now && (cur.nextStart < now || start < cur.nextStart)) cur.nextStart = start;
    }
  }
  report.ran = true;

  const keep = new Set<string>();
  const changedSlugs = new Set<string>();
  for (const w of wanted) {
    const mine = [...ours.values()].filter((o) => o.slug === w.slug && o.room === w.room);
    const same = mine.find((o) => o.sig === w.sig);
    if (same) {
      keep.add(same.id);
      report.kept.push(w.label);
      continue;
    }
    if (mine.length) changedSlugs.add(`${w.slug}@${w.room}`);
    // Booked by hand already (same title, same room, same time; for a repeat, same weekday and time)?
    const at = Date.parse(w.startTime);
    const byHand = theirs.some((t) => t.room === w.room && titleKey(t.title) === titleKey(w.title) && (w.rrule ? slotOf(t.start) === slotOf(at) : t.start === at));
    if (byHand) {
      report.alreadyInHighLevel.push(w.label);
      continue;
    }
    if (opts.dryRun) {
      (mine.length ? report.replaced : report.booked).push(w.label);
      continue;
    }
    const contactId = await roomBookingsContact(cfg.locationId, true);
    const owner = await calendarOwnerId(w.calendarId);
    if (!contactId) {
      report.failed.push(`${w.label}: couldn't find or make the "${CONTACT_NAME}" contact`);
      continue;
    }
    const res = await hl("/calendars/events/appointments", {
      version: "2021-04-15",
      body: {
        calendarId: w.calendarId,
        locationId: cfg.locationId,
        contactId,
        ...(owner ? { assignedUserId: owner } : {}),
        title: w.title,
        startTime: w.startTime,
        endTime: w.endTime,
        appointmentStatus: "confirmed",
        description: `Booked from Studio. Change or cancel it in Studio, not here, or the site will book it again. [studio:${w.slug}:${w.sig}]`,
        ...(w.rrule ? { rrule: w.rrule } : {}),
        ignoreFreeSlotValidation: true,
        ignoreDateRange: true,
        toNotify: false,
      },
    });
    if (res.ok) (mine.length ? report.replaced : report.booked).push(w.label);
    else report.failed.push(`${w.label}: HighLevel ${res.status} ${JSON.stringify(res.json).slice(0, 200)}`);
  }

  // Ours that nothing wants any more (changed, canceled, deleted, moved room) and still to come.
  for (const o of ours.values()) {
    if (keep.has(o.id) || o.nextStart < now) continue;
    const label = `${o.title} · ${o.room} · ${fmtWhen(o.nextStart)}`;
    // A production still running under this title, unchanged, isn't ours to cancel twice.
    const fm = byTitle.get(titleKey(o.title));
    const why = !fm || fm.slug !== o.slug ? "no longer in Studio" : fm.cancelled ? "canceled in Studio" : changedSlugs.has(`${o.slug}@${o.room}`) ? "changed in Studio" : "not booked here any more";
    if (opts.dryRun) {
      report.cancelled.push(`${label} (${why})`);
      continue;
    }
    const res = await hl(`/calendars/events/appointments/${encodeURIComponent(o.id)}`, {
      method: "PUT",
      version: "2021-04-15",
      body: { appointmentStatus: "cancelled", ignoreFreeSlotValidation: true, toNotify: false },
    });
    if (res.ok) report.cancelled.push(`${label} (${why})`);
    else report.failed.push(`cancel ${label}: HighLevel ${res.status}`);
  }
  return report;
}
