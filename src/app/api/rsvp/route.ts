import { revalidateTag } from "next/cache";
import { z } from "zod";
import { isAllowedOrigin } from "../../../lib/api-guard";
import { checkEmail } from "../../../lib/email";
import { getRoomBookings } from "../../../lib/highlevel/room-calendar";
import { RSVP_TAG, bookRsvp, cancelRsvp, liveRsvps, myRsvps, rsvpCalendars } from "../../../lib/highlevel/rsvp";
import { currentMember } from "../../../lib/members/server";
import { titleKey } from "../../../lib/series/schema";
import { seriesByTitle } from "../../../lib/series/series";
import { ROOM_CAPACITY } from "../../../lib/events/constants";

/**
 * /api/rsvp — RSVPs to recurring productions, into the room's HighLevel RSVP calendar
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

/** The real session behind a key, and its production — or why not. */
async function findSession(key: string) {
  const [room, ms] = key.split("@");
  const startMs = Number(ms);
  if (!rsvpCalendars()[room]) return { error: "RSVPs aren't open for this room yet." } as const;
  const bookings = await getRoomBookings(new Date(startMs - 3_600_000), new Date(startMs + 3_600_000));
  const b = bookings.find((x) => x.room === room && x.source === "appointment" && x.start.getTime() === startMs);
  const s = b ? seriesByTitle().get(titleKey(b.title)) : undefined;
  if (!b || !s || !s.ready || s.visibility === "private") return { error: "That session isn't on the calendar anymore." } as const;
  if (s.admission !== "rsvp") return { error: s.admission === "ticket" ? "This one needs a ticket." : "No RSVP needed for this one. Just come." } as const;
  if (b.end.getTime() < Date.now()) return { error: "That session is over." } as const;
  return { room, booking: b, production: { slug: s.slug, title: s.title, capacity: s.capacity ?? ROOM_CAPACITY[room] ?? 50 }, membersOnly: s.visibility === "members" } as const;
}

export async function GET(request: Request) {
  const m = await currentMember().catch(() => null);
  if (!m || m.status !== "active") {
    // A visitor's browser asks which of ITS appointments are still on (?check=id,id), so a
    // cancellation from the email's link shows here too.
    const ids = (new URL(request.url).searchParams.get("check") ?? "")
      .split(",")
      .filter((x) => /^[A-Za-z0-9_-]{8,64}$/.test(x))
      .slice(0, 20);
    return Response.json({ member: false, rsvps: [], live: ids.length ? await liveRsvps(ids).catch(() => ids) : [] });
  }
  return Response.json({ member: true, rsvps: await myRsvps(m.email).catch(() => []) });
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
