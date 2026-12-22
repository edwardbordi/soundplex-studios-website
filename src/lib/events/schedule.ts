import { SITE_TIMEZONE } from "../site-config";

/**
 * A production's own schedule (dates set in Studio, Ed 2026-12-22): the occurrences the site shows
 * and the HighLevel booking it makes for them. Pure and dependency-free, so the sync, the
 * calendar, the RSVP checks and the tests all agree on what "every 2nd Tuesday" means.
 */

export type Schedule = {
  date: string; // YYYY-MM-DD, the first date
  startTime?: string; // HH:MM
  endTime?: string;
  venue?: string;
  repeat?: "none" | "weekly" | "every-2-weeks" | "monthly";
  repeatUntil?: string;
  skipDates?: string[];
};

export type Occurrence = { date: string; room: string; start: Date; end: Date };

const DAY = 86_400_000;
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The rooms a booking takes. The whole building is all three. */
export function bookingRooms(venue: string | undefined): string[] {
  if (!venue) return [];
  return venue === "whole-building" ? ["wood-room", "studio-a", "sound-lounge"] : [venue];
}

/** "2027-01-19" + "15:00" as wall-clock time in the studio's zone → the instant. */
export function localInstant(date: string, time: string, zone = SITE_TIMEZONE): Date {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(guess))
      .map((p) => [p.type, p.value]),
  );
  const asLocal = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return new Date(guess - (asLocal - guess));
}

/** The same instant written with its offset: "2027-01-19T15:00:00-05:00" (what HighLevel wants). */
export function withOffset(date: string, time: string, zone = SITE_TIMEZONE): string {
  const at = localInstant(date, time, zone).getTime();
  const off = Math.round((Date.parse(`${date}T${time}:00Z`) - at) / 60_000);
  const abs = Math.abs(off);
  return `${date}T${time}:00${off < 0 ? "-" : "+"}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const utcDay = (d: string) => Date.parse(`${d}T00:00:00Z`);
const weekdayOf = (d: string) => new Date(utcDay(d)).getUTCDay();
/** Which week of the month a date is in: 1–4, or 5 = "the last". */
const nthOf = (d: string) => Math.min(5, Math.ceil(Number(d.slice(8, 10)) / 7));

/** The n-th (5 = last) given weekday of a month, or null when that month has none. */
function nthWeekday(year: number, month0: number, weekday: number, n: number): string | null {
  if (n >= 5) {
    const last = new Date(Date.UTC(year, month0 + 1, 0));
    const back = (last.getUTCDay() - weekday + 7) % 7;
    return ymd(last.getTime() - back * DAY);
  }
  const first = new Date(Date.UTC(year, month0, 1));
  const day = 1 + ((weekday - first.getUTCDay() + 7) % 7) + (n - 1) * 7;
  const out = new Date(Date.UTC(year, month0, day));
  return out.getUTCMonth() === month0 ? ymd(out.getTime()) : null;
}

/** Every date of the schedule from its first date through `untilDate` (inclusive), skips removed. */
export function scheduleDates(s: Schedule, untilDate: string): string[] {
  const last = s.repeatUntil && s.repeatUntil < untilDate ? s.repeatUntil : untilDate;
  const skip = new Set(s.skipDates ?? []);
  const out: string[] = [];
  const repeat = s.repeat ?? "none";
  if (repeat === "none") {
    if (s.date <= last && !skip.has(s.date)) out.push(s.date);
    return out;
  }
  if (repeat === "monthly") {
    const wd = weekdayOf(s.date);
    const n = nthOf(s.date);
    let y = Number(s.date.slice(0, 4));
    let m = Number(s.date.slice(5, 7)) - 1;
    for (let i = 0; i < 240; i++) {
      const d = nthWeekday(y, m, wd, n);
      if (d && d > last) break;
      if (d && d >= s.date && !skip.has(d)) out.push(d);
      m++;
      if (m > 11) {
        m = 0;
        y++;
      }
      if (`${y}-${String(m + 1).padStart(2, "0")}-01` > last) break;
    }
    return out;
  }
  const step = (repeat === "every-2-weeks" ? 14 : 7) * DAY;
  for (let t = utcDay(s.date); ymd(t) <= last; t += step) if (!skip.has(ymd(t))) out.push(ymd(t));
  return out;
}

/** The occurrences that touch [from, to], one per room. Empty without times or a room. */
export function occurrences(s: Schedule, from: Date, to: Date): Occurrence[] {
  if (!s.startTime || !s.endTime) return [];
  const rooms = bookingRooms(s.venue);
  if (!rooms.length) return [];
  const until = ymd(to.getTime() + DAY);
  const out: Occurrence[] = [];
  for (const date of scheduleDates(s, until)) {
    const start = localInstant(date, s.startTime);
    let end = localInstant(date, s.endTime);
    if (end <= start) end = new Date(end.getTime() + DAY); // runs past midnight
    if (end < from || start > to) continue;
    for (const room of rooms) out.push({ date, room, start, end });
  }
  return out;
}

/** The HighLevel repeat rule for this schedule ("RRULE:FREQ=WEEKLY;BYDAY=TH" …), or null for a one-off. */
export function rruleFor(s: Schedule): string | null {
  const repeat = s.repeat ?? "none";
  if (repeat === "none" || !s.startTime) return null;
  const wd = WEEKDAYS[weekdayOf(s.date)];
  let rule =
    repeat === "weekly"
      ? `FREQ=WEEKLY;BYDAY=${wd}`
      : repeat === "every-2-weeks"
        ? `FREQ=WEEKLY;INTERVAL=2;BYDAY=${wd}`
        : `FREQ=MONTHLY;BYDAY=${nthOf(s.date) >= 5 ? -1 : nthOf(s.date)}${wd}`;
  if (s.repeatUntil) rule += `;UNTIL=${localInstant(s.repeatUntil, "23:59").toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`;
  const skips = (s.skipDates ?? []).filter((d) => d >= s.date);
  const ex = skips.length
    ? `\nEXDATE:${skips.map((d) => localInstant(d, s.startTime as string).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")).join(",")}`
    : "";
  return `RRULE:${rule}${ex}`;
}

/** "Every Thursday", "Every other Monday", "The 2nd Tuesday of each month", or null for a one-off. */
export function describeRepeat(s: Schedule): string | null {
  const repeat = s.repeat ?? "none";
  if (repeat === "none") return null;
  const day = WEEKDAY_NAMES[weekdayOf(s.date)];
  if (repeat === "weekly") return `Every ${day}`;
  if (repeat === "every-2-weeks") return `Every other ${day}`;
  const n = nthOf(s.date);
  return `The ${n >= 5 ? "last" : ["1st", "2nd", "3rd", "4th"][n - 1]} ${day} of each month`;
}
