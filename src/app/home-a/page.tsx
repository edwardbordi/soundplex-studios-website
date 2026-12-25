import HomeView from "../components/HomeView";
import { buildPageMetadata } from "../../lib/seo";
import { SITE_NAME, SITE_DESCRIPTION } from "../../lib/site-config";

/**
 * PREVIEW ONLY (Ed, 2026-12-25): the home page's fly-through (the door, the walk in, the empty
 * room), then it ends on the room full of people, with "Find your people. Put your story in
 * motion." Replaces the old "room fills on its own" version. Not indexed, not in the sitemap.
 */
export const metadata = buildPageMetadata({
  title: `${SITE_NAME} — Recording, Podcast & Video Production Studios in Pennsauken, NJ`,
  description: SITE_DESCRIPTION,
  path: "/home-a",
  focusKeyword: "recording studio Pennsauken NJ",
  noindex: true,
});

export default async function HomeA({ searchParams }: { searchParams: Promise<{ night?: string }> }) {
  const { night } = await searchParams;
  return <HomeView hero="endfull" night={night} />;
}
