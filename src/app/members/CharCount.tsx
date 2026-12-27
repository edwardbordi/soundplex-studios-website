"use client";

/**
 * Profile text limits, shown before they bite (Ed, 2026-12-27): saving used to trim longer text
 * silently, so a card could end mid-word. The boxes now stop at the limit and show a count as the
 * member gets close. Keep these in step with the trims in ProfileForm and StartWizard.
 */
export const PROFILE_LIMITS = { role: 80, business: 120, bio: 300, offers: 400, looking: 400 } as const;

export default function CharCount({ value, max }: { value: string; max: number }) {
  const n = value.length;
  if (n < max * 0.75) return null;
  return (
    <span className={`mt-1 block text-right text-[12px] normal-case tracking-normal ${n >= max ? "text-[#e2735e]" : "text-(--mx-faint)"}`} aria-live="polite">
      {n >= max ? `That's the limit: ${max} characters` : `${n}/${max}`}
    </span>
  );
}
