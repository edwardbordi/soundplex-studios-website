import { z } from "zod";
import { EVENT_KINDS } from "../events/constants";

/**
 * Recurring productions (content/series/*.mdx) — the "what" for bookings that live in the
 * rooms' HighLevel calendars (Ed, 2026-12-18). HighLevel holds WHEN and WHERE: George adds,
 * moves and cancels appointments there, and the site follows within a minute. This file holds
 * what HighLevel can't: who sees it, the description, the kind, a photo.
 *
 * Matching: a HighLevel appointment belongs to the production whose `title` (or one of its
 * `alsoMatches`) equals the appointment's title, ignoring case, spaces and punctuation.
 * An appointment that matches nothing, or matches one that isn't `ready`, shows as
 * "Private booking": the room is taken, nothing else. Safe by default.
 */
export const seriesFrontmatterSchema = z
  .object({
    title: z.string().trim().min(1).max(100).meta({
      label: "Name",
      help: "Type it exactly like this as the appointment title in HighLevel. That's how the site links the two.",
    }),
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "lowercase, hyphens only").meta({ label: "Slug" }),
    alsoMatches: z.array(z.string().trim().min(1)).default([]).meta({
      label: "Other HighLevel titles",
      help: "Optional. Other appointment titles that mean this production.",
    }),
    ready: z.boolean().default(false).meta({
      label: "Show on the site",
      help: "Off: its bookings show only as \"Private booking\" until the details are approved.",
    }),
    visibility: z.enum(["public", "members", "private"]).default("public").meta({
      label: "Who sees it",
      help: "Public: everyone. Members: the members area, with a lock for everyone else. Private: the room just shows as taken.",
    }),
    kind: z.enum([...EVENT_KINDS, "other"]).default("workshop").meta({ label: "Kind" }),
    summary: z.string().trim().max(400).optional().meta({ label: "Description", help: "One or two sentences for the site." }),
    /**
     * How people get in (Ed, 2026-12-19). rsvp: the site's free RSVP (members one tap, visitors a
     * short form) → an appointment on the room's RSVP calendar in HighLevel. ticket: a "Buy ticket"
     * button to ticketUrl (a HighLevel order form or paid booking that lands on the same RSVP
     * calendar). none: no sign-up, just come.
     */
    admission: z.enum(["rsvp", "ticket", "none"]).default("rsvp").meta({
      label: "How people get in",
      help: "RSVP: free, they sign up on the site. Ticket: a Buy button to the payment page below. None: no sign-up.",
    }),
    ticketUrl: z.string().url().optional().meta({ label: "Ticket page (URL)", help: "Only for Ticket: the HighLevel order form or paid booking link." }),
    ticketPrice: z.string().trim().max(40).optional().meta({ label: "Ticket price", placeholder: "$15" }),
    capacity: z.number().int().min(1).max(500).optional().meta({
      label: "How many people",
      help: "RSVPs stop at this many. Empty: the room's own capacity.",
    }),
    producer: z.string().trim().max(80).optional().meta({ label: "Presented by", help: "Shown publicly. Leave empty to keep the host private." }),
    hostNote: z.string().trim().max(240).optional().meta({ label: "A note for someone coming alone" }),
    heroImage: z.string().optional().meta({ label: "Photo" }),
    heroImageAlt: z.string().trim().max(160).optional().meta({ label: "Photo description" }),
    /** Internal: who runs it. Never shown on the site. */
    host: z.string().trim().max(160).optional().meta({ label: "Host (internal only)", help: "Never shown on the site." }),
    notes: z.string().trim().max(1000).optional().meta({ label: "Internal notes", help: "Never shown on the site." }),
  })
  .strict();

export type SeriesItem = z.infer<typeof seriesFrontmatterSchema>;

/** "Voorhees Living Mag – Media Day" and "voorhees living mag - media day" are the same title. */
export function titleKey(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
