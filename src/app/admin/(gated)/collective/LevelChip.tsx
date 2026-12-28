"use client";

import { LevelGlyph } from "@/app/members/LevelBadges";
import { colorOf, type LevelBadge } from "@/lib/members/levels";

/** A level in Studio: its medallion (as members see it) and its name in Studio's text color. */
export default function LevelChip({ level, size = 16, showName = true }: { level: Pick<LevelBadge, "name" | "color" | "icon">; size?: number; showName?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px]" style={{ color: "var(--text-secondary)" }} title={level.name}>
      {/* The same medallion members see (Ed, 2026-12-27): the mark in a hairline circle, in the level's color. */}
      <span
        className="inline-grid shrink-0 place-items-center rounded-full border"
        style={{ width: Math.round(size * 1.25), height: Math.round(size * 1.25), borderColor: colorOf(level.color).fill, color: colorOf(level.color).fill }}
      >
        <LevelGlyph icon={level.icon} size={Math.round(size * 0.74)} />
      </span>
      {showName && level.name}
    </span>
  );
}
