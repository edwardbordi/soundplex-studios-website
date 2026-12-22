"use client";

import { useMemo, useState } from "react";
import type { CalItem } from "../../../lib/events/constants";
import { membersConfigured } from "../../../lib/members/env";
import { rsvpIdOf, useRsvps } from "../../../lib/members/rsvps";
import { fromCalItems, roomsName } from "../../../lib/venue/data";
import { useVenueSession } from "../../../lib/venue/session";
import Check from "./Check";
import RsvpPanel from "./RsvpPanel";

/**
 * A production page's upcoming dates (Ed, 2026-12-22): each date with its room and, when people
 * sign up, the same RSVP / ticket panel as the calendar. One date open at a time.
 */
export default function ProductionDates({ items }: { items: CalItem[] }) {
  const events = useMemo(() => fromCalItems(items), [items]);
  const { member } = useVenueSession();
  const isMember = Boolean(member && membersConfigured());
  const mine = useRsvps();
  const [open, setOpen] = useState<string | null>(events.length === 1 ? events[0].id : null);
  const [said, setSaid] = useState<string | null>(null);

  if (!events.length) return null;
  const day = (d: Date) => d.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" });
  const time = (d: Date) => d.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });

  return (
    <section className="mt-10" aria-labelledby="dates-h">
      <h2 id="dates-h" className="text-[13px] font-semibold uppercase tracking-[0.14em] text-white/55">
        Upcoming dates
      </h2>
      <ul className="mt-4 divide-y divide-white/[0.08] border-y border-white/[0.08]">
        {events.map((e) => {
          const isOpen = open === e.id;
          const going = e.rsvp ? mine.includes(rsvpIdOf(e)) : false;
          return (
            <li key={e.id} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[15px]">
                  <span className="font-semibold text-white">{day(e.start)}</span>
                  <span className="text-white/60">
                    {" "}
                    · {time(e.start)} to {time(e.end)} · {roomsName(e)}
                  </span>
                </p>
                {e.rsvp &&
                  (going && !isOpen ? (
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#7ee2a0]">
                      <Check /> {e.rsvp.admission === "ticket" ? "You have a ticket" : "You're going"}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : e.id)}
                      className="rounded-[4px] border border-white/20 px-4 py-2 text-[13.5px] font-semibold hover:border-white/50"
                      aria-expanded={isOpen}
                    >
                      {isOpen ? "Close" : e.rsvp.admission === "ticket" ? `Tickets${e.rsvp.ticketPrice ? ` · ${e.rsvp.ticketPrice}` : ""}` : "RSVP · Free"}
                    </button>
                  ))}
              </div>
              {isOpen && e.rsvp && (
                <div className="mt-4">
                  <RsvpPanel e={e} member={isMember} onDone={(m) => setSaid(m)} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {said && (
        <p className="mt-3 text-[13px] text-white/60" role="status">
          {said}
        </p>
      )}
    </section>
  );
}
