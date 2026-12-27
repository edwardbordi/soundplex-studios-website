"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { loadAsks, referralTargets, type BoardAsk } from "../../../../../lib/members/referrals";
import { startConversation } from "../../../../../lib/members/messages";
import { EYEBROW, PANEL } from "../../shared";

/**
 * "Looking for right now" on a member's profile (Ed, 2026-12-25): their open asks from the Asks
 * board, each with Refer someone and I can help. Gone when they close the ask or it runs out.
 */
export default function ProfileAsks({ id, first, isMe }: { id: string; first: string; isMe: boolean }) {
  const router = useRouter();
  const [asks, setAsks] = useState<BoardAsk[]>([]);
  const [canRefer, setCanRefer] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([loadAsks(), referralTargets()]).then(([b, t]) => {
      if (!live) return;
      setAsks(b.open.filter((a) => a.member_id === id));
      setCanRefer(t.some((x) => x.id === id));
    });
    return () => {
      live = false;
    };
  }, [id]);
  if (asks.length === 0) return null;
  const help = async () => {
    const res = await startConversation(id);
    if (res.ok) router.push(`/members/messages/${res.id}`);
    else setErr(res.error);
  };
  return (
    <section className={`${PANEL} border-(--mx-gold)/40 p-5 sm:p-7`}>
      <p className={EYEBROW}>Looking for right now</p>
      <ul className="mt-3 space-y-3">
        {asks.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 border-l-[3px] border-[#d4a030] bg-(--mx-gold)/[0.06] px-4 py-3">
            {/* min-w: on a phone the buttons drop below the ask instead of squeezing it (Ed, 2026-12-27). */}
            <span className="min-w-[13rem] flex-1 text-[15.5px]">{a.body}</span>
            {!isMe && (
              <span className="flex shrink-0 gap-2">
                <button type="button" onClick={() => void help()} className="rounded-[4px] border border-(--mx-line-strong) px-3.5 py-2 text-[13.5px] text-(--mx-soft) hover:border-(--mx-gold) hover:text-(--mx-text)">
                  I can help
                </button>
                {canRefer && (
                  <Link href={`/members/referrals?to=${id}&ask=${a.id}`} className="rounded-[4px] bg-(--mx-gold) px-3.5 py-2 text-[13.5px] font-medium text-[#141414]">
                    Refer someone
                  </Link>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {isMe && <p className="mt-3 text-[13px] text-(--mx-faint)">Your open asks, as members see them. Manage them in Referrals → Asks.</p>}
      {!isMe && <p className="mt-3 text-[13px] text-(--mx-faint)">From {first}’s asks on the Referrals board.</p>}
      {err && <p className="mt-2 text-[13px] text-[#e2735e]">{err}</p>}
    </section>
  );
}
