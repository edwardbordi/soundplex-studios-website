import { revalidateTag } from "next/cache";
import { isAllowedOrigin } from "../../../../lib/api-guard";
import { RSVP_TAG, markShowed } from "../../../../lib/highlevel/rsvp";
import { currentMember } from "../../../../lib/members/server";

/**
 * POST /api/rsvp/showed — the signed-in member just checked in: mark any RSVP of theirs that's
 * happening now as "showed" in HighLevel (attendance for George; Ed, 2026-12-20). Called by the
 * site's check-in (MemberBridge). Members only; it only ever touches the caller's own RSVPs.
 */
export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return Response.json({ ok: false }, { status: 401 });
  const m = await currentMember().catch(() => null);
  if (!m || m.status !== "active") return Response.json({ ok: false }, { status: 401 });
  const marked = await markShowed(m.email).catch(() => 0);
  if (marked) revalidateTag(RSVP_TAG, { expire: 0 });
  return Response.json({ ok: true, marked });
}
