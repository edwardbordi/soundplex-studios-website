/**
 * Member levels (Ed, 2026-12-27): George's membership levels and the badge each one draws.
 * Shared by Studio (editing) and the members area (badges). The fees live only on the server
 * (lib/members/level-actions.ts); members never receive them.
 */
export type Renewal = "permanent" | "monthly" | "yearly";

/** What the members area may see of a level: enough to draw its badge. */
export type LevelBadge = { id: string; name: string; color: LevelColor; icon: LevelIcon; renewal: Renewal; position: number };

/** Everything about a level, for Studio. Membership fee in dollars; the discounts in percent off the standard price. */
export type Level = LevelBadge & {
  membership_fee: number | null;
  /** Percent off each room's standard booking rate. */
  booking_discount: number | null;
  ticket_discount: number | null;
  fee_notes: string;
  /** How many members hold it (Studio's list). */
  members?: number;
};

/** One member's hold on a level. renews_on null = permanent. */
export type LevelAssignment = { member_id: string; level_id: string; since: string; renews_on?: string | null };

/** The badge colors George can pick: each readable on the members area's black. */
export const LEVEL_COLORS = {
  gold: { label: "Gold", fill: "#d4a030", text: "#f0d040" },
  violet: { label: "Violet", fill: "#a77be0", text: "#c9a6f2" },
  teal: { label: "Teal", fill: "#3fb6a8", text: "#7fd8cc" },
  rose: { label: "Rose", fill: "#e0607e", text: "#f2a0b4" },
  blue: { label: "Blue", fill: "#4a90e2", text: "#9cc4f2" },
  silver: { label: "Silver", fill: "#a8b0b8", text: "#d8dde2" },
  green: { label: "Green", fill: "#5cb85c", text: "#a3dca3" },
  coral: { label: "Coral", fill: "#e8795a", text: "#f5b39f" },
} as const;
export type LevelColor = keyof typeof LEVEL_COLORS;

/** The badge icons George can pick (drawn in app/members/LevelBadges.tsx). */
export const LEVEL_ICONS = {
  crown: "Crown",
  users: "Group",
  link: "Link",
  star: "Star",
  diamond: "Diamond",
  bolt: "Bolt",
  heart: "Heart",
  music: "Music note",
} as const;
export type LevelIcon = keyof typeof LEVEL_ICONS;

export const RENEWALS: { value: Renewal; label: string }[] = [
  { value: "permanent", label: "Permanent" },
  { value: "monthly", label: "Renews monthly" },
  { value: "yearly", label: "Renews yearly" },
];

export const colorOf = (c: string) => LEVEL_COLORS[(c in LEVEL_COLORS ? c : "gold") as LevelColor];
export const isColor = (c: string): c is LevelColor => c in LEVEL_COLORS;
export const isIcon = (c: string): c is LevelIcon => c in LEVEL_ICONS;

/** The HighLevel tag for a level: "member-level-founding-member". */
export const levelTag = (name: string) =>
  `member-level-${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;

/** "Dec 2026", for "Founding member since Dec 2026". */
export const sinceLabel = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
};
