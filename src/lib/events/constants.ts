/**
 * Event constants that are safe in client components: no imports, no zod, no fs.
 *
 * Client widgets (EventsCalendar, UpcomingEvents) import from HERE. schema.ts and public.ts
 * re-export these so server code keeps its existing imports. Do not add imports to this file —
 * anything that reaches @realiizlabs/admin or the content loaders drags node:fs into the
 * browser bundle and the build fails ("does not support external modules").
 */

/** SoundPlex event kinds. "other" + kindLabel is added by the package for the rest. */
export const EVENT_KINDS = [
  "show",
  "comedy",
  "talk",
  "workshop",
  "screening",
  "open-mic",
  "podcast-taping",
  "networking",
  "private",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

// What visitors read. George, 2026-11-23 (zoning): no "live music", "comedy", "open mic" or
// "event" on the site; everything here is a studio production. The ids stay (content uses them).
export const KIND_LABELS: Record<EventKind | "other", string> = {
  show: "Music production",
  comedy: "Studio production",
  talk: "Talk",
  workshop: "Workshop",
  screening: "Screening",
  "open-mic": "Open studio",
  "podcast-taping": "Podcast recording",
  networking: "Networking",
  private: "Private booking",
  other: "Production",
};

/** The rooms an event can be in — values match content/rooms/*.mdx slugs. Three rooms; podcast is a use. */
export const ROOM_SLUGS = ["wood-room", "studio-a", "sound-lounge", "whole-building"] as const;

/** Room slug → display name (content/rooms is the source of truth for pages; this is the quick map). */
export const ROOM_NAMES: Record<string, string> = {
  "wood-room": "WoodRoom",
  "studio-a": "Studio A",
  "sound-lounge": "SoundLounge",
  "whole-building": "The whole building",
};

/** The three rooms What's On shows (whole-building events appear in every room's lane). */
export const BOARD_ROOMS = ["wood-room", "studio-a", "sound-lounge"] as const;

/**
 * A dot color per kind, for the calendar views — muted so the page stays black-and-gold and
 * the dots only help the eye group things. Private bookings are grey.
 */
export const KIND_COLORS: Record<string, string> = {
  show: "#d4a030",
  comedy: "#e07a4f",
  talk: "#7fa7d9",
  workshop: "#6fb1a0",
  screening: "#b48ad6",
  "open-mic": "#e0c35a",
  "podcast-taping": "#d98aa8",
  networking: "#8fc77a",
  private: "#6b6b6b",
  other: "#a3a3a3",
};

/** Public opening hours (George, 2026-12-18: Monday–Saturday, 9 AM–8 PM; Sundays members only; see site-config HOURS_SPEC). 0 = Sunday. null = closed to the public. */
export const HOURS: Record<number, [number, number] | null> = { 0: null, 1: [9, 20], 2: [9, 20], 3: [9, 20], 4: [9, 20], 5: [9, 20], 6: [9, 20] };
/** Members' hours: the public week plus Sunday, 12 PM–9 PM (George, 2026-12-19). For member room booking. */
export const MEMBER_HOURS: Record<number, [number, number] | null> = { ...HOURS, 0: [12, 21] };

export type Visibility = "public" | "members" | "private";

/**
 * One thing on the calendar, as the What's On page receives it (built on the server by
 * public.ts — or by samples.ts while sample events are on). Private items arrive already
 * stripped to "Private event · this room · these times"; members-only items carry their
 * details for logged-in members but the page shows a lock to everyone else.
 */
export type CalItem = {
  id: string;
  /** Public events have a page: /studio-productions/<slug>. */
  slug?: string;
  title: string;
  kind: string;
  kindLabel: string;
  room: string;
  startISO: string;
  endISO: string;
  visibility: Visibility;
  summary?: string;
  price?: string;
  url?: string;
  ticketLabel?: string;
  hostNote?: string;
  producer?: string;
  heroImage?: string;
  heroImageAlt?: string;
  cancelled?: boolean;
  closed?: boolean;
  /** A made-up sample (samples.ts) — never has a page, never goes to search engines. */
  sample?: boolean;
  /**
   * RSVPs (HighLevel room calendars only, Ed 2026-12-19). Present when people can sign up:
   * the session's key (room@startMs, the same on the RSVP calendar), how people get in,
   * how many are going (from the room's RSVP calendar) and how many fit.
   */
  rsvp?: {
    key: string;
    admission: "rsvp" | "ticket";
    going?: number;
    capacity: number;
    /** Tickets: "stripe" = pay by card on the site (Stripe Checkout); "link" = the production's own ticket link. */
    pay?: "stripe" | "link";
    ticketUrl?: string;
    ticketPrice?: string;
  };
};

/** One session's RSVP key: its room and start time. The RSVP calendars use the same pair. */
export const rsvpKey = (room: string, startMs: number) => `${room}@${startMs}`;

/** How many fit when a production sets none (keep in step with content/rooms and lib/venue/data ROOMS). */
export const ROOM_CAPACITY: Record<string, number> = { "wood-room": 80, "studio-a": 80, "sound-lounge": 50 };

/** "Find your kind of night" — the mood prompts the calendar filters on (George's #7). */
// Labels only changed (George, 2026-11-23, zoning: no live music, comedy or shows); the values
// stay, because the productions' content files use them.
export const MOODS = [
  { value: "music", label: "Music and video productions" },
  { value: "laugh", label: "Something lighthearted" },
  { value: "learn", label: "Teach me something" },
  { value: "people", label: "Let me meet people" },
  { value: "film", label: "Screenings" },
  { value: "unwind", label: "Something relaxed" },
] as const;
export type Mood = (typeof MOODS)[number]["value"];

/** A flat, serializable shape for the client-side calendar. Built by public.ts on the server. */
export type EventCard = {
  slug: string;
  title: string;
  summary: string;
  kind: string;
  kindLabel: string;
  date: string; // YYYY-MM-DD
  startISO: string;
  endISO?: string;
  whenText: string;
  weekday: string;
  day: string;
  month: string;
  room: string;
  roomName: string;
  producer?: string;
  price?: string;
  ticketLabel?: string;
  url?: string;
  heroImage?: string;
  heroImageAlt?: string;
  mood: Mood[];
  cancelled: boolean;
  closed: boolean;
  rescheduledTo?: string;
  location?: string;
};
