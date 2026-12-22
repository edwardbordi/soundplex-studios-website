"use client";

import { useEffect, useState } from "react";
import { markPaid } from "../../../lib/members/rsvps";
import Check from "./Check";

/**
 * Coming back from Stripe's payment page (/api/tickets sends them to ?ticket=paid&checkout=cs_…
 * or ?ticket=cancelled). Paid: asks the server to confirm with Stripe, marks the ticket on this
 * device ("You have a ticket") and says so. Cancelled: says nothing was charged. Then tidies the
 * address bar. Renders nothing on a normal visit.
 */
export default function TicketReturn() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const url = new URL(location.href);
    const state = url.searchParams.get("ticket");
    if (!state) return;
    const checkout = url.searchParams.get("checkout") ?? "";
    url.searchParams.delete("ticket");
    url.searchParams.delete("checkout");
    history.replaceState(null, "", url.pathname + (url.search ? url.search : "") + url.hash);
    if (state !== "paid") {
      queueMicrotask(() => setMsg({ ok: false, text: "Payment canceled. Nothing was charged." }));
      return;
    }
    fetch(`/api/tickets?checkout=${encodeURIComponent(checkout)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { paid?: boolean; key?: string | null; email?: string | null }) => {
        if (j.paid && j.key) {
          markPaid(j.key);
          setMsg({ ok: true, text: `You're in. Your ticket is paid and the receipt is on its way${j.email ? ` to ${j.email}` : ""}. We'll remind you before it starts.` });
        } else {
          setMsg({ ok: false, text: "We couldn't confirm the payment yet. If you were charged, your receipt from Stripe is your ticket." });
        }
      })
      .catch(() => setMsg({ ok: false, text: "We couldn't confirm the payment yet. If you were charged, your receipt from Stripe is your ticket." }));
  }, []);

  if (!msg) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-20 z-50 flex justify-center px-4">
      <div className={`flex max-w-xl items-start gap-3 rounded-[6px] border px-4 py-3 text-[14px] leading-relaxed shadow-2xl ${msg.ok ? "border-[#4cc773]/50 bg-[#0d1a12] text-[#b9f0cb]" : "border-white/20 bg-[#141414] text-white/80"}`}>
        {msg.ok && <Check />}
        <p className="flex-1">{msg.text}</p>
        <button type="button" onClick={() => setMsg(null)} className="text-white/50 hover:text-white" aria-label="Close">
          ×
        </button>
      </div>
    </div>
  );
}
