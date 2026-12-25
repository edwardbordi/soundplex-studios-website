"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { referralTargets } from "../../../../../lib/members/referrals";
import { startConversation } from "../../../../../lib/members/messages";
import ContactIcons from "../../../ContactIcons";

/** The profile page's message, call, email and website buttons (message opens the conversation). */
export default function ProfileActions(props: { id: string; name: string; phone: string | null; email: string | null; canMessage: boolean; website: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // "Send a referral" shows only when they take referrals and you give them (Ed, 2026-12-25).
  const [refers, setRefers] = useState(false);
  const [terms, setTerms] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    referralTargets().then((t) => {
      if (!live) return;
      const them = t.find((x) => x.id === props.id);
      setRefers(!!them);
      setTerms(them?.terms ?? null);
    });
    return () => {
      live = false;
    };
  }, [props.id]);
  const message = async () => {
    setErr(null);
    setBusy(true);
    const r = await startConversation(props.id);
    if (r.ok) return router.push(`/members/messages/${r.id}`);
    setBusy(false);
    setErr(r.error);
  };
  return (
    <div>
      <ContactIcons name={props.name} phone={props.phone} email={props.email} canMessage={props.canMessage} onMessage={() => void message()} busy={busy} website={props.website} />
      {err && <p className="mt-2 text-[13px] text-[#e2735e]">{err}</p>}
      {refers && (
        <div className="mt-3">
          <Link href={`/members/referrals?to=${props.id}`} className="inline-flex rounded-[4px] border border-(--mx-line-strong) px-4 py-2 text-[14px] text-(--mx-soft) hover:border-(--mx-gold) hover:text-(--mx-text)">
            Send {props.name.split(" ")[0]} a referral
          </Link>
          {/* Their referral terms, so members see the deal while browsing (Ed, 2026-12-25). */}
          <p className="mt-2 max-w-md text-[13px] text-(--mx-muted)">
            <span className="text-(--mx-faint)">Referral terms: </span>
            {terms ?? "None set. Agree them between you."}
          </p>
        </div>
      )}
    </div>
  );
}
