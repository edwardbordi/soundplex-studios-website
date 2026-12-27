"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { membersBrowser } from "../../lib/members/browser";
import { colorOf, type LevelBadge, type LevelIcon } from "../../lib/members/levels";

/**
 * Member level badges (Ed, 2026-12-27). The quiet look: a small medallion (the level's mark in a
 * hairline circle, in its color) right after the name, only on member cards and the full profile. Tapping it shows
 * the level's name and since when. Not in lists, messages or Who's here: there, the ring around
 * the member's photo carries the level's color instead.
 * One shared copy of every level and who holds it per tab, read from the members database
 * (only names, colors and icons; fees never leave the server). Refreshed every 5 minutes.
 */
type Store = { levels: LevelBadge[]; byMember: Map<string, { level: LevelBadge; since: string }[]> };
const EMPTY: Store = { levels: [], byMember: new Map() };
let state: Store = EMPTY;
let loadedAt = 0;
let loading = false;
const subs = new Set<() => void>();

async function load() {
  const sb = membersBrowser();
  if (!sb || loading) return;
  loading = true;
  try {
    const [lv, as] = await Promise.all([
      sb.from("member_levels").select("id, name, color, icon, renewal, position").order("position"),
      sb.from("member_level_assignments").select("member_id, level_id, since"),
    ]);
    if (lv.error || as.error) return; // not set up yet, or not an active member: no badges
    const levels = (lv.data ?? []) as LevelBadge[];
    const byId = new Map(levels.map((l) => [l.id, l]));
    const byMember = new Map<string, { level: LevelBadge; since: string }[]>();
    for (const a of (as.data ?? []) as { member_id: string; level_id: string; since: string }[]) {
      const level = byId.get(a.level_id);
      if (!level) continue;
      const list = byMember.get(a.member_id) ?? [];
      list.push({ level, since: a.since });
      byMember.set(a.member_id, list);
    }
    for (const list of byMember.values()) list.sort((x, y) => x.level.position - y.level.position);
    state = { levels, byMember };
    loadedAt = Date.now();
    subs.forEach((f) => f());
  } finally {
    loading = false;
  }
}

function subscribe(f: () => void) {
  subs.add(f);
  if (!loadedAt || Date.now() - loadedAt > 300_000) void load();
  return () => {
    subs.delete(f);
  };
}

export function useLevels(): Store {
  return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}

/** A member's levels, top level first. */
export function useMemberLevels(memberId: string) {
  return useLevels().byMember.get(memberId) ?? [];
}


/**
 * The color of a member's level, for the ring around their photo everywhere (Ed, 2026-12-27: a
 * quiet color code without the mark on every screen); gold when they have none.
 */
export function useRingColor(memberId: string): string {
  const top = useMemberLevels(memberId)[0];
  return top ? colorOf(top.level.color).fill : "#d4a030";
}

export function LevelGlyph({ icon, size = 12, thin = false }: { icon: LevelIcon | string; size?: number; thin?: boolean }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: thin ? 1.8 : 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {icon === "crown" ? (
        <path {...p} d="M3 7l4.5 4L12 5l4.5 6L21 7l-2 11H5z" />
      ) : icon === "users" ? (
        <g {...p}>
          <circle cx="9" cy="8.5" r="3" />
          <path d="M3.5 18.5c0-3 2.5-5.5 5.5-5.5s5.5 2.5 5.5 5.5" />
          <circle cx="16.5" cy="9.5" r="2.5" />
          <path d="M16.2 14c2.5.3 4.3 2.3 4.3 4.5" />
        </g>
      ) : icon === "link" ? (
        <g {...p}>
          <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
          <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
        </g>
      ) : icon === "diamond" ? (
        <g {...p}>
          <path d="M6 4h12l3 5-9 11L3 9z" />
          <path d="M3 9h18" />
        </g>
      ) : icon === "bolt" ? (
        <path {...p} d="M13 3L5 14h6l-1 7 8-11h-6z" />
      ) : icon === "heart" ? (
        <path {...p} d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
      ) : icon === "music" ? (
        <g {...p}>
          <circle cx="7" cy="17" r="3" />
          <circle cx="17" cy="15" r="3" />
          <path d="M10 17V5l10-2v12" />
        </g>
      ) : (
        <path {...p} d="M12 3l2.8 5.8 6.2.8-4.5 4.4 1.1 6.3L12 17.3l-5.6 3 1.1-6.3L3 9.6l6.2-.8z" />
      )}
    </svg>
  );
}

/**
 * Small squares after a name, one per level. `tappable`: tapping them opens a popover with each
 * level's full name (and "since" for a permanent level). Leave it off inside another button or
 * link (a list row that opens on tap): there the names show on hover only.
 */
export function LevelIcons({ memberId, size = 16, className = "", tappable = false }: { memberId: string; size?: number; className?: string; tappable?: boolean }) {
  const mine = useMemberLevels(memberId);
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent | TouchEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", off);
    document.addEventListener("touchstart", off);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", off);
      document.removeEventListener("touchstart", off);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  if (!mine.length) return null;
  const names = mine.map((x) => x.level.name).join(", ");
  // The medallion (Ed, 2026-12-27, option 2): the mark inside a hairline circle, in the level's color.
  const squares = mine.map(({ level }) => (
    <span
      key={level.id}
      className="inline-grid shrink-0 place-items-center rounded-full border"
      style={{ width: Math.round(size * 1.35), height: Math.round(size * 1.35), borderColor: colorOf(level.color).fill, color: colorOf(level.color).fill }}
    >
      <LevelGlyph icon={level.icon} size={Math.round(size * 0.74)} />
    </span>
  ));
  if (!tappable) {
    return (
      <span className={`inline-flex shrink-0 items-center gap-1 align-middle ${className}`} title={names} role="img" aria-label={names}>
        {squares}
      </span>
    );
  }
  return (
    <span ref={wrap} className={`relative inline-flex shrink-0 align-middle ${className}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={`Membership: ${names}`} title={names} className="inline-flex items-center gap-1 rounded-[4px] p-0.5 -m-0.5 opacity-90 hover:opacity-100">
        {squares}
      </button>
      {open && (
        <span role="dialog" aria-label="Membership levels" className="absolute left-0 top-full z-30 mt-2 flex w-max max-w-[80vw] flex-col gap-1 rounded-[6px] border border-white/12 bg-[#141414] px-3 py-2 text-left font-normal normal-case tracking-normal">
          {mine.map(({ level, since }) => (
            <span key={level.id} className="whitespace-nowrap text-[13px]" style={{ color: colorOf(level.color).text }}>
              {level.name}
              {since ? <span className="text-white/55"> · since {since.slice(0, 4)}</span> : null}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
