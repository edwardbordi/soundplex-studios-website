import HomeView from "./components/HomeView";
import { buildPageMetadata } from "../lib/seo";
import { SITE_NAME, SITE_DESCRIPTION } from "../lib/site-config";

export const metadata = buildPageMetadata({
  title: `Recording & Podcast Studio in Pennsauken, NJ | ${SITE_NAME}`,
  exactTitle: true,
  description: SITE_DESCRIPTION,
  path: "/",
  focusKeyword: "recording studio Pennsauken NJ",
});

/**
 * Home (Ed, 2026-12-25): the fly-through in through the front doors, through the empty room, and
 * ending on the room full of people ("Your people are already here."). The earlier version, which
 * stops on the empty room, is now the preview at /home-a.
 * ?night= picks the fly-through's night (only the ready ones are offered).
 */
export default async function Home({ searchParams }: { searchParams: Promise<{ night?: string }> }) {
  const { night } = await searchParams;
  return <HomeView hero="endfull" night={night} />;
}
