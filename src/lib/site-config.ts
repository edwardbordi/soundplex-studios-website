/**
 * ────────────────────────────────────────────────────────────────────────────
 *  SITE CONFIG — the ONE place to brand a new site.
 *  Change these values when you spin up a site from this template. Everything
 *  else (metadata, JSON-LD, sitemap, feed, nav, footer) reads from here.
 * ────────────────────────────────────────────────────────────────────────────
 */

/** Site / brand name — used in titles, JSON-LD, the feed, and the footer. */
export const SITE_NAME = "SoundPlex Studios";

/** Production origin — single source of truth for absolute URLs (sitemap, robots, metadataBase). */
export const SITE_URL = "https://soundplexstudios.com";

/* ---------------------------------------------------------------------------
 * Review chrome — TEMPORARY, for the client-review phase only
 * -------------------------------------------------------------------------
 * While a site is being reviewed, a small eye nub floats on the edge of every
 * page. Behind it: a walkthrough video, a home-page version switch, a feedback
 * widget that emails notes and records approval, a page-speed badge, and an
 * outline mode showing every spot still waiting on the client.
 *
 * Everything is off until the reviewer switches it on, and each widget's code
 * is only downloaded at that point — a cold visit, and Lighthouse, get the nub
 * and nothing else.
 *
 * AT LAUNCH: set PREVIEW_CHROME to false, then delete PreviewChrome, ReviewMenu,
 * ReviewIcons, NotesWidget, Walkthrough, VariantToggle, SpeedBadge, useEdgeDock,
 * previewPrefs, /api/feedback, any variant routes, and this block.
 * ------------------------------------------------------------------------- */

/** The master switch. False ships the site with no review chrome at all. */
export const PREVIEW_CHROME = false; // off since 2026-11-19: the Black Friday emails send people to this site (Ed)

/**
 * SAMPLE EVENTS on What's On (/studio-productions) — made-up nights generated from today's date
 * (src/lib/events/samples.ts) so the board, the calendar and the room timeline have something
 * on while George's real calendar is still to come. Samples never get pages, never go in the
 * sitemap or to Google, and a small note on the page says they're samples.
 * They switch OFF by themselves once the rooms' HighLevel calendars are connected
 * (ROOM_CALENDAR_IDS set, Ed 2026-12-18): from then on the calendar is George's real bookings.
 * Server-only value: pass it to widgets as a prop, never read it in a client component.
 */
export const SHOW_SAMPLE_EVENTS = !process.env.ROOM_CALENDAR_IDS;

/**
 * The walkthrough video: whoever built the site explaining what this preview is
 * and what feedback is wanted. Put an mp4 at public/preview/walkthrough.mp4 and
 * point here, or use a YouTube embed URL. A Loom URL works but loses the speed
 * and fullscreen controls. Empty — the default — makes the widget say it's coming.
 */
// Ed's walkthrough for George (2026-10-29), from the GHL media library.
export const PREVIEW_WALKTHROUGH_URL: string = "https://assets.cdn.filesafe.space/oHWt6u5CClNaK3hK8rh0/media/6ae377da736386d0dc549498.mp4";

/** Where feedback goes when no FEEDBACK_WEBHOOK_URL is set. Your address, not the client's. */
export const PREVIEW_FEEDBACK_EMAIL = "ebordi@icloud.com";

/**
 * The preview deployment: what the speed badge tests and what the walkthrough's QR code opens on a
 * phone. NOT SITE_URL while in review — soundplexstudios.com is still the old site (Ed, 2026-10-29).
 */
export const PREVIEW_TEST_URL = "https://soundplex-studios-website.vercel.app";

/**
 * Home-page versions to offer the reviewer, when a build is showing more than
 * one. Empty hides the switch entirely. Each `href` needs a real route.
 */
export const PREVIEW_VARIANTS: { href: string; label: string }[] = [
  // Ed, 2026-10-29: three home heroes for George to choose between. C (the fly-through) is the default home.
  { href: "/", label: "Home · Ends on a full room" },
  { href: "/home-a", label: "A · Ends on the empty room" },
  { href: "/home-b", label: "B · Fills as you scroll" },
];

/** Last PageSpeed Insights snapshot, filled in by hand after a run. */
export const PREVIEW_SCORES = {
  measured: "",
  desktop: { performance: 0, accessibility: 0, bestPractices: 0, seo: 0 },
  mobile: { performance: 0, accessibility: 0, bestPractices: 0, seo: 0 },
};

/**
 * The time zone event dates and times are read in when an event doesn't name
 * its own. CHANGE THIS to the site's home zone — an IANA name such as
 * "America/Chicago", "America/Los_Angeles" or "Europe/London".
 */
export const SITE_TIMEZONE = "America/New_York";

/**
 * Opening hours, in SITE_TIMEZONE. George, 2026-12-18/19 (his answers in the bookings sheet):
 * Monday – Saturday, 9 AM – 8 PM, and Sundays open to members only, 12 PM – 9 PM (members'
 * hours live in events/constants MEMBER_HOURS). HOURS_SPEC is the PUBLIC week: it drives "Open now · until 8 PM" (lib/hours.ts)
 * and the JSON-LD, so Sunday isn't in it. HOURS_ROWS is the same week written for people. Change
 * them together, with HOURS_TEXT / HOURS_SUNDAY and the survey's start times (lib/survey/flow.ts).
 */
export const HOURS_SPEC = [
  { days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "09:00", closes: "20:00" },
];
export const HOURS_ROWS = [
  { days: "Mon–Sat", time: "9 AM – 8 PM" },
  { days: "Sun", time: "Members, 12 – 9 PM" },
];
/** The hours in a sentence, for About, Contact and the Ask bot. */
export const HOURS_TEXT = "Monday to Saturday, 9 AM to 8 PM";
/** Sundays, in a sentence (George, 2026-12-19: members only, 12 PM to 9 PM). */
export const HOURS_SUNDAY = "Sundays are open to members only, 12 PM to 9 PM.";

/** One-line description used as the default meta description + OG description. */
export const SITE_DESCRIPTION =
  "A creative and media production studio in Pennsauken, NJ — recording, podcast, video and photography studios in South Jersey.";

/** Legal entity behind the trade name (compliance / footer). */
// Per the live Terms of Service ("SOUNDPLEX STUDIOS operates soundplexstudios.com"); exact
// entity to be confirmed with George — design-process/COMPANY-FACTS.md §1.
export const LEGAL_ENTITY = "SoundPlex Studios";

/** Default social share image (1200×630) at /public/og/…  — replace with your own. */
export const OG_IMAGE_PATH = "/og/default.png";

/** Contact essentials shown in the footer. Leave blank to hide. */
export const CONTACT_EMAIL = "george@thesoundplex.com";
export const PHONE_DISPLAY = "(609) 697-2077";
export const PHONE_TEL = "+16096972077";
export const LOCATION = "6713 Rudderow Ave, Pennsauken, NJ 08109";

/** Off-site profiles — used for JSON-LD sameAs + footer links. Add/remove as needed. */
export const SOCIAL_LINKS: { label: string; url: string }[] = [
  { label: "Facebook", url: "https://facebook.com/thesoundplex" },
  { label: "Instagram", url: "https://instagram.com/thesoundplex" },
];

/**
 * The main navigation — ONE list that every nav surface reads (header, mobile
 * menu, and any future footer nav). Add a page here and it appears everywhere;
 * there is no second list to keep in sync.
 */
export const NAV_LINKS: { href: string; label: string }[] = [
  // The site's IA (design-process/SITE-STRUCTURE-BRIEF.md §6) — the live site's four, same URLs.
  { href: "/about", label: "About" },
  { href: "/studio-productions", label: "Studio Productions" },
  { href: "/rooms", label: "Rooms" },
  { href: "/membership", label: "Membership" },
];

/**
 * Stable JSON-LD identity for the Organization (rendered once in layout.tsx).
 * Anything that ever needs to REFER to the organization (a post's publisher, an
 * event's organizer) points at this @id instead of restating the fields and
 * drifting into a second, conflicting Organization entity.
 */
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;

/** The header's one button — the phone number, as a hollow gold button right of the links. */
export const NAV_CTA = { href: `tel:${PHONE_TEL}`, label: `Call ${PHONE_DISPLAY}` };
