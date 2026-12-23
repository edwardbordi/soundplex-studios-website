"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { membersBrowser } from "../../../lib/members/browser";
import { isMissingColumn } from "../../../lib/members/full-profile";
import { profileProgress } from "../../../lib/members/profile";

/**
 * "Finish your profile" on Now (Ed, 2026-12-21): shown until the profile is complete, with what's
 * missing and one tap to Settings. "Not now" hides it for a week on this device; the × closes it
 * for good on this device (Ed, 2026-12-22: "they should be able to close it").
 */
const KEY = "sp-profile-nudge-hidden";
const CLOSED = "sp-profile-nudge-closed";
const WEEK = 7 * 86_400_000;

export default function ProfileNudge() {
  const [state, setState] = useState<{ percent: number; missing: string[] } | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(CLOSED)) return;
      const at = Number(localStorage.getItem(KEY) || 0);
      if (at && Date.now() - at < WEEK) return;
    } catch {
      /* storage blocked: show it */
    }
    const sb = membersBrowser();
    if (!sb) return;
    let alive = true;
    void (async () => {
      const { data } = await sb.auth.getUser();
      if (!data.user) return;
      const COLS = "photo_url, portrait_url, role, bio, offers, looking";
      let { data: row, error } = await sb.from("members").select(`${COLS}, services, about`).eq("id", data.user.id).maybeSingle();
      if (isMissingColumn(error)) ({ data: row, error } = await sb.from("members").select(COLS).eq("id", data.user.id).maybeSingle());
      if (!alive || !row) return;
      const p = profileProgress(row);
      if (p.percent < 100) setState({ percent: p.percent, missing: p.missing });
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!state) return null;
  const hide = (forGood = false) => {
    try {
      localStorage.setItem(forGood ? CLOSED : KEY, String(Date.now()));
    } catch {
      /* fine */
    }
    setState(null);
  };

  return (
    <div className="mb-6 flex flex-wrap items-center gap-4 rounded-[8px] rounded-bl-none border border-[#d4a030]/45 bg-[linear-gradient(135deg,rgba(212,160,48,0.12),rgba(212,160,48,0.03))] p-4 sm:p-5">
      <div className="relative grid h-12 w-12 shrink-0 place-items-center" aria-hidden="true">
        <svg viewBox="0 0 36 36" className="h-12 w-12 -rotate-90">
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--mx-line-strong)" strokeWidth="3" />
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="#d4a030" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(state.percent / 100) * 97.4} 97.4`} />
        </svg>
        <span className="absolute text-[11px] font-semibold text-(--mx-text)">{state.percent}%</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-[family-name:var(--font-poppins)] text-[16px] font-medium text-(--mx-text)">Finish your profile</p>
        <p className="mt-0.5 text-[13.5px] text-(--mx-muted)">Still to add: {state.missing.join(", ").toLowerCase()}.</p>
      </div>
      <div className="flex items-center gap-4">
        <Link href="/members/settings?tab=profile" className="rounded-[4px] bg-(--mx-gold) px-3.5 py-2 text-[13.5px] font-semibold text-[#141414] hover:brightness-110">
          Finish it
        </Link>
        <button type="button" onClick={() => hide()} className="text-[13.5px] text-(--mx-muted) hover:text-(--mx-text)">
          Not now
        </button>
        <button type="button" onClick={() => hide(true)} title="Don't show this again" aria-label="Close, and don't show this again" className="grid h-7 w-7 place-items-center rounded-full text-[18px] leading-none text-(--mx-faint) hover:bg-(--mx-hover) hover:text-(--mx-text)">
          ×
        </button>
      </div>
    </div>
  );
}
