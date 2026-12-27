import { revalidateTag } from "next/cache";
import { findSession } from "../../../../lib/events/sessions";
import { RSVP_TAG, bookRsvp, releaseSeats } from "../../../../lib/highlevel/rsvp";
import { getTicketPayment, markSeatsReleased, promotionCodeText, ticketsRefunded, toCheckout, verifyStripeSignature } from "../../../../lib/stripe";

/**
 * /api/tickets/webhook — Stripe tells us a ticket was paid (checkout.session.completed, or
 * .async_payment_succeeded). Only then is the person written to HighLevel: their contact, an
 * appointment on the room's RSVP calendar (so they count, and get the reminders), the
 * rsvp-<production>, paid-ticket and ticket-<production> tags, and a note with the amount.
 * Paid means booked: it doesn't re-check capacity. Safe to receive twice (Stripe retries): the
 * same person and session updates the same appointment.
 *
 * Refunds (Ed, 2026-12-27): charge.refunded gives seats back on its own. A full refund cancels the
 * booking; a partial one takes off as many seats as tickets were refunded (refund ÷ price paid per
 * ticket). How many seats were already given back is kept on the payment in Stripe (metadata
 * "released"), so a repeat of the same event never frees seats twice.
 *
 * In Stripe: Developers → Webhooks → add https://<site>/api/tickets/webhook with the events
 * checkout.session.completed, checkout.session.async_payment_succeeded and charge.refunded; its
 * signing secret goes in STRIPE_WEBHOOK_SECRET.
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
  if (event.type === "charge.refunded") return refunded(event.data?.object ?? {});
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
    party: Math.max(1, Math.min(10, Number(md.qty ?? 1) || 1)),
    member: md.member === "1",
    smsConsent: md.sms === "1",
    page: md.page || "/studio-productions",
    ip: md.ip || "unknown",
    paid: { amountCents: c.amountTotal, checkoutId: c.id, code: await promotionCodeText(c.promotionCodeId) },
  });
  if (!r.ok) {
    console.error("[tickets] paid but couldn't book", c.id, r.error);
    return new Response("retry", { status: 500 }); // Stripe tries again
  }
  revalidateTag(RSVP_TAG, { expire: 0 });
  return Response.json({ received: true, booked: true });
}

/** A ticket payment was refunded, fully or partly: give back the seats that haven't been given back yet. */
async function refunded(charge: Record<string, unknown>) {
  const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : "";
  if (!pi) return Response.json({ received: true, skipped: "no payment" });
  const pay = await getTicketPayment(pi);
  if (!pay) return new Response("retry", { status: 500 }); // Stripe didn't answer: try again
  const md = pay.metadata;
  if (!md.key || !md.email) return Response.json({ received: true, skipped: "not a ticket" });
  const qty = Math.max(1, Number(md.qty ?? 1) || 1);
  const due = ticketsRefunded(qty, pay.amountCents, pay.refundedCents);
  const already = Number(md.released ?? 0) || 0;
  if (due <= already) return Response.json({ received: true, released: already });

  const found = await findSession(md.key);
  const [room, ms] = md.key.split("@");
  const start = "error" in found ? new Date(Number(ms)) : found.start;
  const r = await releaseSeats({ room, start, email: md.email, seats: due - already, reason: `Refund in Stripe (${due} of ${qty} ${qty === 1 ? "ticket" : "tickets"} refunded)` });
  if (!r.ok) {
    console.error("[tickets] refund: couldn't free seats", pi, md.key);
    return new Response("retry", { status: 500 });
  }
  await markSeatsReleased(pi, due);
  revalidateTag(RSVP_TAG, { expire: 0 });
  return Response.json({ received: true, released: due, party: r.party });
}
