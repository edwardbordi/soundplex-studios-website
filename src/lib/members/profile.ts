/**
 * How complete a member's profile is (Ed, 2026-12-21: the new-member wizard). Pure: used by the
 * wizard, the "Finish your profile" card on Now, and Studio's member list, so all three agree.
 * Contact details and socials are optional, so they don't count.
 */
export type ProfileBits = {
  photo_url?: string | null;
  portrait_url?: string | null;
  role?: string | null;
  bio?: string | null;
  offers?: string | null;
  looking?: string | null;
  /** Full profile (2026-12-22). Counted only where the caller loaded them, so an older list isn't marked down. */
  services?: string[] | null;
  about?: string | null;
};

export const PROFILE_ITEMS: { key: keyof ProfileBits; label: string }[] = [
  { key: "photo_url", label: "Profile photo" },
  { key: "portrait_url", label: "Wall portrait" },
  { key: "role", label: "What you do" },
  { key: "bio", label: "A line about you" },
  { key: "offers", label: "What you offer" },
  { key: "looking", label: "What you're looking for" },
  { key: "services", label: "Services" },
  { key: "about", label: "About you and your work" },
];

const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : typeof v === "string" && v.trim().length > 0);
/** The newer items count only when the row has them (selected, and the migration has run). */
const OPTIONAL_NEW = new Set<keyof ProfileBits>(["services", "about"]);

export function profileProgress(m: ProfileBits): { done: number; total: number; percent: number; missing: string[] } {
  const items = PROFILE_ITEMS.filter((i) => !OPTIONAL_NEW.has(i.key) || i.key in m);
  const missing = items.filter((i) => !filled(m[i.key])).map((i) => i.label);
  const total = items.length;
  const done = total - missing.length;
  return { done, total, percent: Math.round((done / total) * 100), missing };
}
