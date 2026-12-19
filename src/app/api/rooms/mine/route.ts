import { myRoomBookings } from "../../../../lib/highlevel/rsvp";
import { currentMember } from "../../../../lib/members/server";

/**
 * GET /api/rooms/mine — the signed-in member's own upcoming room bookings ({ bookings: [{ id,
 * room, start, end }] }), so the members area shows them as theirs instead of "Private booking"
 * (Ed, 2026-12-19). Members only; anyone else gets an empty list. Fresh, not cached.
 */
export async function GET() {
  const m = await currentMember().catch(() => null);
  if (!m || m.status !== "active") return Response.json({ bookings: [] });
  return Response.json({ bookings: await myRoomBookings(m.email).catch(() => []) }, { headers: { "Cache-Control": "private, no-store" } });
}
