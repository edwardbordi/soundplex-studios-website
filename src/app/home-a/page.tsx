import HomeView from "../components/HomeView";
import { buildPageMetadata } from "../../lib/seo";
import { SITE_NAME, SITE_DESCRIPTION } from "../../lib/site-config";

/**
 * PREVIEW ONLY (Ed, 2026-12-25): the previous home page, kept to switch back to: the door, the
 * walk in, and it ends on the empty room ("This is where ideas are born."). The home page (/) now
 * goes on to the full room. Not indexed, not in the sitemap.
 */
export const metadata = buildPageMetadata({
  title: `Recording Studio in Pennsauken, NJ | ${SITE_NAME}`, // 54 characters (aim: 60 or less)
  exactTitle: true,
  description: SITE_DESCRIPTION,
  path: "/home-a",
  focusKeyword: "recording studio Pennsauken NJ",
  noindex: true,
});

export default async function HomeA({ searchParams }: { searchParams: Promise<{ night?: string }> }) {
  const { night } = await searchParams;
  return <HomeView hero="flythrough" night={night} />;
}
