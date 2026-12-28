"use client";

/**
 * Profile text limits, shown before they bite (Ed, 2026-12-27): saving used to trim longer text
 * silently, so a card could end mid-word. The boxes stop at the limit and always show a count
 * (Ed, 2026-12-28: "the UI does not show 5/300"). Text saved before the limits existed can still
 * be longer: the count says how much to cut, and saving stops with a message (tooLong) instead of
 * cutting it. Keep these in step with the trims in ProfileForm and StartWizard.
 */
export const PROFILE_LIMITS = { role: 80, business: 120, bio: 300, offers: 400, looking: 400 } as const;

const NAMES: Record<keyof typeof PROFILE_LIMITS, string> = {
  role: "What you do",
  business: "Business",
  bio: "A line about you",
  offers: "What you offer",
  looking: "What you're looking for",
};

/** The first limited field that's over, as a sentence to show on save; null when all fit. */
export function tooLong(f: Partial<Record<keyof typeof PROFILE_LIMITS, string>>, only?: readonly string[]): string | null {
  for (const key of Object.keys(PROFILE_LIMITS) as (keyof typeof PROFILE_LIMITS)[]) {
    if (only && !only.includes(key)) continue;
    const n = (f[key] ?? "").trim().length;
    const max = PROFILE_LIMITS[key];
    if (n > max) return `"${NAMES[key]}" is ${n} characters. Cut ${n - max} so it fits in ${max}, then save.`;
  }
  return null;
}

export default function CharCount({ value, max }: { value: string; max: number }) {
  const n = value.length;
  const over = n > max;
  return (
    <span className={`mt-1 block text-right text-[12px] normal-case tracking-normal tabular-nums ${n >= max ? "text-[#e2735e]" : "text-(--mx-faint)"}`} aria-live="polite">
      {over ? `${n}/${max}: cut ${n - max} to save` : n === max ? `${max}/${max}: that's the limit` : `${n}/${max}`}
    </span>
  );
}
