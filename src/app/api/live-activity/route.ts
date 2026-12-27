import { getCalendarItems } from "../../../lib/events/public";
import { getRecentActivity } from "../../../lib/highlevel/activity";

/**
 * GET /api/live-activity: the last week's real RSVPs and ticket purchases for public productions,
 * first name + last initial only (lib/highlevel/activity.ts). For the "Live at SoundPlex" feed,
 * which asks once a minute. Empty when HighLevel isn't set up or didn't answer.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const now = new Date();
  const items = await getCalendarItems(now).catch(() => []);
  const activity = await getRecentActivity(items, now).catch(() => []);
  return Response.json({ activity }, { headers: { "Cache-Control": "public, max-age=30" } });
}
