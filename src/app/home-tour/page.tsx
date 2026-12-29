import HomeView from "../components/HomeView";
import { buildPageMetadata } from "../../lib/seo";
import { SITE_NAME, SITE_DESCRIPTION } from "../../lib/site-config";

/**
 * PREVIEW ONLY (Ed, 2026-12-25, George asked): the home page with the original room-tour film
 * as its hero: the back walk, the foyer, the WoodRoom, upstairs to Studio A, the gallery hall,
 * and the Sound Lounge. Not indexed, not in the sitemap.
 */
export const metadata = buildPageMetadata({
  title: `Recording Studio in Pennsauken, NJ | ${SITE_NAME}`, // 54 characters (aim: 60 or less)
  exactTitle: true,
  description: SITE_DESCRIPTION,
  path: "/home-tour",
  focusKeyword: "recording studio Pennsauken NJ",
  noindex: true,
});

export default function HomeTour() {
  return <HomeView hero="tour" />;
}
