import { z } from "zod";
import { isAllowedOrigin } from "../../../lib/api-guard";
import { checkEmail } from "../../../lib/email";
import { findSession } from "../../../lib/events/sessions";
import { ticketPriceOf } from "../../../lib/events/schema";
import { seatsTaken } from "../../../lib/highlevel/rsvp";
import { currentMember } from "../../../lib/members/server";
import { SITE_TIMEZONE } from "../../../lib/site-config";
import { createTicketCheckout, getCheckout, stripeConfigured } from "../../../lib/stripe";

/**
 * /api/tickets — paid tickets with Stripe Checkout (Ed, 2026-12-22).
 *   POST  { key, firstName, lastName, email, phone, smsConsent, page, embedded } → { ok, url } or,
 *         embedded, { ok, id, clientSecret } for Stripe's form on our own page. `quantity` tickets (1–10,
 *         Ed 2026-12-27), one buyer's details. A signed-in member pays as themselves (profile details).
 *         Nothing is written to HighLevel here: the webhook books them once Stripe says paid.
 *   GET   ?session=cs_… → { paid, key }: for the page they come back to, to say "You're in".
 * The session is re-checked here (real, on, takes tickets, has room). Same-origin, honeypot.
 */

const Post = z.object({
  key: z.string().regex(/^[a-z-]+@\d{12,14}$/),
  firstName: z.string().trim().max(60).default(""),
  lastName: z.string().trim().max(60).default(""),
  email: z.string().trim().max(254).default(""),
  phone: z.string().trim().max(30).default(""),
  smsConsent: z.boolean().default(false),
  /** How many tickets in this purchase (Ed, 2026-12-27): guests' names are taken at the door. */
  quantity: z.number().int().min(1).max(10).default(1),
  typoConfirmed: z.boolean().default(false),
  /** One more ticket for someone else: use the details typed in, even for a signed-in member. */
  guest: z.boolean().default(false),
  /** The browser can show Stripe's form on our page (it has the publishable key). */
  embedded: z.boolean().default(false),
  page: z.string().max(300).regex(/^\//).default("/studio-productions"),
  fax: z.string().max(0).optional(), // honeypot
});

const ipOf = (req: Request) => {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd ? fwd.split(",")[0].trim() : (req.headers.get("x-real-ip") ?? "unknown");
};

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (!stripeConfigured()) return Response.json({ ok: false, error: "Tickets aren't on sale online yet." });
  let parsed;
  try {
    parsed = Post.safeParse(await request.json());
  } catch {
    return Response.json({ ok: false, error: "Bad request" }, { status: 400 });
  }
  if (!parsed.success) return Response.json({ ok: false, error: "Check the details and try again." }, { status: 400 });
  const b = parsed.data;

  const found = await findSession(b.key);
  if ("error" in found) return Response.json({ ok: false, error: found.error });
  const fm = found.production;
  const price = ticketPriceOf(fm);
  if (price === undefined) return Response.json({ ok: false, error: fm.admission === "rsvp" ? "This one is free. Just RSVP." : fm.admission === "elsewhere" ? "Tickets for this one are on the host's own page." : "No ticket needed for this one." });

  const m = await currentMember().catch(() => null);
  const member = m && m.status === "active" ? m : null;
  if (found.membersOnly && !member) return Response.json({ ok: false, error: "This one's for members. Sign in first." }, { status: 401 });

  let person;
  if (member && !b.guest) {
    person = { firstName: member.first_name || "Member", lastName: member.last_name ?? "", email: member.email, phone: member.phone ?? "" };
  } else {
    if (!b.firstName) return Response.json({ ok: false, field: "firstName", error: "Add your first name." });
    if (b.phone.replace(/\D/g, "").length < 10) return Response.json({ ok: false, field: "phone", error: "Add a 10-digit mobile number." });
    const check = await checkEmail(b.email, { typoConfirmed: b.typoConfirmed });
    if (!check.ok) {
      return Response.json({
        ok: false,
        field: "email",
        ...(check.reason === "likely-typo" ? { suggestion: check.suggestion, error: `Did you mean @${check.suggestion}?` } : { error: check.reason === "malformed" ? "That email doesn’t look right." : "That email domain can’t receive mail." }),
      });
    }
    person = { firstName: b.firstName, lastName: b.lastName, email: b.email, phone: b.phone };
  }

  const taken = await seatsTaken(found.room, found.start.getTime());
  if (taken !== null && taken >= found.capacity) return Response.json({ ok: false, full: true, error: "Sold out." });
  if (taken !== null && taken + b.quantity > found.capacity) {
    const left = found.capacity - taken;
    return Response.json({ ok: false, left, error: `Only ${left} ${left === 1 ? "ticket" : "tickets"} left.` });
  }

  const origin = new URL(request.url).origin;
  const back = (q: string) => `${origin}${b.page}${b.page.includes("?") ? "&" : "?"}${q}`;
  const when = found.start.toLocaleString("en-US", { timeZone: SITE_TIMEZONE, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
  const checkout = await createTicketCheckout({
    name: `${fm.title} ticket`,
    // George's own words first, if he wrote any (Ed, 2026-12-23), then when and where.
    description: [fm.ticketDescription, `${when} at SoundPlex Studios, Pennsauken NJ`].filter(Boolean).join(" · "),
    amountCents: Math.round(price * 100),
    quantity: b.quantity,
    email: person.email,
    successUrl: back("ticket=paid&checkout={CHECKOUT_SESSION_ID}"),
    cancelUrl: back("ticket=cancelled"),
    embedded: b.embedded,
    metadata: {
      key: b.key,
      slug: fm.slug,
      firstName: person.firstName,
      lastName: person.lastName,
      email: person.email,
      phone: person.phone,
      qty: String(b.quantity),
      member: member && !b.guest ? "1" : "",
      sms: (!member || b.guest) && b.smsConsent ? "1" : "",
      page: b.page,
      ip: ipOf(request),
    },
  });
  if (!checkout) return Response.json({ ok: false, error: "Couldn't open the payment page just now. Try again in a minute." });
  return Response.json(b.embedded ? { ok: true, id: checkout.id, clientSecret: checkout.clientSecret } : { ok: true, url: checkout.url });
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("checkout") ?? "";
  const c = await getCheckout(id);
  if (!c) return Response.json({ paid: false });
  const startMs = Number(c.metadata.key?.split("@")[1] ?? 0);
  return Response.json({ paid: c.paid, key: c.metadata.key ?? null, slug: c.metadata.slug ?? null, email: c.metadata.email ?? null, start: startMs || null });
}
