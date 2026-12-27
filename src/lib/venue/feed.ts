"use client";

import { useSyncExternalStore } from "react";

/**
 * The live activity feed for the SoundPlex demo (Ed, 2026-10-11): little "what's happening"
 * notes, shown to each viewer by who they are. Members see members (full name, photo) coming and
 * going; everyone sees ticket sales (first name + last initial) and shows starting soon.
 * In memory only. Simulated with the sample calendar; real with the real one (Ed, 2026-12-27).
 */
export type FeedItem = {
  id: number;
  audience: "members" | "all";
  kind: "checkin" | "onway" | "left" | "ticket" | "soon" | "live" | "message";
  text: string;
  /** Who it's about, when it's a person. */
  who?: { name: string; photo?: string };
  at: number;
  /** One line per key: posting the same key again moves it to the top instead of repeating it. */
  key?: string;
};

/** A real RSVP or ticket purchase, as /api/live-activity sends it (lib/highlevel/activity.ts). */
export type LiveActivity = { id: string; who: string; kind: "ticket" | "rsvp"; seats: number; title: string; startISO: string; at: number };

let items: FeedItem[] = [];
let seq = 0;
const subs = new Set<() => void>();

/** Post a line. `at` is when it happened (a real purchase keeps its own time); default now. */
export function pushFeed(f: Omit<FeedItem, "id" | "at"> & { at?: number }) {
  const rest = f.key ? items.filter((i) => i.key !== f.key) : items;
  items = [{ ...f, id: ++seq, at: f.at ?? Date.now() }, ...rest].slice(0, 30);
  subs.forEach((s) => s());
}

export function clearMembersFeed() {
  items = items.filter((i) => i.audience === "all");
  subs.forEach((s) => s());
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const EMPTY: FeedItem[] = [];
export const useFeed = () =>
  useSyncExternalStore(
    subscribe,
    () => items,
    () => EMPTY,
  );
