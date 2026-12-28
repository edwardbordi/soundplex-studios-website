import { revalidateTag } from "next/cache";
import { z } from "zod";
import { isAllowedOrigin } from "../../../lib/api-guard";
import { checkEmail } from "../../../lib/email";
import { RSVP_TAG, bookRsvp, cancelRsvp, liveRsvps, myRsvps, stillBooked } from "../../../lib/highlevel/rsvp";
import { getCheckout } from "../../../lib/stripe";
import { currentMember } from "../../../lib/members/server";
import { findSession as findLiveSession } from "../../../lib/events/sessions";

/**
 * /api/rsvp — free RSVPs to Studio Productions, into the room's HighLevel RSVP calendar
 * (lib/highlevel/rsvp.ts).
 *   GET     the signed-in member's RSVPs ({ member, rsvps: [{ key, party }] })
 *   POST    RSVP (or change party size). A signed-in member books as themselves (profile
 *           details; anything sent is ignored). A visitor sends name, email, mobile; public
 *           productions only. Members-only productions need a signed-in, active member.
 *   DELETE  a member cancels their own RSVP.
 * Everything is re-checked here against the live calendar: the session must really exist in
 * that room at that time, its production must be ready and take free RSVPs, and there must be room.
 * Same-origin gated, with a honeypot.
 */

const Key = z.string().regex(/^[a-z-]+@\d{12,14}$/);

const Post = z.object({
  key: Key,
  // One person per RSVP (Ed, 2026-12-19): everyone coming RSVPs as themselves. The party-size
  // plumbing in lib/highlevel/rsvp.ts stays (harmless at 1) in case that ever changes.
  party: z.literal(1).default(1),
  firstName: z.string().trim().max(60).default(""),
  lastName: z.string().trim().max(60).default(""),
  email: z.string().trim().max(254).default(""),
  phone: z.string().trim().max(30).default(""),
  smsConsent: z.boolean().default(false),
  typoConfirmed: z.boolean().default(false),
  page: z.string().max(300).default("/"),
  fax: z.string().max(0).optional(), // honeypot
});

const ipOf = (req: Request) => {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd ? fwd.split(",")[0].trim() : (req.headers.get("x-real-ip") ?? "unknown");
};

/** The real session behind a key, and its production (lib/events/sessions.ts), when it takes free RSVPs. */
async function findSession(key: string) {
  const found = await findLiveSession(key);
  if ("error" in found) return found;
  const fm = found.production;
  if (fm.admission !== "rsvp") return { error: fm.admission === "ticket" ? "This one needs a ticket." : fm.admission === "elsewhere" ? "Sign-ups for this one are on the host's own page." : "No RSVP needed for this one. Just come." } as const;
  return { room: found.room, booking: { start: found.start, end: found.end }, production: { slug: fm.slug, title: fm.title, capacity: found.capacity }, membersOnly: found.membersOnly } as const;
}

/**
 * Which of this browser's ticket purchases (?paid=cs_…,cs_…) are still booked in HighLevel
 * (Ed, 2026-12-27): one cancelled in HighLevel or refunded in Stripe stops saying "You have a ticket".
 * A purchase that can't be checked counts as still on.
 */
async function livePaid(request: Request): Promise<string[]> {
  const ids = (new URL(request.url).searchParams.get("paid") ?? "")
    .split(",")
    .filter((x) => /^cs_[A-Za-z0-9_]{8,200}$/.test(x))
    .slice(0, 10);
  const out: string[] = [];
  await Promise.all(
    ids.map(async (id) => {
      const c = await getCheckout(id).catch(() => null);
      if (!c) return void out.push(id); // Stripe didn't answer: keep
      if (!c.paid || !c.metadata.key || !c.metadata.email) return;
      const on = await stillBooked(c.metadata.key, c.metadata.email).catch(() => null);
      if (on !== false) out.push(id);
    }),
  );
  return out;
}

export async function GET(request: Request) {
  const m = await currentMember().catch(() => null);
  const paid = await livePaid(request);
  if (!m || m.status !== "active") {
    // A visitor's browser asks which of ITS appointments are still on (?check=id,id), so a
    // cancellation from the email's link shows here too.
    const ids = (new URL(request.url).searchParams.get("check") ?? "")
      .split(",")
      .filter((x) => /^[A-Za-z0-9_-]{8,64}$/.test(x))
      .slice(0, 20);
    return Response.json({ member: false, rsvps: [], live: ids.length ? await liveRsvps(ids).catch(() => ids) : [], paid });
  }
  return Response.json({ member: true, rsvps: await myRsvps(m.email).catch(() => []), paid });
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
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

  const m = await currentMember().catch(() => null);
  const member = m && m.status === "active" ? m : null;
  if (found.membersOnly && !member) return Response.json({ ok: false, error: "This one's for members. Sign in to RSVP." }, { status: 401 });

  let person;
  if (member) {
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

  const r = await bookRsvp({
    room: found.room,
    start: found.booking.start,
    end: found.booking.end,
    production: found.production,
    person,
    party: b.party,
    member: Boolean(member),
    smsConsent: !member && b.smsConsent,
    page: b.page,
    ip: ipOf(request),
  });
  if (r.ok) revalidateTag(RSVP_TAG, { expire: 0 });
  return Response.json(r);
}

export async function DELETE(request: Request) {
  if (!isAllowedOrigin(request)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const m = await currentMember().catch(() => null);
  if (!m || m.status !== "active") return Response.json({ ok: false, error: "Sign in to change your RSVPs." }, { status: 401 });
  let key: string;
  try {
    key = Key.parse(((await request.json()) as { key?: unknown }).key);
  } catch {
    return Response.json({ ok: false, error: "Bad request" }, { status: 400 });
  }
  const [room, ms] = key.split("@");
  const r = await cancelRsvp({ room, start: new Date(Number(ms)), email: m.email });
  if (r.ok) revalidateTag(RSVP_TAG, { expire: 0 });
  return Response.json(r.ok ? { ok: true, going: r.going } : { ok: false, error: "Couldn't cancel just now. Try again in a minute." });
}
