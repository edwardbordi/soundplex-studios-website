import { z } from "zod";
import { eventSchema, type EventFrontmatter } from "@realiizlabs/admin/events";

/**
 * Events (content/events/*.mdx) — "Studio Productions": everything public and ticketed at
 * SoundPlex, whether George produces it or a member does. See COMPANY-FACTS.md §6–7 and
 * SITE-STRUCTURE-BRIEF.md §7.
 *
 * Built on the package's event model with three of its groups switched on (the same list
 * is passed in src/lib/admin/content-types.ts) and SoundPlex's own fields added underneath.
 * The kinds list is ours, drawn from the live site's 45-event history.
 */

// Kinds, labels, rooms and moods live in ./constants (no imports there, so client components
// can use them). Re-exported here so server code keeps one import path.
import { EVENT_KINDS, KIND_LABELS, MOODS, type EventKind, type Mood } from "./constants";
export { EVENT_KINDS, KIND_LABELS, ROOM_SLUGS, ROOM_NAMES, MOODS } from "./constants";
export type { EventKind, Mood, EventCard } from "./constants";

export const EVENT_GROUPS_ON = ["tickets", "venues", "appearances"] as const;

// The package types its schema as a bare ZodType; at runtime it is a ZodObject (its shape
// is what Studio walks). The cast lets us add fields; the parse below proves it at build.
const base = eventSchema({
  kinds: [...EVENT_KINDS],
  with: [...EVENT_GROUPS_ON],
}) as unknown as z.ZodObject<z.ZodRawShape>;

export const EXTRA_FIELDS = z.object({
  /**
   * public = a Studio Production, shown everywhere. private = a rental or a member session:
   * never rendered on the public site, but on the same calendar so George (and later,
   * members) can see what's booked where. One data model serves both.
   */
  visibility: z.enum(["public", "members", "private"]).default("public").meta({
    label: "Visibility",
    help: "Public: shown to everyone, with its own page. Members: on What's On with a lock — details for logged-in members only. Private (rentals, bookings): the room just shows as taken.",
  }),
  /** Who's putting it on: SoundPlex, or a member's name. Rendered as "presented by". */
  producer: z.string().trim().max(80).optional().meta({
    label: "Presented by",
    placeholder: "SoundPlex, or a member's name",
  }),
  /** Tickets are flexible per event: any URL (GHL payment link, Eventbrite…) + a label. */
  ticketLabel: z.string().trim().max(40).optional().meta({
    label: "Ticket button says",
    placeholder: "RSVP · Reserve a spot · Free — just come",
  }),
  price: z.string().trim().max(40).optional().meta({
    label: "Price",
    placeholder: "$25 · Free · $10 at the door",
  }),
  /** A welcoming line for someone coming alone (George's #7). */
  hostNote: z.string().trim().max(240).optional().meta({
    label: "A note for someone coming alone",
    placeholder: "Come early — the first few people in the room are the ones you'll end up talking to.",
  }),
  /** A short host intro video, if there is one. */
  hostVideoUrl: z.string().url().optional().meta({ label: "Host video (URL)" }),
  mood: z
    .array(z.enum(MOODS.map((m) => m.value) as [Mood, ...Mood[]]))
    .default([])
    .meta({ label: "Kind of night", help: "Which prompts should find this event." }),
  /**
   * Where the dates come from (Ed, 2026-12-22: one list, one place to add a public event).
   * studio: the date, times, room and repeat set here; the site books the room in HighLevel
   * itself (lib/highlevel/production-sync.ts), so George never enters it twice.
   * highlevel: George books it in HighLevel under this name (the older recurring productions,
   * whose patterns live there); every matching appointment shows with these details.
   */
  dates: z.enum(["studio", "highlevel"]).default("studio").meta({
    label: "Dates are set",
    help: "Here: the date, time, room and repeat below, and the room is booked in HighLevel for you. In HighLevel: book it there under this exact name; the date below is just when it started.",
  }),
  repeat: z.enum(["none", "weekly", "every-2-weeks", "monthly"]).default("none").meta({
    label: "Repeats",
    help: "Weekly and every two weeks repeat on the same weekday. Monthly repeats on the same week of the month, like every 2nd Tuesday.",
  }),
  repeatUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Write the date as YYYY-MM-DD.")
    .optional()
    .meta({ label: "Repeats until", input: "date", help: "Optional. Leave empty to keep it going." }),
  skipDates: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Write each date as YYYY-MM-DD."))
    .default([])
    .meta({ label: "Skip these dates", help: "Optional. Days a repeating production doesn't happen (YYYY-MM-DD)." }),
  /**
   * How people get in. rsvp: free sign-up on the site → the room's RSVP calendar in HighLevel.
   * ticket: paid with Stripe Checkout on the site; written to HighLevel only once paid.
   * elsewhere: a partner or promoter takes the sign-ups on their own page (`url`); the site only
   *   links there. The room is still booked in HighLevel.
   * none: no sign-up, just come.
   * Only `elsewhere` uses `url` and `ticketLabel`; read the link through outsideLinkOf.
   */
  admission: z.enum(["rsvp", "ticket", "elsewhere", "none"]).default("rsvp").meta({
    label: "How people get in",
    help: "RSVP or Ticket: people sign up or pay on the site. Another site: the button sends them to a partner's page. None: no sign-up, just come.",
  }),
  // 0 or empty is fine and means "no price": the field shows on RSVP events too (Studio can't hide
  // it yet), and a $0 left there must never block a save (George, 2026-12-23). The $1 minimum is
  // checked below, only when people pay. Read it through ticketPriceOf, never directly.
  ticketPrice: z.number().min(0).max(1000).optional().meta({
    label: "Ticket price ($)",
    help: "Only for Ticket: dollars, like 15 or 12.50. Leave it empty for RSVP or no sign-up.",
  }),
  ticketDescription: z.string().trim().max(200).optional().meta({
    label: "Ticket description",
    help: "Optional. Shown on the payment page under the ticket's name, before the date and place.",
    placeholder: "Includes one drink. Doors open at 6:30. 21 and over.",
  }),
  alsoMatches: z.array(z.string().trim().min(1)).default([]).meta({
    label: "Other HighLevel titles",
    help: "Only for dates set in HighLevel: other appointment titles that mean this production.",
  }),
  /** Internal: never shown on the site. */
  notes: z.string().trim().max(1000).optional().meta({ label: "Internal notes", help: "Never shown on the site." }),
  /** Where the record came from — the WordPress import carries its old URL for redirects. */
  legacyUrl: z.string().url().optional().meta({ label: "Old site URL", help: "Set by the import; leave alone." }),
});

export const eventFrontmatterSchema = base.extend(EXTRA_FIELDS.shape).superRefine((d, ctx) => {
  // A production booked from here needs real times and a room, or there is nothing to book.
  // Past productions are history (the imported ones have no end times), so only from today on.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  if (d.dates === "studio" && !d.cancelled && (String(d.date) >= today || d.repeat !== "none")) {
    if (!d.startTime) ctx.addIssue({ code: "custom", path: ["startTime"], message: "Add a start time so the room can be booked." });
    if (!d.endTime) ctx.addIssue({ code: "custom", path: ["endTime"], message: "Add an end time so the room can be booked." });
  }
  if (d.admission === "ticket" && !(typeof d.ticketPrice === "number" && d.ticketPrice >= 1)) {
    ctx.addIssue({ code: "custom", path: ["ticketPrice"], message: "Add a ticket price of $1 or more." });
  }
  if (d.admission === "elsewhere" && !d.url) {
    ctx.addIssue({ code: "custom", path: ["url"], message: "Add the page where people sign up or buy tickets." });
  }
  if (d.repeat !== "none" && d.dates === "highlevel") {
    ctx.addIssue({ code: "custom", path: ["repeat"], message: "This one repeats in HighLevel, so set its repeats there." });
  }
});

type BaseFrontmatter = EventFrontmatter<(typeof EVENT_GROUPS_ON)[number], EventKind>;
/** What a parsed event looks like: the package's fields for our groups and kinds, plus ours. */
export type EventItem = BaseFrontmatter & z.infer<typeof EXTRA_FIELDS>;

/** The price people pay, in dollars: only for a ticketed production with a real price, else undefined. */
export const ticketPriceOf = (fm: { admission?: string; ticketPrice?: number }): number | undefined =>
  fm.admission === "ticket" && typeof fm.ticketPrice === "number" && fm.ticketPrice >= 1 ? fm.ticketPrice : undefined;

/** The partner's sign-up page: only when people get in on another site, never left over on an RSVP. */
export const outsideLinkOf = (fm: { admission?: string; url?: string }): string | undefined =>
  fm.admission === "elsewhere" && fm.url ? fm.url : undefined;

export function kindLabel(e: Pick<EventItem, "kind" | "kindLabel">): string {
  if (e.kind === "other") return e.kindLabel || KIND_LABELS.other;
  return KIND_LABELS[e.kind as EventKind] ?? KIND_LABELS.other;
}
