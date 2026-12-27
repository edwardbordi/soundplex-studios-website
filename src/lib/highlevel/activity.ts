import "server-only";
import { rsvpKey, type CalItem } from "../events/constants";
import { askHighLevel, hl } from "./ask";
import { rsvpCalendars, RSVP_TAG } from "./rsvp";
import { CANCELLED, getJson, parseHlTime, shared, slices } from "./room-calendar";

/**
 * Real recent RSVPs and ticket purchases for the "Live at SoundPlex" feed (Ed, 2026-12-27): first
 * name and last initial only ("Jess M."), never an email, phone or full name. Read from the rooms'
 * RSVP calendars in HighLevel, where every RSVP and ticket purchase is an appointment
 * (lib/highlevel/rsvp.ts). Only PUBLIC productions: a members-only or private session is never
 * mentioned. Booked in the last WINDOW_DAYS, newest first, at most MAX items. Cached 60 s.
 */
export type Activity = {
  /** The appointment id: the client uses it to post each one once. */
  id: string;
  /** "Jess M." */
  who: string;
  kind: "ticket" | "rsvp";
  seats: number;
  title: string;
  /** When the session starts (ISO), for "Jan 10". */
  startISO: string;
  /** When they booked (ms). */
  at: number;
};

const WINDOW_DAYS = 7;
const MAX = 12;
type Raw = Record<string, unknown>;

const PARTY_OF = /\(party of (\d+)\)\s*$/;
const PARTY_DESC = /party of (\d+)/i;
const seatsOf = (r: Raw) => {
  const m =
    (typeof r.title === "string" ? r.title.match(PARTY_OF) : null) ??
    (typeof r.description === "string" ? r.description.match(PARTY_DESC) : null) ??
    (typeof r.notes === "string" ? r.notes.match(PARTY_DESC) : null);
  const n = m ? Number(m[1]) : 1;
  return Number.isFinite(n) && n > 0 ? n : 1;
};
const bookedAt = (r: Raw): number | null => {
  for (const k of ["dateAdded", "createdAt", "dateCreated"]) {
    const v = r[k];
    const t = typeof v === "string" || typeof v === "number" ? new Date(v).getTime() : NaN;
    if (Number.isFinite(t)) return t;
  }
  return null;
};

/** "Jess M." from a contact; null when there's no first name (then the line isn't shown). */
function shortName(first: unknown, last: unknown): string | null {
  const f = typeof first === "string" ? first.trim().split(/\s+/)[0] : "";
  if (!f) return null;
  const l = typeof last === "string" ? last.trim().charAt(0) : "";
  const cap = f.charAt(0).toUpperCase() + f.slice(1);
  return l ? `${cap} ${l.toUpperCase()}.` : cap;
}

export function getRecentActivity(items: CalItem[], now = new Date()): Promise<Activity[]> {
  return shared(`activity:${Math.floor(now.getTime() / 60_000)}`, () => fetchActivity(items, now), 60_000);
}

async function fetchActivity(items: CalItem[], now: Date): Promise<Activity[]> {
  const cfg = askHighLevel();
  const cals = Object.entries(rsvpCalendars());
  if (!cfg || !cals.length) return [];
  // Only public, not-cancelled sessions that haven't ended.
  const sessions = new Map<string, CalItem>();
  for (const i of items) {
    if (i.visibility !== "public" || i.cancelled || i.sample || Date.parse(i.endISO) <= now.getTime()) continue;
    sessions.set(rsvpKey(i.room, Date.parse(i.startISO)), i);
  }
  if (!sessions.size) return [];
  const last = Math.max(...[...sessions.values()].map((i) => Date.parse(i.endISO)));
  const since = now.getTime() - WINDOW_DAYS * 86_400_000;

  const found: (Omit<Activity, "who"> & { contactId: string })[] = [];
  await Promise.all(
    cals.flatMap(([room, calendarId]) =>
      slices(now, new Date(last)).map(async ([a, b]) => {
        const j = await getJson(`/calendars/events?locationId=${encodeURIComponent(cfg.locationId)}&calendarId=${encodeURIComponent(calendarId)}&startTime=${a}&endTime=${b}`, cfg.token, RSVP_TAG);
        for (const r of (j?.events as Raw[]) ?? []) {
          if (CANCELLED.has(String(r.appointmentStatus ?? "").toLowerCase()) || r.deleted === true) continue;
          const start = parseHlTime(r.startTime);
          const at = bookedAt(r);
          const contactId = typeof r.contactId === "string" ? r.contactId : "";
          if (!start || !at || at < since || at > now.getTime() + 60_000 || !contactId) continue;
          const s = sessions.get(rsvpKey(room, start.getTime()));
          if (!s) continue;
          const paid = /paid (?:\d+ )?tickets?/i.test(`${r.description ?? ""} ${r.notes ?? ""}`);
          found.push({ id: String(r.id ?? `${contactId}-${start.getTime()}`), contactId, kind: paid ? "ticket" : "rsvp", seats: seatsOf(r), title: s.title, startISO: s.startISO, at });
        }
      }),
    ),
  );
  const newest = found.sort((x, y) => y.at - x.at).slice(0, MAX);
  const names = new Map<string, string | null>();
  await Promise.all(
    [...new Set(newest.map((f) => f.contactId))].map(async (id) => {
      const r = await hl(`/contacts/${encodeURIComponent(id)}`).catch(() => null);
      const c = (r?.ok ? (r.json as Raw).contact : null) as Raw | null;
      names.set(id, c ? shortName(c.firstName, c.lastName) : null);
    }),
  );
  return newest.flatMap(({ contactId, ...f }) => {
    const who = names.get(contactId);
    return who ? [{ ...f, who }] : [];
  });
}
