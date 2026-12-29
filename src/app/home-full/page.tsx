import HomeView from "../components/HomeView";
import { buildPageMetadata } from "../../lib/seo";
import { SITE_NAME, SITE_DESCRIPTION } from "../../lib/site-config";

/**
 * PREVIEW ONLY (Ed, 2026-12-25, for George): the original home fly-through, all six scenes: the
 * door, the walk in, the empty room, someone worth meeting, the full house, and the ones who
 * stayed. The home page (/) plays only the first three. Not indexed, not in the sitemap.
 */
export const metadata = buildPageMetadata({
  title: `Recording Studio in Pennsauken, NJ | ${SITE_NAME}`, // 54 characters (aim: 60 or less)
  exactTitle: true,
  description: SITE_DESCRIPTION,
  path: "/home-full",
  focusKeyword: "recording studio Pennsauken NJ",
  noindex: true,
});

export default async function HomeFull({ searchParams }: { searchParams: Promise<{ night?: string }> }) {
  const { night } = await searchParams;
  return <HomeView hero="full" night={night} />;
}
