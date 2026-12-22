import "server-only";
import { SITE_TIMEZONE } from "../site-config";
import { askHighLevel, roomCalendars } from "./ask";

/**
 * The rooms' HighLevel calendars as the site's source of WHEN and WHERE (Ed, 2026-12-18:
 * "George adds, removes and updates in HighLevel, and the site always reflects what's there").
 *
 * Reads every room calendar listed in ROOM_CALENDAR_IDS: its appointments AND its blocked
 * time. Cached for 60 seconds (Next's fetch cache), so a change in HighLevel shows on the site
 * within about a minute without hammering the API. With no HighLevel env (or no room calendars)
 * it returns nothing and never calls out, so `next build` works with zero secrets.
 *
 * What each booking IS (public or not, description, kind) comes from Studio Productions; see
 * lib/events/public.ts. This file only fetches and normalizes.
 */

const BASE = "https://services.leadconnectorhq.com";
const VERSION = "2021-04-15";
/** HighLevel's event list is asked for in slices this long (ms), to stay well inside any range limit. */
// 100 days: the site's ~4-month window is 2 requests per calendar, not 5 (Ed, 2026-12-20: `next build`
// renders every page at once and HighLevel answered 429 "too many requests"). One call already
// returns a recurring series' every date across a range this long (checked 2026-12-19).
const SLICE = 100 * 86_400_000;

/**
 * One answer per window per server process for a few seconds: every page in a build (or a burst of
 * visitors) asks for the same calendars at once, and HighLevel allows ~100 requests per 10 s.
 */
const inflight = new Map<string, { at: number; p: Promise<unknown> }>();
export function shared<T>(key: string, make: () => Promise<T>, ttlMs = 30_000): Promise<T> {
  const hit = inflight.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.p as Promise<T>;
  const p = make();
  inflight.set(key, { at: Date.now(), p });
  p.catch(() => inflight.delete(key));
  return p;
}
export const ROOM_CALENDAR_REVALIDATE = 60;

export type RoomBooking = {
  /** HighLevel id + start, so each occurrence of a repeating appointment is its own row. */
  id: string;
  room: string;
  calendarId: string;
  title: string;
  start: Date;
  end: Date;
  /** "appointment" or a "block" (blocked time: the room is taken, nothing else). */
  source: "appointment" | "block";
  status: string;
  /** Everything HighLevel sent, for scripts/check-room-calendars.ts. Not passed to pages. */
  raw: Record<string, unknown>;
};

type Raw = Record<string, unknown>;

/** HighLevel sends "2027-01-19T15:00:00-05:00", or sometimes no offset at all; a bare time is the studio's local time. */
export function parseHlTime(v: unknown, zone = SITE_TIMEZONE): Date | null {
  if (typeof v === "number") return new Date(v);
  if (typeof v !== "string" || !v) return null;
  if (/^\d+$/.test(v)) return new Date(Number(v));
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(v)) return new Date(v);
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number);
  // Find the zone's offset at that wall time, then shift.
  const guess = Date.UTC(y, mo - 1, d, h, mi, s || 0);
  const local = new Date(new Date(guess).toLocaleString("en-US", { timeZone: zone }));
  const utc = new Date(new Date(guess).toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess + (utc.getTime() - local.getTime()));
}

export const CANCELLED = new Set(["cancelled", "canceled", "invalid", "deleted"]);

/** [from, to) in slices HighLevel's event list is happy with. */
export function slices(from: Date, to: Date): [number, number][] {
  const out: [number, number][] = [];
  for (let t = from.getTime(); t < to.getTime(); t += SLICE) out.push([t, Math.min(t + SLICE, to.getTime())]);
  return out;
}

/** A cached HighLevel GET (60 s, tagged so a write can expire it). Null on any failure. */
export async function getJson(path: string, token: string, tag = "room-calendars"): Promise<Raw | null> {
  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: { Authorization: `Bearer ${token}`, Version: VERSION, Accept: "application/json" },
      next: { revalidate: ROOM_CALENDAR_REVALIDATE, tags: [tag] },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error(`[room-calendar] HighLevel ${res.status} on ${path.split("?")[0]}`);
      return null;
    }
    return ((await res.json().catch(() => null)) ?? null) as Raw | null;
  } catch (err) {
    console.error("[room-calendar] HighLevel unreachable:", (err as Error).message);
    return null;
  }
}

function toBooking(r: Raw, room: string, calendarId: string, source: RoomBooking["source"]): RoomBooking | null {
  const start = parseHlTime(r.startTime);
  const end = parseHlTime(r.endTime);
  if (!start || !end || end <= start) return null;
  const status = String(r.appointmentStatus ?? r.status ?? (source === "block" ? "blocked" : "confirmed")).toLowerCase();
  if (CANCELLED.has(status) || r.deleted === true) return null;
  return {
    id: `hl-${String(r.id ?? "x")}-${start.getTime()}`,
    room,
    calendarId,
    title: String(r.title ?? "").trim(),
    start,
    end,
    source,
    status,
    raw: r,
  };
}

/**
 * Every booking in every room calendar between `from` and `to`. Never throws: a room whose
 * calendar fails just shows nothing (and logs), the rest of the site carries on.
 */
export function getRoomBookings(from: Date, to: Date): Promise<RoomBooking[]> {
  return shared(`rooms:${from.getTime()}-${to.getTime()}`, () => fetchRoomBookings(from, to));
}

async function fetchRoomBookings(from: Date, to: Date): Promise<RoomBooking[]> {
  const cfg = askHighLevel();
  const rooms = Object.entries(roomCalendars());
  if (!cfg || rooms.length === 0) return [];

  const jobs = rooms.flatMap(([room, calendarId]) =>
    slices(from, to).flatMap(([a, b]) => {
      const q = `locationId=${encodeURIComponent(cfg.locationId)}&calendarId=${encodeURIComponent(calendarId)}&startTime=${a}&endTime=${b}`;
      return [
        getJson(`/calendars/events?${q}`, cfg.token).then((j) => ((j?.events as Raw[]) ?? []).map((r) => toBooking(r, room, calendarId, "appointment"))),
        getJson(`/calendars/blocked-slots?${q}`, cfg.token).then((j) => ((j?.events as Raw[]) ?? []).map((r) => toBooking(r, room, calendarId, "block"))),
      ];
    }),
  );
  const all = (await Promise.all(jobs)).flat().filter((b): b is RoomBooking => b !== null);

  // An appointment that straddles two slices comes back twice; keep one.
  const seen = new Set<string>();
  return all
    .filter((b) => (seen.has(b.id) ? false : (seen.add(b.id), true)))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}
