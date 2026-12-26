import Nav from "../components/Nav";
import Footer from "../components/Footer";
import Reveal from "../components/Reveal";
import OutboundArrow from "../components/OutboundArrow";
import JsonLd from "../components/JsonLd";
import Survey from "../components/widgets/Survey";
import GoogleReviews from "../components/widgets/GoogleReviews";
import OpenNow, { HoursTable } from "../components/OpenNow";
import { buildPageMetadata, breadcrumbJsonLd } from "../../lib/seo";
import { surveyRooms } from "../../lib/survey/rooms";
import { SITE_NAME, LOCATION, PHONE_DISPLAY, PHONE_TEL, CONTACT_EMAIL } from "../../lib/site-config";

/** /contact-us — the live site's URL. The survey, live hours, map, parking, reviews. (The tour CTA is the footer's.) */
export const metadata = buildPageMetadata({
  title: `Contact & visit — ${SITE_NAME}, Pennsauken, NJ`,
  description: "Find SoundPlex at 6713 Rudderow Ave, Pennsauken, NJ. Hours, parking, a map, and a form that goes straight to George. Or book a tour and come see the place.",
  path: "/contact-us",
  focusKeyword: "SoundPlex Studios contact",
});

const MAPS = `https://maps.google.com/?q=${encodeURIComponent(`${SITE_NAME} ${LOCATION}`)}`;
const EMBED = "https://maps.google.com/maps?q=6713%20Rudderow%20Ave%2C%20Pennsauken%20Township%2C%20NJ%2008109&t=m&z=14&output=embed&iwloc=near";

export default function ContactPage() {
  return (
    <>
      <Nav />
      <main id="main" className="flex-1">
        {/* The page is its title, in order (Ed, 2026-12-26 redesign): say hi (the survey), or come by (the visit). */}
        <section className="page-head">
          <div className="mx-auto max-w-6xl px-6">
            <Reveal eager><p className="page-head__eyebrow">Contact · Visit</p></Reveal>
            <Reveal eager delay={80}><h1 className="page-head__title">Say hi. <em>Or just come by.</em></h1></Reveal>
            <Reveal eager delay={160}>
              <div className="ct__quick">
                <OpenNow />
                <a href={`tel:${PHONE_TEL}`} className="ct__quick-link">Call or text {PHONE_DISPLAY}</a>
                <a href="#visit" className="ct__quick-link">How to find us</a>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Say hi: the same survey as /start, one way in, so every question lands in the right place
            in HighLevel. "Something else, just talk to George" is the old contact form. */}
        <section className="mx-auto max-w-6xl px-6 pb-24">
          <Reveal>
            <div className="ct__panel">
              <div className="ct__survey"><Survey entry="contact" rooms={surveyRooms()} /></div>
            </div>
          </Reveal>
        </section>

        {/* Come by: the map and everything you need to get here, side by side. */}
        <section id="visit" className="ct__visit">
          <div className="mx-auto max-w-6xl px-6">
            <Reveal>
              <p className="page-head__eyebrow">Visit</p>
              <h2 className="ct__h2">Plan your visit.</h2>
            </Reveal>
            <div className="ct__visit-grid">
              <Reveal>
                <div className="ct__map">
                  <iframe src={EMBED} title="Map to SoundPlex Studios" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
                </div>
              </Reveal>
              <Reveal delay={80}>
                <dl className="ct__facts">
                  <div className="ct__fact">
                    <dt>Address</dt>
                    <dd className="ct__value">{LOCATION}</dd>
                    <dd><a href={MAPS} target="_blank" rel="noopener noreferrer" className="ct__link group">Get directions<OutboundArrow /></a></dd>
                  </div>
                  <div className="ct__fact">
                    <dt>Hours</dt>
                    <dd><HoursTable className="mt-2 text-[15px]" /></dd>
                  </div>
                  <div className="ct__fact">
                    <dt>Call or text</dt>
                    <dd className="ct__value"><a href={`tel:${PHONE_TEL}`} className="hover:text-[#e2b34e]">{PHONE_DISPLAY}</a></dd>
                    {CONTACT_EMAIL && <dd><a href={`mailto:${CONTACT_EMAIL}`} className="ct__link">{CONTACT_EMAIL}</a></dd>}
                  </div>
                  <div className="ct__fact">
                    <dt>Parking</dt>
                    <dd>On-site behind and alongside the building, plus street parking. Overflow at Pinsetter Bar &amp; Bowl, a two-minute walk east, or the Merchantville Walkway lot, a well-lit five-minute walk to our back entrance.</dd>
                  </div>
                </dl>
              </Reveal>
            </div>
          </div>
        </section>

        {/* Hidden when there are no reviews to show (no Places key yet), so no empty gap. */}
        <section className="mx-auto max-w-6xl px-6 pb-24 empty:hidden">
          <GoogleReviews />
        </section>
      </main>
      <Footer />
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Contact", path: "/contact-us" }])} />
    </>
  );
}
