"use client";

import { useState } from "react";
import type { AdminMember } from "@/lib/members/admin-actions";
import WallOrder from "./WallOrder";

/** The Wall order tab: holds the list so a save shows as saved straight away. */
export default function WallOrderTab({ initial }: { initial: AdminMember[] }) {
  const [members, setMembers] = useState(initial);
  const onWall = members.filter((m) => m.status === "active" && m.on_wall && m.wall_review === "approved");
  if (onWall.length === 0) {
    return <p className="text-sm" style={{ color: "var(--text-muted)" }}>No one is on the public wall yet. Approve members on the Members tab and they’ll show here.</p>;
  }
  return <WallOrder members={members} onSaved={(ids) => setMembers((list) => list.map((x) => (ids.includes(x.id) ? { ...x, wall_order: ids.indexOf(x.id) + 1 } : x)))} />;
}
