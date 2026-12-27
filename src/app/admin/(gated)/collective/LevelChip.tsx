"use client";

import { LevelGlyph } from "@/app/members/LevelBadges";
import { colorOf, type LevelBadge } from "@/lib/members/levels";

/** A level in Studio: its badge square (as members see it) and its name in Studio's text color. */
export default function LevelChip({ level, size = 16, showName = true }: { level: Pick<LevelBadge, "name" | "color" | "icon">; size?: number; showName?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px]" style={{ color: "var(--text-secondary)" }} title={level.name}>
      <span className="inline-grid shrink-0 place-items-center rounded-[4px] text-[#0b0b0b]" style={{ width: size, height: size, background: colorOf(level.color).fill }}>
        <LevelGlyph icon={level.icon} size={Math.round(size * 0.68)} />
      </span>
      {showName && level.name}
    </span>
  );
}
