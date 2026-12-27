"use client";

import { useEffect, useRef } from "react";
import { useWhosHere, type Presence } from "../../../lib/members/presence";
import { pushFeed } from "../../../lib/venue/feed";
import { roomOf } from "../../../lib/venue/data";

/**
 * Real members' comings and goings in the "Live at SoundPlex" feed (Ed, 2026-12-27): replaces the
 * demo's made-up check-ins. Mounted only for a signed-in member (SiteLiveFeed). It watches the same
 * live "Who's here" data as the members area (lib/members/presence: only members who chose to be
 * shown, never hidden ones) and posts a line when someone else checks in, is on the way, moves
 * rooms or leaves. What's already true when the page opens is not announced, only changes after.
 * Renders nothing itself.
 */
export default function MemberPresenceFeed() {
  const { map, people, me } = useWhosHere();
  const prev = useRef<Map<string, Presence> | null>(null);

  useEffect(() => {
    // The store starts empty until its first read; wait for a real answer (it knows who you are).
    if (!me) return;
    const before = prev.current;
    prev.current = new Map(map);
    if (!before) return; // first look: no announcements

    const who = (id: string) => {
      const p = people[id];
      return p ? { name: [p.first_name, p.last_name].filter(Boolean).join(" "), photo: p.photo_url ?? undefined } : null;
    };
    for (const [id, now] of map) {
      if (id === me) continue;
      const was = before.get(id);
      const person = who(id);
      if (!person) continue;
      const room = roomOf(now.room).name;
      if (now.kind === "on_way") {
        if (!was || was.kind !== "on_way" || was.room !== now.room) pushFeed({ audience: "members", kind: "onway", who: person, text: `is on the way to ${room}` });
      } else if (!was || was.kind === "on_way") {
        pushFeed({ audience: "members", kind: "checkin", who: person, text: `checked into ${room}` });
      } else if (was.room !== now.room) {
        pushFeed({ audience: "members", kind: "checkin", who: person, text: `moved to ${room}` });
      }
    }
    for (const [id, was] of before) {
      if (id === me || map.has(id) || was.kind !== "here") continue;
      const person = who(id);
      if (person) pushFeed({ audience: "members", kind: "left", who: person, text: "headed out" });
    }
  }, [map, people, me]);

  return null;
}
