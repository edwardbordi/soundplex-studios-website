import { getRoomBookings } from "../../../../lib/highlevel/room-calendar";

/**
 * GET /api/rooms/busy?days=90 — when each room is taken, from the rooms' HighLevel calendars
 * (productions, member bookings, blocked time), so the survey's room path only offers days and
 * start times that are actually free (Ed, 2026-12-19: "I blocked 2pm in the SoundLounge and the
 * survey still offered it"). Times only: no titles, no names. Same 60-second cache as the calendar.
 * With no room calendars configured it returns {} and the survey offers every time, as before.
 */
export async function GET(request: Request) {
  const days = Math.min(120, Math.max(1, Number(new URL(request.url).searchParams.get("days")) || 90));
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const to = new Date(from.getTime() + days * 86_400_000);
  const busy: Record<string, [number, number][]> = {};
  for (const b of await getRoomBookings(from, to)) (busy[b.room] ??= []).push([b.start.getTime(), b.end.getTime()]);
  return Response.json({ busy }, { headers: { "Cache-Control": "private, max-age=30" } });
}
