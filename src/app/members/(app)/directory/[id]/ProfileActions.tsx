"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { startConversation } from "../../../../../lib/members/messages";
import ContactIcons from "../../../ContactIcons";

/** The profile page's message, call, email and website buttons (message opens the conversation). */
export default function ProfileActions(props: { id: string; name: string; phone: string | null; email: string | null; canMessage: boolean; website: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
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
    </div>
  );
}
