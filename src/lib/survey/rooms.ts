import { getAllRooms } from "../rooms/rooms";
import type { RoomContext } from "./flow";

/** Room facts for the survey (server side), so it can talk about the room you picked. Used by /start and /contact-us. */
export function surveyRooms(): RoomContext[] {
  return getAllRooms().map(({ frontmatter: r }) => ({
    slug: r.slug,
    name: r.name,
    ref: /^studio\b/i.test(r.name) ? r.name : `the ${r.name}`,
    tagline: r.tagline,
    ...(r.capacity ? { capacity: r.capacity } : {}),
    uses: r.uses,
    image: r.heroImage,
    imageAlt: r.heroImageAlt,
  }));
}
