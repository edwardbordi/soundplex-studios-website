"use client";

import { useRouter } from "next/navigation";
import { Tabs } from "@realiizlabs/admin/shell";

/** Studio → Members sections (Ed, 2026-12-25): the members list, the wall's order, the referrals report. */
export type CollectiveView = "members" | "levels" | "wall" | "referrals";

// `actions`: the current tab's buttons, on the right of the same row (Ed, 2026-12-25: not a
// lopsided row of their own).
export default function CollectiveTabs({ view, counts, actions }: { view: CollectiveView; counts?: Partial<Record<CollectiveView, number>>; actions?: React.ReactNode }) {
  const router = useRouter();
  const opt = (value: CollectiveView, label: string) => ({ value, label, ...(counts?.[value] != null ? { suffix: String(counts[value]) } : {}) });
  return (
    <div className="relative mb-6">
      {actions && <div className="absolute bottom-2 right-0 flex gap-2">{actions}</div>}
      <Tabs
        label="Members sections"
        value={view}
        onChange={(v) => router.push(v === "members" ? "/admin/collective" : `/admin/collective?view=${v}`, { scroll: false })}
        options={[opt("members", "Members"), opt("levels", "Levels"), opt("wall", "Wall order"), opt("referrals", "Referrals")]}
      />
    </div>
  );
}
