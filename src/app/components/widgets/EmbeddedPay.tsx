"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Stripe's payment form inside our own page (Ed, 2026-12-23), so buyers never leave the site and
 * there's no pause on Stripe's "complete" screen. Stripe.js comes from js.stripe.com, as Stripe
 * requires (never bundled). The moment payment finishes, onComplete fires and the page announces
 * the ticket (TicketReturn listens for "soundplex:ticket-paid"). Booking still happens through the
 * webhook, exactly as before; closing this early just leaves an unpaid session to expire.
 */

const PK = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";
const SCRIPT = "https://js.stripe.com/endive/stripe.js";

/** True when the site can show the form itself; otherwise buyers go to Stripe's own page. */
export const canEmbed = () => PK.startsWith("pk_");

type EmbeddedCheckout = { mount: (el: HTMLElement) => void; destroy: () => void };
type EmbedOpts = { fetchClientSecret: () => Promise<string>; onComplete?: () => void };
/** createEmbeddedCheckoutPage is the current name; initEmbeddedCheckout the older one. */
type StripeJs = { createEmbeddedCheckoutPage?: (o: EmbedOpts) => Promise<EmbeddedCheckout>; initEmbeddedCheckout?: (o: EmbedOpts) => Promise<EmbeddedCheckout> };
declare global {
  interface Window {
    Stripe?: (key: string) => StripeJs;
  }
}

let loading: Promise<void> | null = null;
function loadStripeJs(): Promise<void> {
  if (window.Stripe) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error("Stripe didn't load"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * The one payment form on the page. Stripe allows a single embedded Checkout at a time, so it's
 * shared by client secret and destroyed only once nothing on the page is using it.
 */
type Active = { secret: string; promise: Promise<EmbeddedCheckout>; users: number; mounted: boolean };
let active: Active | null = null;

function start(secret: string, onComplete: () => void): Active {
  if (active && active.secret === secret) return active;
  if (active) stop(active, true);
  const promise = loadStripeJs().then(() => {
    const stripe = window.Stripe!(PK);
    const create = (stripe.createEmbeddedCheckoutPage ?? stripe.initEmbeddedCheckout)?.bind(stripe);
    if (!create) throw new Error("This Stripe.js can't embed Checkout");
    return create({ fetchClientSecret: async () => secret, onComplete });
  });
  active = { secret, promise, users: 0, mounted: false };
  return active;
}

function stop(a: Active, force = false) {
  if (!force && a.users > 0) return;
  if (active === a) active = null;
  a.promise.then((c) => c.destroy()).catch(() => {});
}

export default function EmbeddedPay({ id, clientSecret, title, onClose, onPaid }: { id: string; clientSecret: string; title: string; onClose: () => void; onPaid?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  // Callbacks by ref: a parent re-render must never tear down and rebuild Stripe's form.
  const done = useRef({ onClose, onPaid });
  useEffect(() => {
    done.current = { onClose, onPaid };
  });
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mine = start(clientSecret, () => {
      window.dispatchEvent(new CustomEvent("soundplex:ticket-paid", { detail: { checkout: id } }));
      done.current.onPaid?.();
      done.current.onClose();
    });
    mine.users++;
    let gone = false;
    mine.promise
      .then((c) => {
        if (gone || mine.mounted || !box.current) return;
        c.mount(box.current);
        mine.mounted = true;
        setReady(true);
      })
      .catch((err) => {
        console.error("[pay] Stripe's form didn't load:", err);
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      mine.users--;
      // React (in development) starts a component twice; wait a tick so that second start can
      // reuse this same form instead of asking Stripe for another.
      window.setTimeout(() => stop(mine), 0);
    };
  }, [id, clientSecret]);

  // Escape closes it, like any other dialog on the site.
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && done.current.onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label={`Pay for ${title}`} className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/80 px-3 py-6 sm:py-12">
      <div className="w-full max-w-[560px] rounded-[8px] bg-white text-[#111] shadow-2xl">
        <div className="flex items-center justify-between border-b border-black/10 px-4 py-3">
          <p className="text-[14px] font-semibold">{title}</p>
          <button type="button" onClick={onClose} className="text-[13px] text-black/60 hover:text-black" aria-label="Close payment">
            Close ×
          </button>
        </div>
        <div className="min-h-[320px] p-1">
          {!ready && !failed && <p className="p-6 text-center text-[14px] text-black/60">Loading the secure payment form…</p>}
          {failed && <p className="p-6 text-center text-[14px] text-[#b3261e]">The payment form didn&apos;t load. Check your connection and try again.</p>}
          <div ref={box} />
        </div>
      </div>
    </div>
  );
}
