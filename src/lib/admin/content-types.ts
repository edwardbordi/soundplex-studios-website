/**
 * The content-type registry for this site — the only per-site work /admin needs.
 *
 * Everything the form can learn from the Zod schema, it does (types, required,
 * constraints, messages, labels/placeholders via `.meta()`). This file holds only what
 * a schema cannot say about itself: where files live, how they are named, which field
 * is the body.
 *
 * SoundPlex has three types: Blog posts, Studio Productions (every production, one-off or running;
 * Recurring productions merged in, Ed 2026-12-22), Rooms. The Connection Wall is managed in Members (real members George approves; the
 * sample-profile Connection Wall type was removed, Ed 2026-12-22).
 */

import { defineContentType } from "@realiizlabs/admin/forms";
import { eventRegistryDefaults, slugFilename } from "@realiizlabs/admin/events";
import { postFrontmatterSchema } from "../blog/schema";
import { eventFrontmatterSchema, EVENT_GROUPS_ON, ROOM_NAMES, ROOM_SLUGS } from "../events/schema";
import { productionStatus } from "../events/status";
import { roomFrontmatterSchema } from "../rooms/schema";
import { announcementFrontmatterSchema } from "../announcements/schema";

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
  // A short form by default (Ed, 2026-12-23: George was overwhelmed). The top holds only what
  // every production needs: what it is, when and where, how people get in, and a picture.
  // Everything else sits in sections that start closed and open on a click (Studio 0.32).
  order: ["title", "slug", "summary", "kind", "kindLabel", "visibility", "dates", "date", "startTime", "endTime", "venue", "repeat", "repeatUntil", "skipDates"],
  groups: [
    // Each choice shows only its own fields (Ed, 2026-12-28: an outside link left on an RSVP event
    // gave the 5 Degree Connection two sign-up paths). Hidden fields aren't saved, so switching
    // the choice clears what no longer applies.
    { label: "How people get in", fields: ["admission", "ticketPrice", "ticketDescription", "url", "ticketLabel", "price", "capacity", "closed"] },
    { label: "Picture", fields: ["heroImage", "heroImageAlt"] },
    {
      label: "More details",
      collapsed: true,
      hint: "Presented by, directions, the coming-alone note, moods",
      fields: ["producer", "location", "hostNote", "hostVideoUrl", "mood", "ogImage", "alsoMatches"],
    },
    { label: "Canceled or moved", collapsed: true, hint: "Mark it canceled, or point to its new date", fields: ["cancelled", "cancelledNote", "rescheduledTo", "previousDate"] },
    { label: "Internal (never on the site)", collapsed: true, hint: "Your own notes", fields: ["notes", "legacyUrl"] },
  ],
  // Fields nothing on the site reads any more. Kept in the files exactly as they are, never shown.
  hidden: ["rsvpUrl", "private", "timezone", "host", "recordingUrl", "slidesUrl"],
  options: { venue: () => [...ROOM_SLUGS] },
  // Only the fields that apply (Studio 0.32, Ed 2026-12-23): no price on an RSVP event, no repeat
  // dates on a one-off, no HighLevel titles on a production dated here, and the outside ticket page
  // only when the site isn't selling the ticket itself.
  showWhen: {
    kindLabel: { field: "kind", is: ["other"] },
    ticketPrice: { field: "admission", is: ["ticket"] },
    ticketDescription: { field: "admission", is: ["ticket"] },
    repeatUntil: { field: "repeat", is: ["weekly", "every-2-weeks", "monthly"] },
    skipDates: { field: "repeat", is: ["weekly", "every-2-weeks", "monthly"] },
    alsoMatches: { field: "dates", is: ["highlevel"] },
    url: { field: "admission", is: ["elsewhere"] },
    ticketLabel: { field: "admission", is: ["elsewhere"] },
    price: { field: "admission", is: ["elsewhere", "none"] },
    capacity: { field: "admission", is: ["rsvp", "ticket"] },
    closed: { field: "admission", is: ["rsvp", "ticket"] },
  },
  // Choices in plain words instead of their stored values ("rsvp", "highlevel").
  optionLabels: {
    admission: { rsvp: "RSVP on our site (free)", ticket: "Tickets on our site (paid)", elsewhere: "Tickets or sign-up on another site", none: "Just come (no sign-up)" },
    dates: { studio: "Here in Studio", highlevel: "In HighLevel" },
    visibility: { public: "Public", members: "Members only", private: "Private (rental or booking)" },
    repeat: { none: "Doesn't repeat", weekly: "Weekly", "every-2-weeks": "Every 2 weeks", monthly: "Monthly" },
    venue: ROOM_NAMES,
  },
  // The choice that needs more than a sentence links to its own Help article.
  helpLinks: { dates: { label: "How dates work", href: "/admin/help#soundplex-dates" } },
  // One plain sentence on every label: what it is and where it shows up.
  labels: {
    title: "Name of the production",
    slug: "Web address",
    summary: "Short description",
    kind: "What kind of event",
    kindLabel: "Your own kind",
    date: "Date",
    startTime: "Starts",
    endTime: "Ends",
    venue: "Room",
    location: "Extra directions",
    heroImage: "Picture",
    heroImageAlt: "Describe the picture",
    ogImage: "Picture for social shares",
    url: "Page where people sign up",
    ticketLabel: "Button text",
    price: "Price to show",
    cancelled: "Canceled",
    cancelledNote: "Note about the cancellation",
    rescheduledTo: "Moved to",
    previousDate: "Original date",
    legacyUrl: "Old website address",
  },
  help: {
    title: "The name people see on the site, on What's On and on the calendar.",
    slug: "The end of this production's link, like soundplexstudios.com/studio-productions/kind-kamera. It fills in from the name; change it only if you need to.",
    summary: "One or two sentences that sell it. Shown in lists and when the link is shared.",
    kind: "Pick the closest kind. It decides how the production is grouped and filtered on the site.",
    kindLabel: "Your own word for the kind, like Fireside chat. Only used when the kind is Other.",
    visibility: "Public: everyone sees it and it gets its own page. Members: shows on What's On with a lock, details for signed-in members. Private: a rental or booking, the room just shows as taken.",
    dates: "Here in Studio: set the date, time, room and repeats below, and the room is booked in HighLevel for you. Use it for anything new. In HighLevel: for older series booked there under this exact name.",
    date: "The day it happens. For a repeating production, the first day.",
    startTime: "When it starts. Needed to book the room.",
    endTime: "When it ends. Needed to book the room.",
    venue: "Which room it's in. That room is booked in HighLevel for this time.",
    repeat: "Weekly and every two weeks repeat on the same weekday. Monthly repeats on the same week of the month, like every 2nd Tuesday.",
    repeatUntil: "The last day it can repeat. Leave empty to keep it going.",
    skipDates: "Days it doesn't happen, like a holiday.",
    admission: "RSVP and Tickets on our site: people sign up or pay here, and they land in HighLevel. Another site: a partner or promoter takes the sign-ups on their own page, and the button sends people there. Just come: no sign-up. The room is booked in HighLevel either way.",
    ticketPrice: "What one ticket costs, in dollars, like 15 or 12.50.",
    ticketDescription: "Optional. Shown on the payment screen under the ticket name, like what's included or the age limit.",
    capacity: "How many people can come. Sign-ups stop when it's full. Leave empty for no limit.",
    closed: "Stops new sign-ups but keeps the production on the site.",
    heroImage: "The main picture on its page and on What's On. Optional, but productions with a picture get more sign-ups.",
    heroImageAlt: "One sentence saying what's in the picture, for people using screen readers and for Google.",
    producer: "Who's putting it on: SoundPlex, or a member's name. Shown as \"Presented by\".",
    location: "Extra directions, like which door to use. The room and address show on their own.",
    hostNote: "A friendly line for someone coming alone. Shown on the production's page.",
    hostVideoUrl: "A link to a short video from the host, if there is one.",
    mood: "What kind of night it is. Helps people find it when they browse by mood.",
    ogImage: "The picture shown when someone shares the link. Leave empty to use the main picture.",
    alsoMatches: "Other names this production is booked under in HighLevel, so those bookings show as this production too.",
    url: "The partner's or promoter's page where people RSVP or buy tickets, like their Eventbrite or website. The button on this production's page goes there.",
    ticketLabel: "Optional. The words on the button, like RSVP on 5 Degrees or Get tickets. Leave empty for Reserve a spot.",
    price: "Optional. The price to show, like Free, $25 or $10 at the door.",
    cancelled: "Keeps it on the site, marked canceled, so people who planned to come see it.",
    cancelledNote: "A short line shown with the cancellation, like Postponed to spring.",
    rescheduledTo: "If it moved, the web address of the new production, so people can find it.",
    previousDate: "If it moved, the date it was first planned for.",
    notes: "Only for you. Never shown on the site.",
    legacyUrl: "Where this production lived on the old website. Filled in by the import; leave it alone.",
  },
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



// Announcements (Ed, 2026-12-28): a short notice from George on the members home screen between
// two dates. No public page of its own, so it has no PUBLIC_URLS line.
export const announcements = defineContentType({
  id: "announcements",
  label: "Announcements",
  singular: "Announcement",
  icon: "mic",
  schema: announcementFrontmatterSchema,
  folder: "content/announcements",
  filename: (fm) => `${String(fm.slug)}.mdx`,
  body: null,
  // Everything is in the fields, so no Description box (Studio 0.33).
  showBody: false,
  newSubtitle: "Members see it as a banner on their home screen between the two dates. They can close it.",
  order: ["title", "message", "showFrom", "showUntil", "link", "linkLabel", "slug"],
  status: (fm) => {
    const d = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
    const from = String(fm.showFrom ?? ""), until = String(fm.showUntil ?? "");
    if (until && until < d) return { label: "Ended", tone: "neutral", past: true };
    if (from > d) return { label: `Starts ${from}`, tone: "neutral", past: false };
    return { label: "Showing now", tone: "up", past: false };
  },
});

export const contentTypes = { posts, events, rooms, announcements } as const;
export type ContentTypeId = keyof typeof contentTypes;

/** Where a published item lives on the public site, per type — a type with no page of its own is simply absent. */
export const PUBLIC_URLS: Record<string, (slug: string) => string | null> = {
  posts: (slug) => `/blog/${slug}`,
  events: (slug) => `/studio-productions/${slug}`,
  rooms: (slug) => `/rooms/${slug}`,
};

/** The reverse map for the Studio pill on the public site: URL prefix → type. Derived, so a new type needs one edit. */
export const STUDIO_ROUTES: Record<string, string> = Object.fromEntries(
  Object.entries(PUBLIC_URLS).flatMap(([typeId, fn]) => {
    const u = fn("x");
    return u ? [[u.slice(0, -1), typeId]] : [];
  }),
);
