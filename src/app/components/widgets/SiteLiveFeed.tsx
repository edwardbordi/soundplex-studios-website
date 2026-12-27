"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { LiveActivity } from "../../../lib/venue/feed";
import { usePathname } from "next/navigation";
import LiveFeed from "./LiveFeed";
import MemberPresenceFeed from "./MemberPresenceFeed";
import { useVenueSession } from "../../../lib/venue/session";
import { membersConfigured } from "../../../lib/members/env";
import { eventsAround, fromCalItems } from "../../../lib/venue/data";
import type { CalItem } from "../../../lib/events/constants";

/**
 * "Live at SoundPlex" on EVERY page (Ed, 2026-10-28) — mounted once in the root layout, fed the
 * same calendar as Studio Productions. Never inside Studio (/admin).
 *
 * With the sample calendar on, it runs on simulated activity. With the real calendars (Ed,
 * 2026-12-27) everything in it is real: the last week's RSVPs and ticket purchases (first name and
 * last initial, /api/live-activity), what's on now and next with real seats left, and for
 * signed-in members, members checking in, on the way, moving and leaving (MemberPresenceFeed).
 */
const subscribe = (cb: () => void) => {
  const t = window.setInterval(cb, 60_000);
  return () => window.clearInterval(t);
};
const minuteNow = () => Math.floor(Date.now() / 60_000);

export default function SiteLiveFeed({ items, showSamples }: { items: CalItem[]; showSamples: boolean }) {
  const path = usePathname();
  const { member } = useVenueSession();
  const realMember = member && membersConfigured();
  // Real RSVPs and ticket purchases, asked once a minute (not with the sample calendar).
  const [activity, setActivity] = useState<LiveActivity[]>([]);
  useEffect(() => {
    if (showSamples) return;
    let stop = false;
    const load = () =>
      fetch("/api/live-activity")
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { activity?: LiveActivity[] } | null) => {
          if (!stop && j?.activity) setActivity(j.activity);
        })
        .catch(() => {});
    void load();
    const t = window.setInterval(load, 60_000);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [showSamples]);
  const minute = useSyncExternalStore(subscribe, minuteNow, () => 0);
  const day = minute ? new Date(minute * 60_000).toDateString() : "";
  const events = useMemo(
    () => (minute ? [...fromCalItems(items), ...(showSamples ? eventsAround(new Date(minute * 60_000)) : [])].sort((a, b) => a.start.getTime() - b.start.getTime()) : []),
    [day, items, showSamples], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Not inside Studio, and not on the member sign-in / setup / profile pages (they're a quiet door).
  // Whole path segments: "/membership" is a public page, not the members area.
  if (!minute || /^\/(admin|members)(\/|$)/.test(path ?? "")) return null;
  return (
    <>
      {realMember && <MemberPresenceFeed />}
      <LiveFeed events={events} activity={activity} />
    </>
  );
}
