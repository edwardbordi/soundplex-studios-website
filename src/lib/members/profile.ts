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
};

export const PROFILE_ITEMS: { key: keyof ProfileBits; label: string }[] = [
  { key: "photo_url", label: "Profile photo" },
  { key: "portrait_url", label: "Wall portrait" },
  { key: "role", label: "What you do" },
  { key: "bio", label: "A line about you" },
  { key: "offers", label: "What you offer" },
  { key: "looking", label: "What you're looking for" },
];

const filled = (v: unknown) => typeof v === "string" && v.trim().length > 0;

export function profileProgress(m: ProfileBits): { done: number; total: number; percent: number; missing: string[] } {
  const missing = PROFILE_ITEMS.filter((i) => !filled(m[i.key])).map((i) => i.label);
  const total = PROFILE_ITEMS.length;
  const done = total - missing.length;
  return { done, total, percent: Math.round((done / total) * 100), missing };
}
