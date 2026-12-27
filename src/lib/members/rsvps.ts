"use client";

import { useSyncExternalStore } from "react";
import { setSession } from "../venue/session";

/**
 * RSVPs on this device, kept in step with HighLevel (Ed, 2026-12-19).
 *
 * Real productions (from the rooms' HighLevel calendars) carry `rsvp.key` (room@startMs). Their
 * RSVPs live in HighLevel (lib/highlevel/rsvp.ts, via /api/rsvp); this store is the browser's
 * copy: a signed-in member's list is loaded from the server on each visit (loadServerRsvps), so it
 * follows them to any device; a visitor's own RSVPs are remembered here so the page can say
 * "You're going". Sample productions (no `rsvp`) still RSVP locally, by id, as before.
 *
 * Each entry keeps when the production ENDS, so "My RSVPs" counts upcoming ones only and long-past
 * ones drop off by themselves (Ed, 2026-11-24).
 */

const KEY = "sp-member-rsvps";
const EVENT = "sp-member-rsvps";
const KEEP_AFTER_END_MS = 24 * 60 * 60 * 1000;

/** appt: the HighLevel appointment a visitor booked from this browser (so it can be re-checked). */
/** paid: a ticket bought with Stripe from this browser (kept: the booking reaches HighLevel a moment later). */
/** checkouts / paidAt: which Stripe purchases made it, and when, so it can be re-checked (Ed, 2026-12-27). */
type Rsvp = { id: string; end?: number; party?: number; real?: boolean; appt?: string; paid?: boolean; checkouts?: string[]; paidAt?: number };
type Rsvpable = { id: string; end: Date; rsvp?: { key: string; admission: string; going?: number } };

let cache: Rsvp[] | null = null;
let idsCache: string[] = [];
/** Latest "N going" per key from the server, so a count moves the moment you RSVP. */
let counts: Record<string, number> = {};

function endFromId(id: string): number | undefined {
  const real = id.match(/@(\d{12,14})$/);
  if (real) return Number(real[1]) + 3 * 3_600_000; // until the page tells us the real end
  const m = id.match(/(\d{4}-\d{2}-\d{2})/);
  return m ? Date.parse(`${m[1]}T23:59:59`) : undefined;
}

function read(): Rsvp[] {
  if (cache) return cache;
  let raw: unknown = [];
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {}
  const list: Rsvp[] = (Array.isArray(raw) ? raw : [])
    .map((x): Rsvp | null =>
      typeof x === "string"
        ? { id: x, end: endFromId(x) }
        : x && typeof x.id === "string"
          ? {
              id: x.id,
              end: typeof x.end === "number" ? x.end : undefined,
              party: typeof x.party === "number" ? x.party : undefined,
              real: x.real === true,
              appt: typeof x.appt === "string" ? x.appt : undefined,
              paid: x.paid === true,
              checkouts: Array.isArray(x.checkouts) ? x.checkouts.filter((c: unknown): c is string => typeof c === "string") : undefined,
              paidAt: typeof x.paidAt === "number" ? x.paidAt : undefined,
            }
          : null,
    )
    .filter((x): x is Rsvp => x !== null)
    .filter((x) => x.end === undefined || x.end > Date.now() - KEEP_AFTER_END_MS);
  cache = list;
  idsCache = list.map((x) => x.id);
  return list;
}

function write(list: Rsvp[]) {
  cache = list;
  idsCache = list.map((x) => x.id);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* lasts this visit */
  }
  setSession({ rsvps: upcomingRsvpCount() });
  window.dispatchEvent(new Event(EVENT));
}

/** What a production is RSVP'd under: its session key when it's real, else its id (samples). */
export const rsvpIdOf = (e: { id: string; rsvp?: { key: string } }) => e.rsvp?.key ?? e.id;

/** How many RSVPs are still to come (not yet ended). What "My RSVPs" shows. */
export function upcomingRsvpCount(): number {
  const now = Date.now();
  return read().filter((x) => x.end === undefined || x.end > now).length;
}

const EMPTY: string[] = [];
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};
const getIds = () => {
  read();
  return idsCache;
};

/** The ids/keys you've RSVP'd to (for "Going" marks and filters). Compare with rsvpIdOf(e). */
export function useRsvps(): string[] {
  return useSyncExternalStore(subscribe, getIds, () => EMPTY);
}

/** "N going" for a real production: the latest the server told us, else what the page loaded with. */
export function useGoing(e: { rsvp?: { key: string; going?: number } }): number | undefined {
  const key = e.rsvp?.key;
  const n = useSyncExternalStore(
    subscribe,
    () => (key ? counts[key] : undefined),
    () => undefined,
  );
  return n ?? e.rsvp?.going;
}

let loaded: Promise<void> | null = null;
/**
 * Bring this browser's RSVPs in line with HighLevel (once per page load). A signed-in member:
 * their list from the server. A visitor: each real RSVP they made here is re-checked by its
 * appointment id, so one cancelled from the email's link stops saying "You're going"
 * (Ed, 2026-12-19). One from before ids were kept can't be checked, so it's dropped.
 */
export function loadServerRsvps(): Promise<void> {
  const mine = read().filter((x) => x.id.includes("@"));
  const check = mine.map((x) => x.appt).filter((x): x is string => Boolean(x));
  const paidIds = mine.flatMap((x) => (x.paid ? x.checkouts ?? [] : []));
  const q = new URLSearchParams();
  if (check.length) q.set("check", check.join(","));
  if (paidIds.length) q.set("paid", paidIds.join(","));
  loaded ??= fetch(`/api/rsvp${q.size ? `?${q.toString()}` : ""}`, { cache: "no-store" })
    .then((r) => r.json())
    .then((j: { member?: boolean; rsvps?: { key: string; party: number }[]; live?: string[]; paid?: string[] }) => {
      const samples = read().filter((x) => !x.id.includes("@"));
      // A ticket bought here stays marked while any of its purchases is still booked in HighLevel,
      // or for 10 minutes after paying (the booking lands a moment later). Cancelled in HighLevel or
      // refunded in Stripe: the mark goes (Ed, 2026-12-27). One kept before purchases were recorded
      // can't be checked, so it goes too.
      const livePaid = new Set(j.paid ?? []);
      const paidStillOn = (x: Rsvp) => (x.checkouts ?? []).some((c) => livePaid.has(c)) || (x.paidAt !== undefined && Date.now() - x.paidAt < 10 * 60_000);
      if (j.member) {
        const server = (j.rsvps ?? []).map((r): Rsvp => ({ id: r.key, end: endFromId(r.key), party: r.party, real: true }));
        // The server is the record for real sessions; samples stay as they were, and so does a
        // ticket just paid for whose booking hasn't reached HighLevel yet.
        const paid = read().filter((x) => x.paid && paidStillOn(x) && !server.some((s) => s.id === x.id));
        write([...samples, ...server, ...paid]);
        return;
      }
      const live = new Set(j.live ?? []);
      const kept = read().filter((x) => !x.id.includes("@") || (x.paid ? paidStillOn(x) : Boolean(x.appt && live.has(x.appt))));
      if (kept.length !== read().length) write(kept);
    })
    .catch(() => {});
  return loaded;
}

/** A ticket paid for with Stripe (the page they came back to says so): "You have a ticket" from now on. */
export function markPaid(key: string, checkout?: string) {
  const cur = read();
  const had = cur.find((x) => x.id === key && x.paid);
  if (had && (!checkout || had.checkouts?.includes(checkout))) return;
  const checkouts = [...(had?.checkouts ?? []), ...(checkout ? [checkout] : [])];
  write([...cur.filter((x) => x.id !== key), { id: key, end: endFromId(key), party: 1, real: true, paid: true, checkouts, paidAt: Date.now() }]);
}

/** Is this one a paid ticket (so "Can't make it" means a refund, not a tap)? */
export function isPaid(key: string): boolean {
  return read().some((x) => x.id === key && x.paid);
}

export type RsvpPerson = { firstName: string; lastName?: string; email: string; phone: string; smsConsent?: boolean; typoConfirmed?: boolean };
export type RsvpOutcome = { ok: true; going?: number } | { ok: false; error: string; field?: string; suggestion?: string; full?: boolean };

/**
 * RSVP (or un-RSVP) to a production. Real ones go to /api/rsvp (a signed-in member books as
 * themselves; a visitor passes `person`); samples just toggle here. Optimistic: the mark changes
 * at once and goes back if the server says no.
 */
export async function toggleRsvp(e: Rsvpable, opts: { party?: number; person?: RsvpPerson } = {}): Promise<RsvpOutcome> {
  const id = rsvpIdOf(e);
  const cur = read();
  const going = cur.some((x) => x.id === id);
  const end = e.end.getTime();

  if (!e.rsvp) {
    write(going ? cur.filter((x) => x.id !== id) : [...cur, { id, end }]);
    return { ok: true };
  }

  const party = opts.party ?? 1;
  write(going ? cur.filter((x) => x.id !== id) : [...cur.filter((x) => x.id !== id), { id, end, party, real: true }]);
  try {
    const res = await fetch("/api/rsvp", {
      method: going ? "DELETE" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(going ? { key: id } : { key: id, party, page: location.pathname, ...(opts.person ?? {}) }),
    });
    const j = (await res.json().catch(() => ({}))) as { ok?: boolean; going?: number; error?: string; field?: string; suggestion?: string; full?: boolean; appointmentId?: string };
    if (!j.ok) {
      write(cur); // put it back
      return { ok: false, error: j.error ?? "Couldn't save that just now.", field: j.field, suggestion: j.suggestion, full: j.full };
    }
    // Keep the appointment id, so a later visit can check it's still on (cancelled by email?).
    if (!going && j.appointmentId) write(read().map((x) => (x.id === id ? { ...x, appt: j.appointmentId } : x)));
    if (typeof j.going === "number") {
      counts = { ...counts, [id]: j.going };
      window.dispatchEvent(new Event(EVENT));
    }
    return { ok: true, going: j.going };
  } catch {
    write(cur);
    return { ok: false, error: "No connection. Try again." };
  }
}

/**
 * Drop local RSVPs to SAMPLE productions that aren't on the calendar any more, so "My RSVPs" and
 * the Calendar's "Going" agree (Ed, 2026-11-24). Real ones are HighLevel's to keep or drop; their
 * end time is filled in from the page.
 */
export function reconcileRsvps(events: { id: string; start: Date; end: Date; rsvp?: { key: string } }[]) {
  if (!events.length) return;
  const known = new Set(events.map(rsvpIdOf));
  const last = Math.max(...events.map((e) => e.end.getTime()));
  const cur = read();
  const ends = new Map(events.map((e) => [rsvpIdOf(e), e.end.getTime()]));
  const kept = cur
    .filter((x) => x.real || x.id.includes("@") || known.has(x.id) || (x.end !== undefined && x.end > last))
    .map((x) => (ends.has(x.id) && x.end !== ends.get(x.id) ? { ...x, end: ends.get(x.id) } : x));
  if (kept.length !== cur.length || kept.some((x, i) => x.end !== cur[i]?.end)) write(kept);
  else syncRsvpCount();
}

/** Bring the saved count in line (on load): it was stored once and could have gone stale. */
export function syncRsvpCount() {
  setSession({ rsvps: upcomingRsvpCount() });
}
