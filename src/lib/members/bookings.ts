"use client";

import { useSyncExternalStore } from "react";

/**
 * The signed-in member's own room bookings (from /api/rooms/mine, i.e. HighLevel), loaded once
 * per page, so the members area can show "Your booking · SoundLounge" where everyone else sees
 * "Private booking" (Ed, 2026-12-19). Changing or cancelling goes through George for now.
 */
export type MyBooking = { id: string; room: string; start: number; end: number };

const EVENT = "sp-my-bookings";
let mine: MyBooking[] = [];
let loaded: Promise<void> | null = null;

export function loadMyBookings(force = false): Promise<void> {
  if (force) loaded = null;
  loaded ??= fetch("/api/rooms/mine", { cache: "no-store" })
    .then((r) => r.json())
    .then((j: { bookings?: MyBooking[] }) => {
      mine = j.bookings ?? [];
      window.dispatchEvent(new Event(EVENT));
    })
    .catch(() => {});
  return loaded;
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};
const EMPTY: MyBooking[] = [];

export function useMyBookings(): MyBooking[] {
  return useSyncExternalStore(subscribe, () => mine, () => EMPTY);
}

/** Is this calendar item one of mine? By id, or (belt and braces) the same room and start. */
export const isMine = (list: MyBooking[], e: { id: string; room: string; start: Date }) =>
  list.some((b) => b.id === e.id || (b.room === e.room && b.start === e.start.getTime()));
