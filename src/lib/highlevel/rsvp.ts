import "server-only";
import { rsvpKey } from "../events/constants";
import { SITE_TIMEZONE } from "../site-config";
import { SMS_CONSENT_TEXT } from "../sms-consent";
import { askHighLevel, hl, note, roomCalendars, tag, upsertContact } from "./ask";
import { CANCELLED, getJson, parseHlTime, shared, slices } from "./room-calendar";

/**
 * RSVPs, the 5 Degrees way (Ed, 2026-12-19): one RSVP = one appointment for that person on the
 * room's RSVP calendar (a HighLevel Class Booking calendar), at that session's time. HighLevel
 * then shows "14/80 booked" per session, a "24 hours before" workflow can remind everyone, and
 * the person's contact gets an rsvp-<production> tag. Free RSVPs come from the site; a paid
 * production's HighLevel payment page books onto the same calendar, so counts work either way.
 *
 * Env: RSVP_CALENDAR_IDS = {"studio-a":"…","sound-lounge":"…","wood-room":"…"} (these are NOT the
 * room calendars: those hold the productions; these hold the people coming).
 *
 * ⚠ A HighLevel appointment holds ONE contact, so the party size lives in the TITLE:
 *   "Kind Kamera (party of 3)"; no suffix when someone comes alone (always, since one person = one
 *   RSVP). The title is the production's name so HighLevel messages can use {{appointment.title}}.
 * We write both ends of that string (bookRsvp and PARTY_OF below). Change one, change both.
 * An unparseable title counts as 1, so a drift under-counts rather than turning people away.
 *
 * ⚠ Capacity is checked HERE, not by HighLevel's seat limit: bookings send
 * ignoreFreeSlotValidation, so HighLevel's own limit does nothing (same as 5 Degrees).
 */

const PARTY_OF = /\(party of (\d+)\)\s*$/;
/** Class Booking calendars show their own name instead of our title (seen 2026-12-19), so the party size is ALSO written to the description. */
const PARTY_DESC = /party of (\d+)/i;
const RSVP_TAG = "rsvp-calendars";

export function rsvpCalendars(): Record<string, string> {
  if (!askHighLevel()) return {};
  try {
    const raw = JSON.parse(process.env.RSVP_CALENDAR_IDS || "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string" && e[1].trim().length > 0).map(([k, v]) => [k, v.trim()]));
  } catch {
    console.error("[rsvp] RSVP_CALENDAR_IDS isn't valid JSON");
    return {};
  }
}

type Raw = Record<string, unknown>;
/** Seats one RSVP holds: "(party of N)" in its title, or "Party of N" in its description. Else 1. */
const seatsOf = (r: Raw) => {
  const m =
    (typeof r.title === "string" ? r.title.match(PARTY_OF) : null) ??
    (typeof r.description === "string" ? r.description.match(PARTY_DESC) : null) ??
    (typeof r.notes === "string" ? r.notes.match(PARTY_DESC) : null);
  const n = m ? Number(m[1]) : 1;
  return Number.isFinite(n) && n > 0 ? n : 1;
};
const live = (r: Raw) => !CANCELLED.has(String(r.appointmentStatus ?? "").toLowerCase()) && r.deleted !== true;

/** How many are going, per session key (room@startMs), across every room's RSVP calendar. Cached 60 s. */
export function getRsvpCounts(from: Date, to: Date): Promise<Map<string, number> | undefined> {
  // Shared briefly (see room-calendar `shared`): 10 s, so a new RSVP shows on the next page load.
  return shared(`rsvp:${from.getTime()}-${to.getTime()}`, () => fetchRsvpCounts(from, to), 10_000);
}

async function fetchRsvpCounts(from: Date, to: Date): Promise<Map<string, number> | undefined> {
  const cfg = askHighLevel();
  const cals = Object.entries(rsvpCalendars());
  if (!cfg || !cals.length) return undefined;
  const out = new Map<string, number>();
  await Promise.all(
    cals.flatMap(([room, calendarId]) =>
      slices(from, to).map(async ([a, b]) => {
        const j = await getJson(`/calendars/events?locationId=${encodeURIComponent(cfg.locationId)}&calendarId=${encodeURIComponent(calendarId)}&startTime=${a}&endTime=${b}`, cfg.token, RSVP_TAG);
        for (const r of (j?.events as Raw[]) ?? []) {
          const start = parseHlTime(r.startTime);
          if (!start || !live(r)) continue;
          const k = rsvpKey(room, start.getTime());
          out.set(k, (out.get(k) ?? 0) + seatsOf(r));
        }
      }),
    ),
  );
  return out;
}

/**
 * Per session key (room@startMs): seats taken, split into free RSVPs and paid tickets (a paid
 * ticket's description says "Paid ticket", lib/highlevel/rsvp.ts bookRsvp). For the Productions
 * report. Undefined when HighLevel isn't set up or didn't answer.
 */
export type SessionCount = { seats: number; free: number; paid: number };
export async function getRsvpBreakdown(from: Date, to: Date): Promise<Map<string, SessionCount> | undefined> {
  const cfg = askHighLevel();
  const cals = Object.entries(rsvpCalendars());
  if (!cfg || !cals.length) return undefined;
  const out = new Map<string, SessionCount>();
  let failed = false;
  await Promise.all(
    cals.flatMap(([room, calendarId]) =>
      slices(from, to).map(async ([a, b]) => {
        const j = await getJson(`/calendars/events?locationId=${encodeURIComponent(cfg.locationId)}&calendarId=${encodeURIComponent(calendarId)}&startTime=${a}&endTime=${b}`, cfg.token, RSVP_TAG);
        if (!j) failed = true;
        for (const r of (j?.events as Raw[]) ?? []) {
          const start = parseHlTime(r.startTime);
          if (!start || !live(r)) continue;
          const k = rsvpKey(room, start.getTime());
          const n = seatsOf(r);
          const paid = /paid (?:\d+ )?tickets?/i.test(`${r.description ?? ""} ${r.notes ?? ""}`);
          const cur = out.get(k) ?? { seats: 0, free: 0, paid: 0 };
          out.set(k, { seats: cur.seats + n, free: cur.free + (paid ? 0 : n), paid: cur.paid + (paid ? n : 0) });
        }
      }),
    ),
  );
  return failed && out.size === 0 ? undefined : out;
}

/** Fresh (uncached) look at one session on one RSVP calendar: seats taken and who holds them. */
async function session(calendarId: string, locationId: string, startMs: number) {
  const r = await hl(`/calendars/events?locationId=${encodeURIComponent(locationId)}&calendarId=${encodeURIComponent(calendarId)}&startTime=${startMs - 3_600_000}&endTime=${startMs + 3_600_000}`, { version: "2021-04-15" });
  if (!r.ok) return null;
  const mine = ((r.json.events as Raw[]) ?? []).filter((e) => live(e) && Math.abs((parseHlTime(e.startTime)?.getTime() ?? 0) - startMs) < 60_000);
  return { appts: mine, seats: mine.reduce((s, e) => s + seatsOf(e), 0) };
}

/** Seats already taken for one session (fresh, uncached), or null if the room has no RSVP calendar or HighLevel didn't answer. */
export async function seatsTaken(room: string, startMs: number): Promise<number | null> {
  const cfg = askHighLevel();
  const calendarId = rsvpCalendars()[room];
  if (!cfg || !calendarId) return null;
  const s = await session(calendarId, cfg.locationId, startMs);
  return s ? s.seats : null;
}

const owners = new Map<string, string | null>();
async function calendarOwner(calendarId: string): Promise<string | null> {
  const env = process.env.HIGHLEVEL_USER_ID?.trim(); // blank = absent (5 Degrees, 2026-09-16 outage)
  if (env) return env;
  if (owners.has(calendarId)) return owners.get(calendarId) ?? null;
  const r = await hl(`/calendars/${calendarId}`, { version: "2021-04-15" });
  const id = ((r.json.calendar as { teamMembers?: { userId?: string }[] } | undefined)?.teamMembers?.[0]?.userId ?? "").trim() || null;
  if (r.ok) owners.set(calendarId, id);
  return id;
}

export type RsvpResult =
  | { ok: true; going: number; party: number; appointmentId?: string }
  | { ok: false; full?: boolean; left?: number; error: string };

/**
 * Book (or update the party size of) one person's RSVP. The same contact RSVPing again to the
 * same session updates their appointment instead of adding a second one.
 */
export async function bookRsvp(r: {
  room: string;
  start: Date;
  end: Date;
  production: { slug: string; title: string; capacity: number };
  person: { firstName: string; lastName: string; email: string; phone: string };
  party: number;
  member: boolean;
  smsConsent: boolean;
  page: string;
  ip: string;
  /** A paid ticket (Stripe, lib/stripe.ts): already paid for, so it's booked even if the room filled meanwhile.
   *  `party` is how many tickets were bought; `code` is the promotion code used, if any. */
  paid?: { amountCents: number; checkoutId: string; code?: string | null };
}): Promise<RsvpResult> {
  const cfg = askHighLevel();
  const calendarId = rsvpCalendars()[r.room];
  if (!cfg || !calendarId) return { ok: false, error: "RSVPs aren't open for this room yet." };
  try {
    const contactId = await upsertContact({
      firstName: r.person.firstName,
      lastName: r.person.lastName,
      email: r.person.email || undefined,
      phone: r.person.phone || undefined,
      source: r.paid ? "soundplexstudios.com ticket" : r.member ? "Members area RSVP" : "soundplexstudios.com RSVP",
    });
    if (!contactId) return { ok: false, error: "Couldn't save your RSVP just now. Try again in a minute." };

    const s = await session(calendarId, cfg.locationId, r.start.getTime());
    if (!s) return { ok: false, error: "Couldn't check the room just now. Try again in a minute." };
    const existing = s.appts.find((a) => a.contactId === contactId);
    const others = s.seats - (existing ? seatsOf(existing) : 0);
    const priorText = existing ? `${existing.description ?? ""} ${existing.notes ?? ""}` : "";
    // Stripe can send the same "paid" twice: a purchase already on the appointment is never added again.
    if (r.paid && existing && priorText.includes(r.paid.checkoutId)) {
      return { ok: true, going: s.seats, party: seatsOf(existing), appointmentId: String(existing.id) };
    }
    // A second paid purchase by the same person ADDS seats (Ed, 2026-12-27): 2 tickets, then 2 more, is a party of 4.
    // A free RSVP again still sets the party size, as before.
    const party = r.paid && existing ? seatsOf(existing) + r.party : r.party;
    // Earlier purchases stay listed on the appointment, so refunds and repeats can be matched to them.
    const priorPaid = (priorText.match(/Paid (?:\d+ )?tickets?[^()]*\(Stripe cs_[A-Za-z0-9_]+\)\./g) ?? []).join(" ");
    const paidLine = r.paid
      ? `Paid ${r.party > 1 ? `${r.party} tickets` : "ticket"}, $${(r.paid.amountCents / 100).toFixed(2)}${r.paid.code ? ` with code ${r.paid.code}` : ""} (Stripe ${r.paid.checkoutId}).`
      : "";
    if (!r.paid && others + party > r.production.capacity) {
      const left = Math.max(0, r.production.capacity - others);
      return { ok: false, full: true, left, error: left ? `Only ${left} ${left === 1 ? "spot" : "spots"} left.` : "This one's full." };
    }

    const owner = await calendarOwner(calendarId);
    if (!owner) return { ok: false, error: "RSVPs aren't set up for this room yet." };
    const body = {
      calendarId,
      locationId: cfg.locationId,
      contactId,
      assignedUserId: owner,
      // Just the production's name, so HighLevel messages can say {{appointment.title}} ("Kind Kamera")
      // (Ed, 2026-12-19). Who it is is the appointment's contact; the party size is in the description.
      title: `${r.production.title}${party > 1 ? ` (party of ${party})` : ""}`,
      description: `${r.production.title}. Party of ${party}.${r.member ? " Member." : ""}${[priorPaid, paidLine].filter(Boolean).map((x) => ` ${x}`).join("")}`,
      startTime: r.start.toISOString(),
      endTime: r.end.toISOString(),
      appointmentStatus: "confirmed",
      ignoreFreeSlotValidation: true,
      ignoreDateRange: true,
    };
    const res = existing
      ? await hl(`/calendars/events/appointments/${String(existing.id)}`, { method: "PUT", version: "2021-04-15", body })
      : await hl("/calendars/events/appointments", { version: "2021-04-15", body });
    if (!res.ok) {
      console.error("[rsvp] appointment rejected", JSON.stringify({ status: res.status, sent: { ...body, contactId: "…" }, got: res.json }));
      return { ok: false, error: "Couldn't save your RSVP just now. Try again in a minute." };
    }

    // Tags and the note: on a first booking, and on every paid purchase (a second purchase is new money).
    if (!existing || r.paid) {
      await tag(contactId, [
        `rsvp-${r.production.slug}`,
        ...(r.paid ? ["paid-ticket", `ticket-${r.production.slug}`] : []),
        // A ticket is a ticket, member or not: never "source-members-area", which room-booking
        // automations listen for (Ed, 2026-12-22: a member's ticket set off "Member booking to invoice").
        r.paid ? "source-website-ticket" : r.member ? "source-members-area" : "source-website-rsvp",
        ...(r.smsConsent ? ["sms-consent-yes"] : []),
      ]);
      const when = r.start.toLocaleString("en-US", { timeZone: SITE_TIMEZONE, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
      await note(
        contactId,
        `${r.paid ? (r.party > 1 ? `${r.party} tickets` : "Ticket") : "RSVP"}${r.member ? " (member)" : ""}: ${r.production.title}, ${when}${!r.paid && r.party > 1 ? `, party of ${r.party}` : ""}${r.paid && existing ? ` (now a party of ${party})` : ""}. From ${r.page}.` +
          (r.paid ? ` Paid $${(r.paid.amountCents / 100).toFixed(2)} by card${r.paid.code ? ` with code ${r.paid.code}` : ""} (Stripe ${r.paid.checkoutId}). Refunds are made in Stripe; the seats free up by themselves.` : "") +
          (r.member
            ? ""
            : r.smsConsent
              ? `\n\nText-message consent (A2P proof):\nConsent checkbox: CHECKED\nTimestamp: ${new Date().toISOString()}\nPage: ${r.page}\nIP address: ${r.ip}\nConsent wording shown: "${SMS_CONSENT_TEXT}"`
              : "\n\nText-message consent: not given (email only)."),
      );
    }
    const created = (res.json.id ?? (res.json.appointment as Raw | undefined)?.id ?? (res.json.event as Raw | undefined)?.id) as unknown;
    const appointmentId = existing ? String(existing.id) : typeof created === "string" ? created : undefined;
    return { ok: true, going: others + party, party, ...(appointmentId ? { appointmentId } : {}) };
  } catch (err) {
    console.error("[rsvp] book threw", err);
    return { ok: false, error: "Couldn't save your RSVP just now. Try again in a minute." };
  }
}

/**
 * Give back seats after a ticket refund (Ed, 2026-12-27): the buyer's appointment for that session
 * shrinks by `seats` ("party of 4" → "party of 2"), or is cancelled when nothing is left. Called by
 * the Stripe webhook; Stripe-side bookkeeping (lib/stripe.ts markSeatsReleased) stops a repeat.
 */
export async function releaseSeats(r: { room: string; start: Date; email: string; seats: number; reason: string }): Promise<{ ok: boolean; party?: number }> {
  const cfg = askHighLevel();
  const calendarId = rsvpCalendars()[r.room];
  if (!cfg || !calendarId || r.seats <= 0) return { ok: false };
  const contactId = await contactIdByEmail(r.email);
  if (!contactId) return { ok: false };
  const s = await session(calendarId, cfg.locationId, r.start.getTime());
  if (!s) return { ok: false };
  const appt = s.appts.find((a) => a.contactId === contactId);
  if (!appt) return { ok: true, party: 0 }; // already cancelled by hand
  const left = seatsOf(appt) - r.seats;
  const title = String(appt.title ?? "").replace(PARTY_OF, "").trim();
  const body =
    left > 0
      ? {
          title: `${title}${left > 1 ? ` (party of ${left})` : ""}`,
          description: String(appt.description ?? "").replace(PARTY_DESC, `Party of ${left}`),
          ignoreFreeSlotValidation: true,
        }
      : { appointmentStatus: "cancelled", ignoreFreeSlotValidation: true };
  const res = await hl(`/calendars/events/appointments/${String(appt.id)}`, { method: "PUT", version: "2021-04-15", body });
  if (!res.ok) return { ok: false };
  await note(contactId, `${r.reason}: ${r.seats} ${r.seats === 1 ? "seat" : "seats"} given back. ${left > 0 ? `Now a party of ${left}.` : "Booking cancelled."}`);
  return { ok: true, party: Math.max(0, left) };
}

/** Cancel one contact's RSVP to one session (members, from the members area). */
export async function cancelRsvp(r: { room: string; start: Date; email: string }): Promise<{ ok: boolean; going?: number }> {
  const cfg = askHighLevel();
  const calendarId = rsvpCalendars()[r.room];
  if (!cfg || !calendarId) return { ok: false };
  const contactId = await contactIdByEmail(r.email);
  if (!contactId) return { ok: true, going: undefined };
  const s = await session(calendarId, cfg.locationId, r.start.getTime());
  if (!s) return { ok: false };
  const mine = s.appts.filter((a) => a.contactId === contactId);
  for (const a of mine) {
    const res = await hl(`/calendars/events/appointments/${String(a.id)}`, { method: "PUT", version: "2021-04-15", body: { appointmentStatus: "cancelled", ignoreFreeSlotValidation: true } });
    if (!res.ok) return { ok: false };
  }
  return { ok: true, going: s.seats - mine.reduce((n, a) => n + seatsOf(a), 0) };
}

/**
 * A member's own room bookings (the rooms' HighLevel calendars, under their contact), upcoming,
 * so the members area can show "Your booking · SoundLounge" where everyone else sees "Private
 * booking" (Ed, 2026-12-19). Ids match the calendar items' (hl-<appointment>-<startMs>).
 */
export async function myRoomBookings(email: string): Promise<{ id: string; room: string; start: number; end: number }[]> {
  const byCal = new Map(Object.entries(roomCalendars()).map(([room, id]) => [id, room]));
  if (!byCal.size) return [];
  const contactId = await contactIdByEmail(email);
  if (!contactId) return [];
  const r = await hl(`/contacts/${contactId}/appointments`);
  if (!r.ok) return [];
  const now = Date.now();
  return ((r.json.events as Raw[]) ?? [])
    .filter((e) => live(e) && byCal.has(String(e.calendarId)))
    .map((e) => ({ e, start: parseHlTime(e.startTime), end: parseHlTime(e.endTime) }))
    .filter((x): x is { e: Raw; start: Date; end: Date } => Boolean(x.start && x.end && x.end.getTime() > now - 86_400_000))
    .map(({ e, start, end }) => ({ id: `hl-${String(e.id)}-${start.getTime()}`, room: byCal.get(String(e.calendarId))!, start: start.getTime(), end: end.getTime() }));
}

/**
 * A member checked in: any of their RSVPs happening right now (from an hour before it starts to
 * when it ends) is marked "showed" in HighLevel, so George sees who actually came (Ed, 2026-12-20).
 * Any room: a two-room production's RSVP sits on its first room's calendar. Returns how many.
 */
export async function markShowed(email: string): Promise<number> {
  const cfg = askHighLevel();
  const cals = new Set(Object.values(rsvpCalendars()));
  if (!cfg || !cals.size) return 0;
  const contactId = await contactIdByEmail(email);
  if (!contactId) return 0;
  const r = await hl(`/contacts/${contactId}/appointments`);
  if (!r.ok) return 0;
  const now = Date.now();
  const due = ((r.json.events as Raw[]) ?? []).filter((e) => {
    if (!cals.has(String(e.calendarId)) || !live(e)) return false;
    if (String(e.appointmentStatus ?? "").toLowerCase() === "showed") return false;
    const start = parseHlTime(e.startTime)?.getTime() ?? 0;
    const end = parseHlTime(e.endTime)?.getTime() ?? 0;
    return now >= start - 3_600_000 && now <= end;
  });
  let n = 0;
  for (const e of due) {
    const res = await hl(`/calendars/events/appointments/${String(e.id)}`, { method: "PUT", version: "2021-04-15", body: { appointmentStatus: "showed", ignoreFreeSlotValidation: true } });
    if (res.ok) n++;
    else console.error("[rsvp] couldn't mark showed", res.status, res.json);
  }
  return n;
}

async function contactIdByEmail(email: string): Promise<string | null> {
  const cfg = askHighLevel();
  if (!cfg || !email) return null;
  const dup = await hl(`/contacts/search/duplicate?locationId=${encodeURIComponent(cfg.locationId)}&email=${encodeURIComponent(email)}`);
  const id = (dup.json.contact as Raw | null)?.id;
  return typeof id === "string" ? id : null;
}

/** The session keys (room@startMs) a member has RSVP'd to, upcoming only. Fresh, not cached. */
export async function myRsvps(email: string): Promise<{ key: string; party: number }[]> {
  const cfg = askHighLevel();
  const byCal = new Map(Object.entries(rsvpCalendars()).map(([room, id]) => [id, room]));
  if (!cfg || !byCal.size) return [];
  const contactId = await contactIdByEmail(email);
  if (!contactId) return [];
  const r = await hl(`/contacts/${contactId}/appointments`);
  if (!r.ok) return [];
  const now = Date.now();
  return ((r.json.events as Raw[]) ?? [])
    .filter((e) => live(e) && byCal.has(String(e.calendarId)))
    .map((e) => ({ room: byCal.get(String(e.calendarId))!, start: parseHlTime(e.startTime), raw: e }))
    .filter((e) => e.start && e.start.getTime() > now - 86_400_000)
    .map((e) => ({ key: rsvpKey(e.room, e.start!.getTime()), party: seatsOf(e.raw) }));
}

/**
 * Which of these RSVP appointments are still on (not cancelled), for a VISITOR's browser, which
 * remembers the appointment id it booked (Ed, 2026-12-19: cancelled from the email's link, the
 * page still said "You're going"). Only appointments on the RSVP calendars count. Ids are
 * HighLevel's unguessable ones and nothing about the person is returned, just yes/no per id.
 */
export async function liveRsvps(ids: string[]): Promise<string[]> {
  // (one call per id; a browser holds a handful at most, and the route caps it at 20)
  const cfg = askHighLevel();
  const cals = new Set(Object.values(rsvpCalendars()));
  if (!cfg || !cals.size) return ids; // can't check: don't take anyone's "going" away
  const out: string[] = [];
  await Promise.all(
    ids.map(async (id) => {
      const r = await hl(`/calendars/events/appointments/${encodeURIComponent(id)}`, { version: "2021-04-15" });
      if (r.status === 404) return; // deleted
      if (!r.ok) return void out.push(id); // unknown: keep
      const a = ((r.json.appointment ?? r.json.event ?? r.json) as Raw) ?? {};
      if (cals.has(String(a.calendarId)) && live(a)) out.push(id);
    }),
  );
  return out;
}

/**
 * Is this person still booked for this session (a live appointment on the room's RSVPs calendar)?
 * For tickets bought from a browser (Ed, 2026-12-27): a booking cancelled or refunded in HighLevel
 * or Stripe stops showing "You have a ticket". Null when it can't be checked (don't take it away).
 */
export async function stillBooked(key: string, email: string): Promise<boolean | null> {
  const cfg = askHighLevel();
  const [room, ms] = key.split("@");
  const calendarId = rsvpCalendars()[room];
  if (!cfg || !calendarId || !email || !Number(ms)) return null;
  const contactId = await contactIdByEmail(email);
  if (!contactId) return false;
  const s = await session(calendarId, cfg.locationId, Number(ms));
  if (!s) return null;
  return s.appts.some((a) => a.contactId === contactId);
}

export { RSVP_TAG };
