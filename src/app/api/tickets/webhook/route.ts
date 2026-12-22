import { revalidateTag } from "next/cache";
import { findSession } from "../../../../lib/events/sessions";
import { RSVP_TAG, bookRsvp } from "../../../../lib/highlevel/rsvp";
import { toCheckout, verifyStripeSignature } from "../../../../lib/stripe";

/**
 * /api/tickets/webhook — Stripe tells us a ticket was paid (checkout.session.completed, or
 * .async_payment_succeeded). Only then is the person written to HighLevel: their contact, an
 * appointment on the room's RSVP calendar (so they count, and get the reminders), the
 * rsvp-<production>, paid-ticket and ticket-<production> tags, and a note with the amount.
 * Paid means booked: it doesn't re-check capacity. Safe to receive twice (Stripe retries): the
 * same person and session updates the same appointment.
 *
 * In Stripe: Developers → Webhooks → add https://<site>/api/tickets/webhook with those two
 * events; its signing secret goes in STRIPE_WEBHOOK_SECRET.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.text();
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  if (!verifyStripeSignature(body, request.headers.get("stripe-signature"), secret)) return new Response("bad signature", { status: 400 });

  let event: { type?: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("bad body", { status: 400 });
  }
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return Response.json({ received: true });
  const c = toCheckout(event.data?.object ?? {});
  if (!c.paid) return Response.json({ received: true, waiting: "payment" });
  const md = c.metadata;
  if (!md.key) return Response.json({ received: true, skipped: "not a ticket" });

  const found = await findSession(md.key);
  if ("error" in found) {
    // Paid for something that's no longer on (canceled while they paid): flag it, Stripe refunds by hand.
    console.error("[tickets] paid but session gone", md.key, c.id, found.error);
    return Response.json({ received: true, problem: found.error });
  }
  const [room] = md.key.split("@");
  const r = await bookRsvp({
    room,
    start: found.start,
    end: found.end,
    production: { slug: found.production.slug, title: found.production.title, capacity: found.capacity },
    person: { firstName: md.firstName || "Guest", lastName: md.lastName ?? "", email: md.email ?? "", phone: md.phone ?? "" },
    party: 1,
    member: md.member === "1",
    smsConsent: md.sms === "1",
    page: md.page || "/studio-productions",
    ip: md.ip || "unknown",
    paid: { amountCents: c.amountTotal, checkoutId: c.id },
  });
  if (!r.ok) {
    console.error("[tickets] paid but couldn't book", c.id, r.error);
    return new Response("retry", { status: 500 }); // Stripe tries again
  }
  revalidateTag(RSVP_TAG, { expire: 0 });
  return Response.json({ received: true, booked: true });
}
