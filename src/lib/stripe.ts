import "server-only";
import crypto from "node:crypto";

/**
 * Stripe Checkout for SoundPlex tickets (Ed, 2026-12-22: "without having to go build a form
 * somewhere"). The site makes a Checkout page for one ticket at the production's price; Stripe
 * takes the card and emails the receipt; the webhook (/api/tickets/webhook) books the person onto
 * the room's RSVP calendar in HighLevel only once the payment has gone through.
 *
 * Env (George's own Stripe account; money goes straight to him):
 *   STRIPE_SECRET_KEY       sk_live_… (or sk_test_… to try it)
 *   STRIPE_WEBHOOK_SECRET   whsec_… from the webhook endpoint set up in Stripe
 * Without the secret key, ticket productions fall back to their own ticket link, if any.
 * No Stripe library: three plain HTTPS calls and a signature check.
 */

const API = "https://api.stripe.com/v1";

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

type Json = Record<string, unknown>;

/** Stripe's form encoding, nested keys included: { a: { b: "1" } } → a[b]=1. */
function form(obj: Json, prefix = "", out = new URLSearchParams()): URLSearchParams {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") form(v as Json, key, out);
    else out.append(key, String(v));
  }
  return out;
}

/** The Stripe API version that takes ui_mode "embedded_page" (Stripe said so, Dec 2026). */
const EMBEDDED_API_VERSION = "2026-03-25.dahlia";

async function call(path: string, body?: Json, version?: string): Promise<{ ok: boolean; json: Json }> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return { ok: false, json: {} };
  try {
    const res = await fetch(`${API}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${key}`, ...(version ? { "Stripe-Version": version } : {}), ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
      body: body ? form(body).toString() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const json = ((await res.json().catch(() => ({}))) ?? {}) as Json;
    if (!res.ok) console.error("[stripe]", res.status, (json.error as Json | undefined)?.message ?? "");
    return { ok: res.ok, json };
  } catch (err) {
    console.error("[stripe] unreachable:", (err as Error).message);
    return { ok: false, json: {} };
  }
}

/**
 * Checkout for one ticket. Open for 30 minutes (Stripe's shortest).
 *
 * Embedded (Ed, 2026-12-23): Stripe's form sits inside our own page (ui_mode "embedded_page"), so
 * the moment payment finishes our page says "You're in", with no trip to Stripe's site and no
 * pause on its "complete" screen. `returnUrl` is only used when a card needs a bank's check on
 * another page (3D Secure); otherwise Stripe stays put and calls onComplete in the browser.
 * Hosted (no publishable key set): the old full-page Checkout, via successUrl / cancelUrl.
 */
export async function createTicketCheckout(t: {
  name: string;
  description: string;
  amountCents: number;
  /** Tickets in this purchase (1–10): one line item, Stripe charges amountCents × quantity. */
  quantity?: number;
  email: string;
  successUrl: string;
  cancelUrl: string;
  embedded?: boolean;
  metadata: Record<string, string>;
}): Promise<{ id: string; url: string | null; clientSecret: string | null } | null> {
  const r = await call(
    "/checkout/sessions",
    {
      mode: "payment",
      line_items: { 0: { quantity: Math.max(1, Math.min(10, Math.floor(t.quantity ?? 1))), price_data: { currency: "usd", unit_amount: t.amountCents, product_data: { name: t.name, description: t.description } } } },
      customer_email: t.email || undefined,
      // George's coupon codes (Ed, 2026-12-27): Stripe shows an "Add promotion code" box and checks
      // the code. Codes are made in George's Stripe dashboard (HighLevel's coupons don't reach Stripe).
      allow_promotion_codes: true,
      ...(t.embedded
        ? { ui_mode: "embedded_page", redirect_on_completion: "if_required", return_url: t.successUrl }
        : { success_url: t.successUrl, cancel_url: t.cancelUrl }),
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60 + 30,
      metadata: t.metadata,
      payment_intent_data: { description: t.name, metadata: t.metadata },
    },
    // "embedded_page" needs this API version or newer. Pinned on this one call only, so the
    // account's own version (and every other call and webhook) stays as it is.
    t.embedded ? EMBEDDED_API_VERSION : undefined,
  );
  const id = typeof r.json.id === "string" ? r.json.id : null;
  const url = typeof r.json.url === "string" ? r.json.url : null;
  const clientSecret = typeof r.json.client_secret === "string" ? r.json.client_secret : null;
  if (!r.ok || !id) return null;
  if (t.embedded ? !clientSecret : !url) return null;
  return { id, url, clientSecret };
}

export type Checkout = {
  id: string;
  paid: boolean;
  amountTotal: number;
  /** Taken off by a promotion code, in cents (0 when none was used). */
  discountCents: number;
  /** The promotion code's id (promo_…), when one was used. */
  promotionCodeId: string | null;
  paymentIntentId: string | null;
  metadata: Record<string, string>;
};

export function toCheckout(j: Json): Checkout {
  const discounts = (j.discounts as Json[] | undefined) ?? [];
  const promo = discounts.map((d) => d.promotion_code).find((p) => typeof p === "string" || (p && typeof p === "object"));
  const pi = j.payment_intent;
  return {
    id: String(j.id ?? ""),
    paid: j.payment_status === "paid",
    amountTotal: Number(j.amount_total ?? 0),
    discountCents: Number((j.total_details as Json | undefined)?.amount_discount ?? 0),
    promotionCodeId: typeof promo === "string" ? promo : promo ? String((promo as Json).id ?? "") || null : null,
    paymentIntentId: typeof pi === "string" ? pi : pi && typeof pi === "object" ? String((pi as Json).id ?? "") || null : null,
    metadata: Object.fromEntries(Object.entries((j.metadata as Json | undefined) ?? {}).map(([k, v]) => [k, String(v)])),
  };
}

/** The code a buyer typed (e.g. "MEMBER20"), for the HighLevel note. Null if Stripe doesn't answer. */
export async function promotionCodeText(id: string | null): Promise<string | null> {
  if (!id || !/^promo_[A-Za-z0-9]+$/.test(id)) return null;
  const r = await call(`/promotion_codes/${id}`);
  return r.ok && typeof r.json.code === "string" ? r.json.code : null;
}

/**
 * A ticket payment and how many of its tickets have been refunded so far, from the payment's own
 * metadata (the checkout copies its metadata there). `released` is how many seats we've already
 * given back for refunds, so a webhook Stripe sends twice never frees the same seats twice.
 */
export async function getTicketPayment(paymentIntentId: string): Promise<{ metadata: Record<string, string>; amountCents: number; refundedCents: number } | null> {
  if (!/^pi_[A-Za-z0-9]+$/.test(paymentIntentId)) return null;
  const r = await call(`/payment_intents/${paymentIntentId}?expand[]=latest_charge`);
  if (!r.ok) return null;
  const charge = (r.json.latest_charge as Json | null) ?? null;
  return {
    metadata: Object.fromEntries(Object.entries((r.json.metadata as Json | undefined) ?? {}).map(([k, v]) => [k, String(v)])),
    amountCents: Number(charge?.amount ?? r.json.amount_received ?? r.json.amount ?? 0),
    refundedCents: Number(charge?.amount_refunded ?? 0),
  };
}

/** Record on the payment how many seats have been given back for refunds (see getTicketPayment). */
export async function markSeatsReleased(paymentIntentId: string, released: number): Promise<boolean> {
  if (!/^pi_[A-Za-z0-9]+$/.test(paymentIntentId)) return false;
  const r = await call(`/payment_intents/${paymentIntentId}`, { metadata: { released: String(released) } });
  return r.ok;
}

/** Tickets refunded so far on a payment: refunded money divided by what one ticket actually cost (after any code). */
export function ticketsRefunded(quantity: number, amountCents: number, refundedCents: number): number {
  if (quantity <= 0 || amountCents <= 0 || refundedCents <= 0) return 0;
  if (refundedCents >= amountCents) return quantity;
  return Math.min(quantity, Math.floor((refundedCents + 1) / (amountCents / quantity)));
}

export async function getCheckout(id: string): Promise<Checkout | null> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return null;
  const r = await call(`/checkout/sessions/${id}`);
  return r.ok ? toCheckout(r.json) : null;
}

/** Stripe's webhook signature ("t=…,v1=…"): HMAC-SHA256 of "t.body", within five minutes. */
export function verifyStripeSignature(body: string, header: string | null, secret: string, now = Date.now()): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(now / 1000 - Number(t)) > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

/** One paid ticket, for the Productions report: which session, how much, how much went back. */
export type TicketSale = { checkoutId: string; key: string; slug: string; quantity: number; amountCents: number; refundedCents: number; createdMs: number };

/**
 * Every paid ticket checkout created since `sinceMs`, with what was refunded on it (null when
 * Stripe isn't set up or didn't answer). Paged 100 at a time, up to 2,000.
 */
export async function listTicketSales(sinceMs: number): Promise<TicketSale[] | null> {
  if (!stripeConfigured()) return null;
  const out: TicketSale[] = [];
  let after = "";
  for (let page = 0; page < 20; page++) {
    const q = new URLSearchParams({ limit: "100", "created[gte]": String(Math.floor(sinceMs / 1000)), "expand[]": "data.payment_intent.latest_charge" });
    if (after) q.set("starting_after", after);
    const r = await call(`/checkout/sessions?${q.toString()}`);
    if (!r.ok) return page === 0 ? null : out;
    const data = (r.json.data as Json[] | undefined) ?? [];
    for (const s of data) {
      const c = toCheckout(s);
      if (!c.paid || !c.metadata.key) continue;
      const charge = ((s.payment_intent as Json | null)?.latest_charge as Json | null) ?? null;
      out.push({
        checkoutId: c.id,
        key: c.metadata.key,
        slug: c.metadata.slug ?? "",
        quantity: Math.max(1, Number(c.metadata.qty ?? 1) || 1),
        amountCents: c.amountTotal,
        refundedCents: Number(charge?.amount_refunded ?? 0),
        createdMs: Number(s.created ?? 0) * 1000,
      });
    }
    if (!r.json.has_more || !data.length) break;
    after = String(data[data.length - 1].id);
  }
  return out;
}
