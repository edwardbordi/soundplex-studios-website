import { NextResponse } from "next/server";
import { getWallLive } from "../../../lib/members/members";

/**
 * The faces in the Membership mega menu (Ed, 2026-12-24: "real members"): the first six members
 * on the public Connection Wall who have a picture, in George's wall order. Only what the public
 * wall already shows (first name and picture), never contact details. Cached briefly.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { members } = await getWallLive();
    const faces = members
      .filter((m) => m.portrait)
      .slice(0, 6)
      .map((m) => ({ name: m.name.split(" ")[0], portrait: m.portrait as string }));
    return NextResponse.json({ faces }, { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" } });
  } catch {
    return NextResponse.json({ faces: [] });
  }
}
