import { eventWhen } from "@realiizlabs/admin/events";
import { ORGANIZATION_ID, SITE_NAME, SITE_TIMEZONE, SITE_URL } from "../../lib/site-config";
import { ticketPriceOf, type EventItem } from "../../lib/events/schema";
import { ROOM_NAMES, type CalItem } from "../../lib/events/constants";

/** Same line as the Availability row (widgets/Availability.tsx): 10 or fewer seats left = limited. */
const FEW_LEFT = 10;
const MAX_DATES = 20;

type Slot = { start: string; end?: string; allDay?: string; room: string; cancelled?: boolean; closed?: boolean; rsvp?: CalItem["rsvp"] };

/**
 * schema.org Event JSON-LD for a production: ONE Event per upcoming date (Ed, 2026-12-27), so a
 * repeating show or one dated in HighLevel is listed date by date, not just once. Each date's
 * availability comes from its live seat count (sold out / limited / in stock), and a Stripe-ticketed
 * show offers its real ticket price, bought on this page. With no calendar dates (a one-off set only
 * in Studio, or HighLevel unreachable) it falls back to the production's own date.
 */
export function eventJsonLds(fm: EventItem, dates: CalItem[] = []): Record<string, unknown>[] {
  const slots: Slot[] = dates
    .filter((d) => d.slug === fm.slug)
    .slice(0, MAX_DATES)
    .map((d) => ({ start: d.startISO, end: d.endISO, room: d.room, cancelled: d.cancelled, closed: d.closed, rsvp: d.rsvp }));
  if (slots.length === 0) {
    const when = eventWhen(fm, { defaultZone: SITE_TIMEZONE });
    slots.push({
      start: when.start.toISOString(),
      ...(when.end ? { end: when.end.toISOString() } : {}),
      ...(when.allDay ? { allDay: fm.date } : {}),
      room: fm.venue ?? "wood-room",
      closed: fm.closed,
    });
  }
  return slots.map((s) => one(fm, s));
}

/** The first one, for callers that want a single Event. */
export const eventJsonLd = (fm: EventItem, dates: CalItem[] = []) => eventJsonLds(fm, dates)[0];

function availabilityOf(s: Slot): string {
  if (s.closed) return "https://schema.org/SoldOut";
  if (s.rsvp && s.rsvp.going !== undefined) {
    const left = s.rsvp.capacity - s.rsvp.going;
    if (left <= 0) return "https://schema.org/SoldOut";
    if (left <= FEW_LEFT) return "https://schema.org/LimitedAvailability";
  }
  return "https://schema.org/InStock";
}

function one(fm: EventItem, s: Slot): Record<string, unknown> {
  const page = `${SITE_URL}/studio-productions/${fm.slug}`;
  const paid = ticketPriceOf(fm);
  const freeText = /free/i.test(fm.price ?? "");
  const textNum = fm.price ? Number((fm.price.match(/\d+(\.\d+)?/) ?? [])[0]) : NaN;
  const price =
    paid !== undefined ? paid : fm.admission === "rsvp" || freeText ? 0 : Number.isFinite(textNum) ? textNum : undefined;
  // Stripe tickets are bought on our page; a "link" production sells on its own site.
  const offerUrl = paid !== undefined || fm.admission === "rsvp" ? page : (fm.url ?? page);
  const hasOffer = price !== undefined || Boolean(fm.url) || fm.admission === "ticket" || fm.admission === "rsvp";
  const cancelled = fm.cancelled || s.cancelled;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: fm.title,
    description: fm.summary,
    startDate: s.allDay ?? s.start,
    ...(s.end && !s.allDay ? { endDate: s.end } : {}),
    eventStatus: cancelled ? "https://schema.org/EventCancelled" : fm.rescheduledTo ? "https://schema.org/EventRescheduled" : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: `${ROOM_NAMES[s.room] ?? "SoundPlex"}, ${SITE_NAME}`,
      address: { "@type": "PostalAddress", streetAddress: "6713 Rudderow Ave", addressLocality: "Pennsauken", addressRegion: "NJ", postalCode: "08109", addressCountry: "US" },
    },
    organizer: fm.producer && fm.producer !== "SoundPlex" ? { "@type": "Organization", name: fm.producer } : { "@id": ORGANIZATION_ID },
    ...(fm.heroImage ? { image: `${SITE_URL}${fm.heroImage}` } : {}),
    url: page,
    ...(hasOffer
      ? {
          offers: {
            "@type": "Offer",
            url: offerUrl,
            ...(price !== undefined ? { price, priceCurrency: "USD" } : {}),
            availability: availabilityOf(s),
          },
        }
      : {}),
  };
}
