import { getAllEvents } from "../../../../lib/events/events";
import { syncProductions } from "../../../../lib/highlevel/production-sync";

/**
 * /api/productions/sync — books the rooms in HighLevel for productions whose dates are set in
 * Studio (lib/highlevel/production-sync.ts), from the productions this deploy carries. Vercel's
 * cron calls it once a day (vercel.json) as a safety net; Studio's Publish runs it at once.
 * Needs CRON_SECRET: Vercel sends it as "Authorization: Bearer <secret>".
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ ok: false }, { status: 401 });
  const report = await syncProductions(getAllEvents().map((e) => e.frontmatter));
  console.log("[productions/sync]", JSON.stringify(report));
  return Response.json({ ok: report.ran, ...report });
}
