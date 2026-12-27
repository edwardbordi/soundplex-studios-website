import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import remarkGfm from "remark-gfm";
import { eventWhen, formatWhen } from "@realiizlabs/admin/events";
import Nav from "../../components/Nav";
import Footer from "../../components/Footer";
import Reveal from "../../components/Reveal";
import BackArrow from "../../components/BackArrow";
import ForwardArrow from "../../components/ForwardArrow";
import OutboundArrow from "../../components/OutboundArrow";
import JsonLd from "../../components/JsonLd";
import mdxComponents from "../../blog/mdx-components";
import { buildPageMetadata, breadcrumbJsonLd } from "../../../lib/seo";
import { SITE_NAME, SITE_TIMEZONE, SITE_URL } from "../../../lib/site-config";
import { getAllEvents, getEventBySlug } from "../../../lib/events/events";
import { kindLabel, ticketPriceOf } from "../../../lib/events/schema";
import { ROOM_NAMES, getProductionDates, isRunning } from "../../../lib/events/public";
import { dollars } from "../../../lib/events/productions";
import { describeRepeat } from "../../../lib/events/schedule";
import ProductionDates from "../../components/widgets/ProductionDates";
import Availability from "../../components/widgets/Availability";
import TicketReturn from "../../components/widgets/TicketReturn";
import ShareLink from "../../components/widgets/ShareLink";
import { eventJsonLds } from "../event-jsonld";

/**
 * /studio-productions/[slug] — one production. Public ones only. A one-off shows its date; a
 * running one (repeats, or dated in HighLevel) shows its pattern and its upcoming dates. Either
 * way each upcoming date has the RSVP / ticket panel (Ed, 2026-12-22).
 */

/** Six hours after it started, the tickets button and "add to calendar" come off. */
function isOver(start: Date): boolean {
  return start.getTime() < Date.now() - 6 * 3600 * 1000;
}

export function generateStaticParams() {
  return getAllEvents().filter((e) => e.frontmatter.visibility === "public").map((e) => ({ slug: e.frontmatter.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const item = getEventBySlug(slug);
  if (!item || item.frontmatter.visibility !== "public") return {};
  const fm = item.frontmatter;
  return buildPageMetadata({
    title: `${fm.title} — ${SITE_NAME}`,
    description: fm.summary,
    path: `/studio-productions/${fm.slug}`,
    focusKeyword: fm.title,
    ogImage: fm.ogImage ?? fm.heroImage ?? undefined,
  });
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = getEventBySlug(slug);
  if (!item || item.frontmatter.visibility !== "public") notFound();
  const fm = item.frontmatter;
  const when = eventWhen(fm, { defaultZone: SITE_TIMEZONE });
  const running = isRunning(fm);
  const dates = await getProductionDates(fm.slug);
  const past = running ? false : isOver(when.start);
  const next = dates[0] ? new Date(dates[0].startISO) : null;
  const t = (d: Date) => d.toLocaleTimeString("en-US", { timeZone: SITE_TIMEZONE, hour: "numeric", minute: "2-digit" });
  const repeatText = describeRepeat(fm);
  const whenText = !running
    ? formatWhen(when)
    : repeatText && next && dates[0]
      ? `${repeatText}, ${t(next)} to ${t(new Date(dates[0].endISO))}`
      : next
        ? `Next: ${next.toLocaleDateString("en-US", { timeZone: SITE_TIMEZONE, weekday: "long", month: "long", day: "numeric" })}, ${t(next)}`
        : "New dates coming soon";
  const paid = ticketPriceOf(fm);
  const priceText = paid !== undefined ? dollars(paid) : fm.admission === "rsvp" && !past ? "Free, RSVP below" : fm.price;
  const room = fm.venue ?? "wood-room";
  const roomName = ROOM_NAMES[room] ?? room;
  const gcal = new URL("https://calendar.google.com/calendar/render");
  gcal.searchParams.set("action", "TEMPLATE");
  gcal.searchParams.set("text", fm.title);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  gcal.searchParams.set("dates", `${fmt(when.start)}/${fmt(when.end ?? new Date(when.start.getTime() + 7200000))}`);
  gcal.searchParams.set("details", `${fm.summary}\n${SITE_URL}/studio-productions/${fm.slug}`);
  gcal.searchParams.set("location", `${SITE_NAME}, 6713 Rudderow Ave, Pennsauken, NJ 08109`);

  return (
    <>
      <Nav />
      <main id="main" className="flex-1">
        <article className="evp">
          {fm.heroImage && (
            // The whole picture, never cropped, centered on black, and fading into the black on
            // its left, right and bottom edges (not the top), so it melts into the page (Ed).
            // Sized by height; the width follows the picture's own shape. The fade is a mask on
            // the image itself (two gradients intersected), so it hits the picture's real edges.
            <div className="evp__hero flex justify-center overflow-hidden bg-black">
              <Image
                src={fm.heroImage}
                alt={fm.heroImageAlt ?? fm.title}
                width={1600}
                height={900}
                priority
                sizes="(min-width: 1024px) 1000px, 100vw"
                className="h-full w-auto max-w-none [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent_0%,black_14%,black_86%,transparent_100%),linear-gradient(to_top,transparent_0%,black_32%)] [-webkit-mask-composite:source-in] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_14%,black_86%,transparent_100%),linear-gradient(to_top,transparent_0%,black_32%)]"
              />
            </div>
          )}
          <div className="mx-auto max-w-3xl px-6">
            <Reveal eager>
              <Link href="/studio-productions" className="evp__back group"><BackArrow />Studio Productions</Link>
            </Reveal>
            <header className="evp__head">
              <Reveal eager>
                <p className="evp__eyebrow">
                  {kindLabel(fm)} · {roomName}
                  {fm.cancelled && <span className="evp__warn"> · Canceled</span>}
                  {!fm.cancelled && fm.closed && <span className="evp__warn"> · Sold out</span>}
                  {!fm.cancelled && fm.rescheduledTo && <span className="evp__warn"> · Rescheduled</span>}
                </p>
              </Reveal>
              <Reveal eager delay={80}>
                <h1 className={`evp__title${fm.cancelled ? " is-cancelled" : ""}`}>{fm.title}</h1>
              </Reveal>
              <Reveal eager delay={160}>
                <dl className="evp__facts">
                  <dt>When</dt><dd>{running ? whenText : <time dateTime={when.start.toISOString()}>{whenText}</time>}</dd>
                  <dt>Where</dt><dd><Link href={`/rooms/${room}`} className="evp__roomlink">{roomName}</Link>, SoundPlex · 6713 Rudderow Ave, Pennsauken</dd>
                  {fm.producer && <><dt>Presented by</dt><dd>{fm.producer}</dd></>}
                  {priceText && <><dt>Price</dt><dd>{priceText}</dd></>}
                  {/* The next date's seats, from the live count (Ed, 2026-12-27). */}
                  {!fm.cancelled && !past && dates[0]?.rsvp && <><dt>Availability</dt><dd><Availability e={dates[0]} /></dd></>}
                  {fm.host && <><dt>Host</dt><dd>{fm.host}</dd></>}
                </dl>
                {fm.cancelled && fm.cancelledNote && <p className="evp__note">{fm.cancelledNote}</p>}
                {!fm.cancelled && fm.rescheduledTo && (
                  <p className="evp__note">Moved — see <Link href={`/studio-productions/${fm.rescheduledTo}`}>the new date</Link>.</p>
                )}
                <div className="evp__actions">
                  {fm.url && fm.admission !== "ticket" && !dates.some((d) => d.rsvp) && !fm.cancelled && !fm.closed && !past && (
                    <a href={fm.url} target="_blank" rel="noopener noreferrer" className="evp__btn group">
                      {/* No "Get tickets" (George, 2026-11-23: nothing sold to the public). */}
                      {fm.ticketLabel && !/ticket/i.test(fm.ticketLabel) ? fm.ticketLabel : "Reserve a spot"}<OutboundArrow />
                    </a>
                  )}
                  {!past && !running && !fm.cancelled && (
                    <span className="evp__cal">
                      <span className="evp__cal-label">Add to calendar</span>
                      <a href={`/studio-productions/${fm.slug}/invite.ics`} className="evp__cal-link">Apple / Outlook</a>
                      <a href={gcal.toString()} target="_blank" rel="noopener noreferrer" className="evp__cal-link">Google</a>
                    </span>
                  )}
                </div>
                {!past && !fm.cancelled && <ShareLink slug={fm.slug} title={fm.title} kind={fm.admission === "ticket" && dates.some((d) => d.rsvp) ? "ticket" : fm.admission === "rsvp" && dates.some((d) => d.rsvp) ? "rsvp" : "other"} />}
                {fm.hostNote && (
                  <p className="evp__alone"><span>Coming alone?</span> {fm.hostNote}</p>
                )}
              </Reveal>
            </header>

            {!item.content && <p className="evp__body mt-8 text-[17px] leading-relaxed text-white/80">{fm.summary}</p>}

            {!fm.cancelled && <ProductionDates items={dates} />}

            {item.content && (
              <div className="blog-prose evp__body">
                <MDXRemote source={item.content} components={mdxComponents} options={{ mdxOptions: { remarkPlugins: [remarkGfm] } }} />
              </div>
            )}

            <footer className="evp__foot">
              <Link href="/studio-productions" className="card-cta group inline-flex items-center gap-2 whitespace-nowrap">Everything that’s on<ForwardArrow /></Link>
              <Link href="/start?path=produce" className="card-cta group inline-flex items-center gap-2 whitespace-nowrap">Put on your own<ForwardArrow /></Link>
            </footer>
          </div>
        </article>
      </main>
      <Footer />
      {(!running || dates.length > 0) && eventJsonLds(fm, dates).map((d, i) => <JsonLd key={i} data={d} />)}
      <TicketReturn />
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Studio Productions", path: "/studio-productions" }, { name: fm.title, path: `/studio-productions/${fm.slug}` }])} />
    </>
  );
}
