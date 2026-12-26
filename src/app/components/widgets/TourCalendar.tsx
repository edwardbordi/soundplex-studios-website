"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { BookFlow } from "../AskActions";
import { PHONE_DISPLAY, PHONE_TEL } from "../../../lib/site-config";

/**
 * Book a tour, right on the page (Contact, the thank-you page). George's real open times from
 * HighLevel in the site's own dark style, the same flow as the Ask widget's booking (Ed,
 * 2026-12-26: it was HighLevel's white embed). It books on NEXT_PUBLIC_TOUR_CALENDAR_ID, else
 * George's calendar. When booking isn't set up here it falls back to the phone number, so the
 * thank-you page is never a dead end.
 */
export default function TourCalendar({ lead = "Book a tour" }: { lead?: string }) {
  const path = usePathname() ?? "/";
  const [unavailable, setUnavailable] = useState(false);
  const [done, setDone] = useState("");
  return (
    <section className="cal" aria-labelledby="cal-title">
      <p className="cal__eyebrow">{lead}</p>
      {unavailable ? (
        <>
          <h2 id="cal-title" className="cal__title">Call or text and we’ll find a time.</h2>
          <a href={`tel:${PHONE_TEL}`} className="cal__phone">{PHONE_DISPLAY}</a>
          <p className="cal__note">Monday to Saturday, 9 AM to 8 PM.</p>
        </>
      ) : done ? (
        <>
          <h2 id="cal-title" className="cal__title">You’re booked. See you soon.</h2>
          <p className="cal__note" role="status">{done}</p>
        </>
      ) : (
        <>
          <h2 id="cal-title" className="cal__title">Pick a time that suits you.</h2>
          <div className="mt-5">
            <BookFlow variant="page" path={path} onDone={setDone} onUnavailable={() => setUnavailable(true)} />
          </div>
        </>
      )}
    </section>
  );
}
