"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { membersBrowser } from "../../../lib/members/browser";
import { profileProgress } from "../../../lib/members/profile";

/**
 * "Finish your profile" on Now (Ed, 2026-12-21): shown until the profile is complete, with what's
 * missing and one tap to Settings. "Not now" hides it for a week on this device.
 */
const KEY = "sp-profile-nudge-hidden";
const WEEK = 7 * 86_400_000;

export default function ProfileNudge() {
  const [state, setState] = useState<{ percent: number; missing: string[] } | null>(null);

  useEffect(() => {
    try {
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
      const { data: row } = await sb.from("members").select("photo_url, portrait_url, role, bio, offers, looking").eq("id", data.user.id).maybeSingle();
      if (!alive || !row) return;
      const p = profileProgress(row);
      if (p.percent < 100) setState({ percent: p.percent, missing: p.missing });
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!state) return null;
  const hide = () => {
    try {
      localStorage.setItem(KEY, String(Date.now()));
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
        <button type="button" onClick={hide} className="text-[13.5px] text-(--mx-muted) hover:text-(--mx-text)">
          Not now
        </button>
      </div>
    </div>
  );
}
