/**
 * The content-type registry for this site — the only per-site work /admin needs.
 *
 * Everything the form can learn from the Zod schema, it does (types, required,
 * constraints, messages, labels/placeholders via `.meta()`). This file holds only what
 * a schema cannot say about itself: where files live, how they are named, which field
 * is the body.
 *
 * SoundPlex has four types: Blog posts, Studio Productions (every production, one-off or running;
 * Recurring productions merged in, Ed 2026-12-22), Rooms, Members (the Connection Wall).
 */

import { defineContentType } from "@realiizlabs/admin/forms";
import { eventRegistryDefaults, slugFilename } from "@realiizlabs/admin/events";
import { postFrontmatterSchema } from "../blog/schema";
import { eventFrontmatterSchema, EVENT_GROUPS_ON, ROOM_SLUGS } from "../events/schema";
import { productionStatus } from "../events/status";
import { roomFrontmatterSchema } from "../rooms/schema";
import { memberFrontmatterSchema } from "../members/schema";

export const posts = defineContentType({
  id: "posts",
  label: "Blog posts",
  singular: "Blog post",
  schema: postFrontmatterSchema,
  folder: "content/blog",
  filename: (fm) => `${String(fm.slug)}.mdx`,
  body: null,
  images: ["heroImage", "ogImage"],
  order: ["title", "slug", "excerpt", "publishedAt", "updatedAt", "author", "tags", "heroImage", "heroImageAlt", "featured"],
  groups: [{ label: "Search & social", fields: ["seoTitle", "description", "focusKeyword", "ogImage", "canonical"] }],
});

const eventDefaults = eventRegistryDefaults({ with: [...EVENT_GROUPS_ON] });

export const events = defineContentType({
  id: "events",
  label: "Studio Productions",
  singular: "Production",
  schema: eventFrontmatterSchema,
  folder: "content/events",
  filename: slugFilename,
  body: null,
  ...eventDefaults,
  // The when: how the dates are set, then the date, times, room and repeat (Ed, 2026-12-22).
  order: [
    ...eventDefaults.order.filter((f) => !["date", "startTime", "endTime", "timezone", "venue", "url"].includes(f)),
    "visibility",
    "producer",
    "dates",
    "date",
    "startTime",
    "endTime",
    "venue",
    "repeat",
    "repeatUntil",
    "skipDates",
    "mood",
  ],
  groups: [
    { label: "How people get in", fields: ["admission", "ticketPrice", "capacity", "closed"] },
    { label: "For the room", fields: ["hostNote", "hostVideoUrl", "host", "recordingUrl", "slidesUrl"] },
    ...eventDefaults.groups.filter((g) => !["Tickets & RSVP", "Appearance details"].includes(g.label)),
    { label: "Booked in HighLevel", fields: ["alsoMatches"] },
    { label: "Older ticket links", fields: ["url", "ticketLabel", "price", "rsvpUrl", "private", "timezone"] },
    { label: "Internal (never on the site)", fields: ["notes", "legacyUrl"] },
  ],
  options: { venue: () => [...ROOM_SLUGS] },
  // The list's Status pill says when it's on and how people get in (Ed, 2026-12-22).
  status: (fm) => productionStatus(fm),
});

export const rooms = defineContentType({
  id: "rooms",
  label: "Rooms",
  singular: "Room",
  icon: "venues",
  schema: roomFrontmatterSchema,
  folder: "content/rooms",
  filename: (fm) => `${String(fm.slug)}.mdx`,
  body: null,
  images: ["heroImage"],
  order: ["name", "slug", "tagline", "description", "size", "capacity", "ceilings", "rates", "included", "bestFor", "order"],
  groups: [
    { label: "Pictures", fields: ["heroImage", "heroImageAlt", "gallery"] },
    { label: "Search", fields: ["focusKeyword", "legacyUrl"] },
  ],
});

export const members = defineContentType({
  id: "members",
  label: "Connection Wall",
  singular: "Member",
  icon: "users",
  schema: memberFrontmatterSchema,
  folder: "content/members",
  filename: (fm) => `${String(fm.slug)}.mdx`,
  body: null,
  images: ["portrait"],
  order: ["name", "slug", "role", "story", "offer", "looking", "portrait", "permission", "order"],
  groups: [
    { label: "Connections", fields: ["connections"] },
    { label: "Housekeeping", fields: ["placeholder"] },
  ],
});


export const contentTypes = { posts, events, rooms, members } as const;
export type ContentTypeId = keyof typeof contentTypes;

/** Where a published item lives on the public site, per type — a type with no page of its own is simply absent. */
export const PUBLIC_URLS: Record<string, (slug: string) => string | null> = {
  posts: (slug) => `/blog/${slug}`,
  events: (slug) => `/studio-productions/${slug}`,
  rooms: (slug) => `/rooms/${slug}`,
  members: () => null,
};

/** The reverse map for the Studio pill on the public site: URL prefix → type. Derived, so a new type needs one edit. */
export const STUDIO_ROUTES: Record<string, string> = Object.fromEntries(
  Object.entries(PUBLIC_URLS).flatMap(([typeId, fn]) => {
    const u = fn("x");
    return u ? [[u.slice(0, -1), typeId]] : [];
  }),
);
