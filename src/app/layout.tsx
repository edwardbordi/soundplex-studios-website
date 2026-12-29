import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import {
  SITE_URL,
  SITE_NAME,
  SITE_DESCRIPTION,
  LEGAL_ENTITY,
  OG_IMAGE_PATH,
  CONTACT_EMAIL,
  PHONE_TEL,
  SOCIAL_LINKS,
  ORGANIZATION_ID,
  SHOW_SAMPLE_EVENTS,
} from "../lib/site-config";
import JsonLd from "./components/JsonLd";
import AnalyticsBeacon from "./components/AnalyticsBeacon";
import ScrollToTop from "./components/ScrollToTop";
import { StudioBar } from "@realiizlabs/admin/bar";
import PreviewChrome from "./components/PreviewChrome";
import SiteLiveFeed from "./components/widgets/SiteLiveFeed";
import MemberBridge from "./components/MemberBridge";
import SiteMessageAlerts from "./components/SiteMessageAlerts";
import AskWidgetLazy from "./components/AskWidgetLazy";
import { getCalendarItems } from "../lib/events/public";
import { STUDIO_ROUTES } from "../lib/admin/content-types";
import "./globals.css";

/* ─── Type ───────────────────────────────────────────────────────────────────
 * The three faces soundplexstudios.com actually uses, self-hosted by next/font
 * so the site matches the live brand exactly (extracted from the live site's
 * computed styles + Elementor globals, 2026-09-02):
 *   Lora italic 400  → headlines / the payload line
 *   Roboto           → body
 *   (Roboto Slab was loaded too but never used; dropped 2026-10-30. It also broke the CI
 *    build: Google's font download for it started failing in next/font.)
 *   Poppins 500      → labels, buttons, nav (uppercase, letterspaced)
 * Exposed as CSS variables so globals.css and the fly-through engine both read
 * one source of truth.
 *
 * Self-hosted from the Fontsource npm packages (2026-10-31), not next/font/google: Google's
 * font download in next/font started failing the build ("next/font/google queries have exactly
 * one entry"), first for Roboto Slab, then Roboto, in CI and on Vercel. These files ship with
 * the site, so the build never fetches anything. Latin only, as before. */
// (Paths are written out in full: next/font only accepts plain literal strings here.)
const lora = localFont({
  src: [
    { path: "../../node_modules/@fontsource-variable/lora/files/lora-latin-wght-normal.woff2", weight: "400 700", style: "normal" },
    { path: "../../node_modules/@fontsource-variable/lora/files/lora-latin-wght-italic.woff2", weight: "400 700", style: "italic" },
  ],
  display: "swap",
  variable: "--font-lora",
  fallback: ["Georgia", "Times New Roman", "serif"],
});
const roboto = localFont({
  src: [{ path: "../../node_modules/@fontsource-variable/roboto/files/roboto-latin-wght-normal.woff2", weight: "100 900", style: "normal" }],
  display: "swap",
  variable: "--font-roboto",
  fallback: ["system-ui", "-apple-system", "sans-serif"],
});
const poppins = localFont({
  src: [
    { path: "../../node_modules/@fontsource/poppins/files/poppins-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../../node_modules/@fontsource/poppins/files/poppins-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  variable: "--font-poppins",
  fallback: ["system-ui", "sans-serif"],
});

const fontVars = `${lora.variable} ${roboto.variable} ${poppins.variable}`;

// Default social-share image (1200×630) — used for any page that doesn't set its own.
const OG_IMAGE = `${SITE_URL}${OG_IMAGE_PATH}`;

/* Sitewide Organization structured data, rendered once on every page.
 *
 * ⚠️ THIS IS THE ONLY ORGANIZATION BLOCK ON THE SITE. Do not add a second one
 * on an individual page — a crawler finding two Organization entities at one
 * URL, with different fields, has to pick one and may pick the thinner one.
 * The `@id` (lib/site-config.ts) is a stable name for the organization, so
 * anything that needs to REFER to it points at the id instead of restating
 * the fields and drifting.
 *
 * Edit for your business type — e.g. LocalBusiness for a physical location,
 * with address/geo/openingHours.
 */
const organizationJsonLd = {
  "@context": "https://schema.org",
  // A LocalBusiness with its full address and hours (audit, 2026-12-29: "Schema is missing
  // address"). Google and AI tools match this name, address and phone against the listings.
  "@type": "LocalBusiness",
  "@id": ORGANIZATION_ID,
  name: SITE_NAME,
  legalName: LEGAL_ENTITY,
  url: SITE_URL,
  image: OG_IMAGE,
  description: SITE_DESCRIPTION,
  ...(CONTACT_EMAIL ? { email: CONTACT_EMAIL } : {}),
  ...(PHONE_TEL ? { telephone: PHONE_TEL } : {}),
  address: { "@type": "PostalAddress", streetAddress: "6713 Rudderow Ave", addressLocality: "Pennsauken", addressRegion: "NJ", postalCode: "08109", addressCountry: "US" },
  // US Census geocoder, the same point the About page map uses.
  geo: { "@type": "GeoCoordinates", latitude: 39.952732, longitude: -75.039891 },
  openingHoursSpecification: [
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "09:00", closes: "20:00" },
  ],
  ...(SOCIAL_LINKS.length ? { sameAs: SOCIAL_LINKS.map((s) => s.url) } : {}),
};

/* The site itself, as Google sees it: name, address and who runs it (audit, 2026-12-29: the old
 * site's WebSite block went missing in the rebuild). Points at the LocalBusiness by its @id. */
const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  url: SITE_URL,
  publisher: { "@id": ORGANIZATION_ID },
};

/** The browser and home-screen app chrome: the site's black. */
export const viewport: Viewport = { themeColor: "#050505" };

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${SITE_NAME} — ${SITE_DESCRIPTION}`,
  description: SITE_DESCRIPTION,
  icons: {
    // The real SoundPlex monogram, extracted from the client's lockup.
    icon: [{ url: "/logos/favicon.png", type: "image/png" }],
    // iPhone home-screen icon: the monogram on black, full-bleed (iOS rounds the corners).
    apple: [{ url: "/app/apple-touch-icon.png", sizes: "180x180" }],
  },
  // iPhone: "Add to Home Screen" opens full screen, named SoundPlex (Ed, 2026-11-24). The rest is
  // in manifest.ts. "black" status bar, so nothing slides under the clock and the notch.
  appleWebApp: { capable: true, title: "SoundPlex", statusBarStyle: "black" },
  openGraph: {
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    type: "website",
    url: SITE_URL,
    siteName: SITE_NAME,
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: SITE_NAME }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE],
  },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const calendarItems = await getCalendarItems();
  return (
    // data-scroll-behavior="smooth": Next turns smooth scrolling OFF while it changes page, so a
    // new page starts at the top instead of gliding (and stopping) partway down. Smooth scrolling
    // still applies to in-page anchors (#photos, #podcast).
    <html lang="en" className={`h-full antialiased ${fontVars}`} data-scroll-behavior="smooth">
      {/* Dark only (DESIGN-BRIEF.md): the template's light/dark toggle kit is not used, so
          there is no theme-scope id or pre-paint bootstrap here. */}
      <body className="min-h-full flex flex-col">
        <JsonLd data={organizationJsonLd} />
        <JsonLd data={websiteJsonLd} />
        {/* First-party analytics beacon — no-ops entirely until
            GA4_MEASUREMENT_ID + GA4_API_SECRET are set (see .env.example
            and api/t/route.ts). Zero third-party JS either way. */}
        <AnalyticsBeacon />
        <ScrollToTop />
        {/* Skip link — without it a keyboard user tabs through the whole
            header on every page before reaching anything. Each page's <main>
            carries id="main". Visually hidden until focused; see .skip-link
            in globals.css. */}
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
        {/* Studio pill: shows only in a browser that has signed in to /admin (marker cookie); anonymous visitors see nothing. */}
        <StudioBar routes={STUDIO_ROUTES} />
        {/* TEMPORARY: the client-review kit. Renders nothing at all unless
            PREVIEW_CHROME is on in site-config, and each widget's code is only
            fetched once a reviewer switches that widget on. Delete at launch. */}
        <PreviewChrome />
        {/* "Live at SoundPlex" — bottom LEFT, every page (simulated while the sample calendar is on). */}
        <SiteLiveFeed items={calendarItems} showSamples={SHOW_SAMPLE_EVENTS} />
        {/* "Ask us anything" — bottom right; hidden until ANTHROPIC_API_KEY is set in Vercel. */}
        <AskWidgetLazy />
        {/* Real member sign-in → the site's member session (does nothing until the members DB is connected). */}
        <MemberBridge />
        {/* New-message pop-up + chime for signed-in members anywhere on the website. */}
        <SiteMessageAlerts />
      </body>
    </html>
  );
}
