"use client";

import { useEffect, useState } from "react";
import { markPaid } from "../../../lib/members/rsvps";
import Check from "./Check";
import ShareLink from "./ShareLink";

type Msg = { ok: boolean; text: string; busy?: boolean; share?: { slug: string; title: string; key: string } } | null;

const NOT_YET = "We couldn't confirm the payment yet. If you were charged, your receipt from Stripe is your ticket.";

/** Ask the server to confirm a checkout with Stripe, then say "You're in" (or that it couldn't). */
function confirmTicket(checkout: string, setMsg: (m: Msg) => void) {
  // Say something at once (Ed, 2026-12-22: it looked like nothing was happening).
  queueMicrotask(() => setMsg({ ok: true, busy: true, text: "Payment received. Confirming your ticket…" }));
  fetch(`/api/tickets?checkout=${encodeURIComponent(checkout)}`, { cache: "no-store" })
    .then((r) => r.json())
    .then((j: { paid?: boolean; key?: string | null; slug?: string | null; email?: string | null }) => {
      if (!j.paid || !j.key) return setMsg({ ok: false, text: NOT_YET });
      markPaid(j.key, checkout);
      // The production's page, from what was bought (Ed, 2026-12-23): the link to send friends,
      // and a way back to buy one more. A members-only production has no public page.
      const onPage = document.querySelector("h1")?.textContent?.trim();
      setMsg({
        ok: true,
        text: `You're in. Your ticket is paid and the receipt is on its way${j.email ? ` to ${j.email}` : ""}. We'll remind you before it starts.`,
        ...(j.slug ? { share: { slug: j.slug, title: onPage || "SoundPlex Studios", key: j.key } } : {}),
      });
    })
    .catch(() => setMsg({ ok: false, text: NOT_YET }));
}

/**
 * Says "You're in" after a ticket is paid, two ways:
 * - Stripe's form on this page (EmbeddedPay, Ed 2026-12-23) fires "soundplex:ticket-paid" the
 *   moment payment finishes.
 * - Coming back from Stripe's own page (?ticket=paid&checkout=cs_… or ?ticket=cancelled): used
 *   when the form can't be embedded, or a card's bank check sends them away and back.
 * Either way the server confirms with Stripe, the ticket is marked on this device ("You have a
 * ticket") and the address bar is tidied. Renders nothing on a normal visit.
 */
export default function TicketReturn() {
  const [msg, setMsg] = useState<Msg>(null);

  useEffect(() => {
    const onPaid = (ev: Event) => {
      const checkout = (ev as CustomEvent<{ checkout?: string }>).detail?.checkout;
      if (checkout) confirmTicket(checkout, setMsg);
    };
    window.addEventListener("soundplex:ticket-paid", onPaid);
    return () => window.removeEventListener("soundplex:ticket-paid", onPaid);
  }, []);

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
    confirmTicket(checkout, setMsg);
  }, []);

  if (!msg) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-20 z-50 flex justify-center px-4">
      <div className={`flex max-w-xl items-start gap-3 rounded-[6px] border px-4 py-3 text-[14px] leading-relaxed shadow-2xl ${msg.ok ? "border-[#4cc773]/50 bg-[#0d1a12] text-[#b9f0cb]" : "border-white/20 bg-[#141414] text-white/80"}`}>
        {msg.busy ? <span className="mt-1 h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-[#4cc773]/30 border-t-[#4cc773]" aria-hidden="true" /> : msg.ok && <Check />}
        <div className="flex-1">
          <p>{msg.text}</p>
          {msg.share && (
            <>
              <a
                href={`/studio-productions/${msg.share.slug}?another=${encodeURIComponent(msg.share.key)}#dates-h`}
                className="mt-3 inline-block rounded-[4px] border border-[#4cc773]/50 px-3 py-1.5 text-[13px] font-semibold text-[#b9f0cb] hover:border-[#4cc773]"
              >
                Buy another ticket
              </a>
              <ShareLink slug={msg.share.slug} title={msg.share.title} kind="ticket" />
            </>
          )}
        </div>
        <button type="button" onClick={() => setMsg(null)} className="text-white/50 hover:text-white" aria-label="Close">
          ×
        </button>
      </div>
    </div>
  );
}
