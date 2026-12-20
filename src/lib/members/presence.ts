"use client";

import { useEffect, useSyncExternalStore } from "react";
import { membersBrowser } from "./browser";

/**
 * Who's at the Plex right now (Ed, 2026-10-30; live "Who's here" 2026-12-20).
 *
 * Read from public.check_ins. The database only returns live check-ins (4 h "here", 1 h "on my
 * way") of members who chose "Show me to other members", plus your own; presence_counts() adds
 * how many are in each room INCLUDING the hidden ones (numbers only). Each visible member's name,
 * photo and role come from public.members.
 *
 * One shared copy per tab. It updates the moment anyone visible checks in, moves or leaves
 * (Supabase realtime on check_ins), at once when YOU do (PRESENCE_EVENT), and every 30 s anyway
 * (that also catches hidden members, whose changes realtime doesn't send to other people).
 */
export type Presence = { room: string; kind: "here" | "on_way" };
export type Person = { id: string; first_name: string; last_name: string; photo_url: string | null; role: string | null };
export type RoomCount = { here: number; on_way: number };
export type WhosHere = {
  /** member id → where (visible members, plus you) */
  map: Map<string, Presence>;
  /** room → how many, hidden members included */
  counts: Record<string, RoomCount>;
  /** member id → name, photo, role (visible members, plus you) */
  people: Record<string, Person>;
  /** your member id ("" until known) */
  me: string;
};
export const PRESENCE_EVENT = "sp-members-presence";

const EMPTY: WhosHere = { map: new Map(), counts: {}, people: {}, me: "" };
let state: WhosHere = EMPTY;
const subs = new Set<() => void>();
let timer: number | null = null;
let channel: { unsubscribe: () => unknown } | null = null;

async function refresh() {
  const sb = membersBrowser();
  if (!sb) return;
  const [{ data: auth }, { data, error }, { data: countRows }] = await Promise.all([
    sb.auth.getUser(),
    sb.from("check_ins").select("member_id, room, kind"),
    sb.rpc("presence_counts"),
  ]);
  if (error) return;
  const rows = (data ?? []) as { member_id: string; room: string; kind: Presence["kind"] }[];
  const map = new Map(rows.map((r) => [r.member_id, { room: r.room, kind: r.kind }]));

  // Names and photos for anyone we don't have yet.
  const people = { ...state.people };
  const missing = rows.map((r) => r.member_id).filter((id) => !people[id]);
  if (missing.length) {
    const { data: ppl } = await sb.from("members").select("id, first_name, last_name, photo_url, role").in("id", missing);
    for (const p of (ppl ?? []) as Person[]) people[p.id] = p;
  }

  const counts: Record<string, RoomCount> = {};
  for (const c of (countRows ?? []) as { room: string; here: number; on_way: number }[]) counts[c.room] = { here: c.here, on_way: c.on_way };
  // Before the counts function exists (migration not applied yet), count what we can see.
  if (!countRows) for (const r of rows) (counts[r.room] ??= { here: 0, on_way: 0 })[r.kind === "here" ? "here" : "on_way"]++;

  state = { map, counts, people, me: auth.user?.id ?? "" };
  subs.forEach((f) => f());
}

const onEvent = () => void refresh();

function subscribe(f: () => void) {
  subs.add(f);
  if (subs.size === 1) {
    void refresh();
    timer = window.setInterval(refresh, 30_000);
    window.addEventListener(PRESENCE_EVENT, onEvent);
    // Live: someone checks in, moves or leaves → everyone's "Who's here" updates in a second or two.
    const sb = membersBrowser();
    if (sb) {
      const ch = sb
        .channel("check-ins")
        .on("postgres_changes", { event: "*", schema: "public", table: "check_ins" }, () => void refresh())
        .subscribe();
      channel = { unsubscribe: () => sb.removeChannel(ch) };
    }
  }
  return () => {
    subs.delete(f);
    if (!subs.size) {
      if (timer) window.clearInterval(timer);
      timer = null;
      window.removeEventListener(PRESENCE_EVENT, onEvent);
      channel?.unsubscribe();
      channel = null;
    }
  };
}

function useCatchUp() {
  // Back on the tab after a while: catch up straight away.
  useEffect(() => {
    const back = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);
}

/** Everyone visible at the Plex: member id → where. */
export function usePresence(): Map<string, Presence> {
  const s = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  useCatchUp();
  return s.map;
}

/** Everything "Who's here" needs: where people are, room counts (hidden included), names, and you. */
export function useWhosHere(): WhosHere {
  const s = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  useCatchUp();
  return s;
}
