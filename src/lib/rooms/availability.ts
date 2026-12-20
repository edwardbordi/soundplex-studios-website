import { HOURS } from "../events/constants";
import { SITE_TIMEZONE } from "../site-config";

/**
 * Which start times are free for a room booking request (the survey's room path), from the rooms'
 * busy times (/api/rooms/busy). Client-safe: no imports beyond constants. Times are the studio's
 * own (SITE_TIMEZONE), whatever the visitor's clock says. Public hours only (events/constants
 * HOURS: Monday–Saturday 9–8; Sunday is members-only, so not offered here).
 */
export type Busy = Record<string, [number, number][]>;
/** Opening hours by weekday (0 = Sunday): HOURS (public) or MEMBER_HOURS (members, Sunday too). */
export type Hours = Record<number, [number, number] | null>;

/** Epoch ms for a wall-clock hour on a day, in the studio's time zone. */
export function studioMs(day: string, hour: number): number {
  const guess = Date.parse(`${day}T${String(hour).padStart(2, "0")}:00:00Z`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: SITE_TIMEZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(guess)
      .map((p) => [p.type, p.value]),
  );
  const asWall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return guess - (asWall - guess);
}

const clash = (list: [number, number][] | undefined, a: number, b: number) => (list ?? []).some(([s, e]) => s < b && e > a);

/** From a start hour, how many whole hours `room` (or any one room) stays free before closing. */
export function freeHoursFrom(busy: Busy, room: string | undefined, day: string, start: number, hoursTable: Hours = HOURS): number {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  const open = hoursTable[dow];
  if (!open) return 0;
  const rooms = room && room !== "not-sure" ? [room] : ["wood-room", "studio-a", "sound-lounge"];
  let best = 0;
  for (const r of rooms) {
    let h = 0;
    while (start + h < open[1] && !clash(busy[r], studioMs(day, start + h), studioMs(day, start + h + 1))) h++;
    best = Math.max(best, h);
  }
  return best;
}

/**
 * The hours (24h, e.g. 9 … 18) a booking of `hours` can START at on `day` and still end by
 * closing, with `room` free the whole time. room "not-sure" (or empty) = any one room free.
 * Starts less than two hours from now are left out.
 */
export function freeStarts(busy: Busy, room: string | undefined, day: string, hours = 2, now = Date.now(), hoursTable: Hours = HOURS): number[] {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  const open = hoursTable[dow];
  if (!open) return [];
  const rooms = room && room !== "not-sure" ? [room] : ["wood-room", "studio-a", "sound-lounge"];
  const out: number[] = [];
  for (let h = open[0]; h + hours <= open[1]; h++) {
    const a = studioMs(day, h);
    const b = studioMs(day, h + hours);
    if (a < now + 2 * 3_600_000) continue;
    if (rooms.some((r) => !clash(busy[r], a, b))) out.push(h);
  }
  return out;
}
