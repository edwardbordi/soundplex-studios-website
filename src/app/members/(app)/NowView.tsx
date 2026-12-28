"use client";

import Image from "next/image";
import Link from "next/link";
import type { CalItem } from "../../../lib/events/constants";
import { ROOMS, catOf, roomOf, roomsName, type VenueEvent } from "../../../lib/venue/data";
import { useWhosHere } from "../../../lib/members/presence";
import { setSession, useVenueSession } from "../../../lib/venue/session";
import { Avatar } from "./MemberShell";
import { Fragment, useState } from "react";
import ProfileNudge from "./ProfileNudge";
import { EYEBROW, Em, PANEL, PageHead, eventTitle, fmtDay, fmtRange, isLive, rsvpIdOf, toggleRsvp, useEvents, useGoing, useNow, useRsvps } from "./shared";

/**
 * Now (Ed, 2026-10-29): the members' home. One tap to check in (or move rooms, or say you're on
 * your way), who's in which room, and what's on next with one-tap RSVPs.
 * Who's here is SAMPLE people until live check-ins (the next build); you appear for real.
 */

function greeting(now: Date) {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function NowView({ items, showSamples }: { items: CalItem[]; showSamples: boolean }) {
  const now = useNow();
  const s = useVenueSession();
  const whos = useWhosHere();
  const rsvps = useRsvps();
  const events = useEvents(items, showSamples, now);
  const first = s.name || "there";

  if (!now) return <div className="h-96" aria-hidden="true" />;

  const liveIn = (room: string) => events.find((e) => e.room === room && !e.ambient && isLive(e, now)) ?? events.find((e) => e.room === room && isLive(e, now));
  const upcoming = events.filter((e) => e.end > now && (e.visibility !== "private" || e.mine) && !e.ambient).slice(0, 5);
  const here = s.checkedIn;
  // Live "Who's here" (Ed, 2026-12-20): real check-ins from every member, from the database.
  // Visible members by name; members who chose not to be shown only add to the count.
  const others = (room: string, kind: "here" | "on_way") =>
    [...whos.map.entries()].filter(([id, p]) => p.room === room && p.kind === kind && id !== whos.me).map(([id]) => whos.people[id]).filter(Boolean);
  const countIn = (room: string) => Math.max(whos.counts[room]?.here ?? 0, others(room, "here").length + (here === room ? 1 : 0));

  return (
    <>
      <PageHead
        eyebrow={now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        title={
          <>
            {greeting(now)}, <Em>{first}.</Em>
          </>
        }
        sub={here ? `You’re checked into ${roomOf(here).name}${s.showMe ? "" : " (hidden from other members)"}.` : s.onWay ? `On your way to ${roomOf(s.onWay).name}.` : "You’re not checked in. Tap a room when you arrive."}
        // Check out lives in the top bar now, on every page (Ed, 2026-10-30).
      />

      <ProfileNudge />

      {/* Checked in: is this room booked now or later today? (Ed, 2026-12-20.) Using a room isn't
          reserving it, so say so before anyone has to be asked to move. */}
      {(() => {
        if (!here) return null;
        const inRoom = (e: VenueEvent) => (e.room === here || e.alsoRooms?.includes(here)) && !e.mine && !e.sample;
        const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        const nowBooked = events.find((e) => inRoom(e) && isLive(e, now));
        const later = events.find((e) => inRoom(e) && e.start > now && e.start < endOfDay);
        const t = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: d.getMinutes() ? "2-digit" : undefined });
        const msg = nowBooked
          ? `Heads up: the ${roomOf(here).name} is booked right now, until ${t(nowBooked.end)}. Please make room, or move to a free room.`
          : later
            ? `Heads up: the ${roomOf(here).name} is booked from ${t(later.start)} today. Please wrap up and move before then.`
            : null;
        return msg ? (
          <p className="mb-5 rounded-[6px] border border-(--mx-gold)/50 bg-(--mx-gold)/10 px-4 py-3 text-[14px] text-(--mx-text)" role="status">
            {msg}
          </p>
        ) : null;
      })()}

      {/* Check in */}
      <section aria-label="Check in" className="grid gap-4 sm:grid-cols-3">
        {ROOMS.map((r) => {
          const mine = here === r.id;
          const live = liveIn(r.id);
          const people = countIn(r.id);
          return (
            <div key={r.id} className={`mx-roomcard group relative overflow-hidden rounded-[8px] rounded-bl-none border ${mine ? "border-(--mx-ok)" : "border-(--mx-line)"} bg-[#050505]`}>
              {/* overflow-hidden: the photo zooms on hover; without a clip its edge slid past the shade (Ed, 2026-12-20). */}
              <div className="relative h-36 overflow-hidden sm:h-40">
                <Image src={r.photo} alt="" fill sizes="(min-width: 640px) 33vw, 100vw" className="mx-roomcard__photo object-cover opacity-80 transition-transform duration-500 group-hover:scale-[1.03]" />
                <div className="mx-roomcard__shade absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" aria-hidden="true" />
                <div className="absolute inset-x-4 bottom-3 text-white">
                  <p className="font-[family-name:var(--font-poppins)] text-[19px] font-medium">{r.name}</p>
                  <p className="mt-0.5 flex items-center gap-2 text-[13px] text-white/75">
                    <span className={`h-2 w-2 rounded-full ${live ? "bg-[#e0559b]" : "bg-[#4cc773]"}`} aria-hidden="true" />
                    {live ? `${eventTitle(live)} · until ${live.end.toLocaleTimeString("en-US", { hour: "numeric", minute: live.end.getMinutes() ? "2-digit" : undefined })}` : "Free right now"}
                  </p>
                </div>
                {mine && <span className="absolute right-3 top-3 rounded-[4px] bg-[#4cc773] px-2 py-0.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#06210f]">You’re here</span>}
              </div>
              <div className="flex items-center gap-2 bg-(--mx-raised) p-3">
                <span className="text-[13px] text-(--mx-muted)">{people ? `${people} member${people === 1 ? "" : "s"} here` : "Nobody yet"}</span>
                <span className="ml-auto flex gap-2">
                  {!mine && s.onWay !== r.id && !here && (
                    <button type="button" onClick={() => setSession({ onWay: r.id })} className="rounded-[4px] px-2.5 py-1.5 text-[13px] text-(--mx-muted) hover:bg-(--mx-hover) hover:text-(--mx-text)">
                      On my way
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={mine}
                    onClick={() => setSession({ checkedIn: r.id, onWay: null })}
                    className={`rounded-[4px] px-3 py-1.5 text-[13px] font-semibold transition-colors ${mine ? "bg-[#4cc773]/15 text-(--mx-ok)" : "bg-(--mx-gold) text-[#141414] hover:brightness-110"}`}
                  >
                    {mine ? "Checked in" : here ? "Move here" : "Check in"}
                  </button>
                </span>
              </div>
            </div>
          );
        })}
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* Who's here */}
        <section className={`${PANEL} p-5 sm:p-6`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-[family-name:var(--font-poppins)] text-[18px] font-medium">Who’s here</h2>
            <Link href="/members/directory" className="text-[13.5px] text-(--mx-gold-text) hover:underline">
              All members
            </Link>
          </div>
          <div className="mt-4 space-y-5">
            {ROOMS.map((r) => {
              const ppl = others(r.id, "here");
              const coming = others(r.id, "on_way");
              const mine = here === r.id;
              const hidden = Math.max(0, countIn(r.id) - ppl.length - (mine ? 1 : 0));
              if (!ppl.length && !mine && !hidden && !coming.length) return null;
              return (
                <div key={r.id}>
                  <p className={EYEBROW}>
                    {r.name} · {countIn(r.id)} here
                  </p>
                  <ul className="mt-2 space-y-2">
                    {mine && (
                      <li className="flex items-center gap-3">
                        <span className="rounded-full ring-2 ring-(--mx-ok) ring-offset-2 ring-offset-(--mx-bg)">
                          <Avatar photo={s.photo} name={s.name} size={34} />
                        </span>
                        <span className="text-[14.5px]">
                          You {!s.showMe && <span className="text-(--mx-faint)">(hidden from other members)</span>}
                        </span>
                      </li>
                    )}
                    {ppl.map((m) => (
                      <li key={m.id} className="flex items-center gap-3">
                        <Avatar photo={m.photo_url ?? ""} name={m.first_name} size={34} />
                        <span className="min-w-0">
                          <span className="block text-[14.5px]">
                            {m.first_name} {m.last_name}
                          </span>
                          {m.role && <span className="block text-[12.5px] text-(--mx-muted)">{m.role}</span>}
                        </span>
                      </li>
                    ))}
                    {hidden > 0 && (
                      <li className="text-[13.5px] text-(--mx-muted)">
                        + {hidden} more member{hidden === 1 ? "" : "s"} (not shown)
                      </li>
                    )}
                    {coming.length > 0 && (
                      <li className="text-[13px] text-(--mx-faint)">On the way: {coming.map((m) => m.first_name).join(", ")}</li>
                    )}
                  </ul>
                </div>
              );
            })}
            {ROOMS.every((r) => !countIn(r.id) && !others(r.id, "on_way").length) && (
              <p className="text-[14px] text-(--mx-muted)">Nobody’s checked in right now. Be the first: tap Check in on a room above.</p>
            )}
          </div>
          {/* The house rule (Ed, 2026-12-20; George to confirm the wording). */}
          <p className="mt-5 border-t border-(--mx-line) pt-4 text-[12.5px] leading-relaxed text-(--mx-faint)">
            Checking in means you’re using the room, not reserving it. Need a room to yourself? Book it at the member rate. Otherwise you’re welcome in any free room, but you may be asked to move if a member or client books it.
          </p>
        </section>

        {/* Coming up */}
        <section className={`${PANEL} p-5 sm:p-6`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-[family-name:var(--font-poppins)] text-[18px] font-medium">Coming up</h2>
            <Link href="/members/calendar" className="text-[13.5px] text-(--mx-gold-text) hover:underline">
              Full calendar
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-(--mx-line)">
            {upcoming.map((e) => (
              <EventRow key={e.id} e={e} now={now} going={rsvps.includes(rsvpIdOf(e))} />
            ))}
            {!upcoming.length && <li className="py-6 text-[14px] text-(--mx-muted)">Nothing on the calendar yet.</li>}
          </ul>
        </section>
      </div>
    </>
  );
}

export function EventRow({ e, now, going }: { e: VenueEvent; now: Date; going: boolean }) {
  const live = isLive(e, now);
  const cat = catOf(e.category);
  const count = useGoing(e);
  const full = e.rsvp !== undefined && count !== undefined && count >= e.rsvp.capacity;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    // On a phone the action (RSVP, Going, Room booked…) gets its own line under the details, so the
    // details keep the width (Ed, 2026-12-27: they were squeezed into a narrow column).
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
      <div className="w-[4.5rem] shrink-0 text-center">
        <p className="text-[11px] uppercase tracking-[0.14em] text-(--mx-faint)">{e.start.toLocaleDateString("en-US", { month: "short" })}</p>
        <p className="font-[family-name:var(--font-poppins)] text-[24px] font-medium leading-none">{e.start.getDate()}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate text-[15px] font-medium">
          {live && <span className="shrink-0 rounded-[3px] bg-[#e0559b] px-1.5 py-px text-[10.5px] font-bold uppercase tracking-wider text-white">Live</span>}
          <span className="truncate">{eventTitle(e)}</span>
        </p>
        {/* The dots end a line, never start one: each one is glued to the part before it. */}
        <p className="mt-0.5 text-[13px] leading-relaxed text-(--mx-muted)">
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: cat.color }} aria-hidden="true" />
          {[
            <span key="when">{`${fmtDay(e.start, now)}, ${fmtRange(e)}`}</span>,
            <span key="room" className="whitespace-nowrap">{roomsName(e)}</span>,
            ...(e.visibility === "members" ? [<span key="m" className="whitespace-nowrap text-(--mx-gold-text)">Members</span>] : []),
            ...(count !== undefined && count > 0 ? [<span key="c" className="whitespace-nowrap">{count} going</span>] : []),
          ].map((part, i, all) => (
            <Fragment key={i}>
              {part}
              {i < all.length - 1 ? "\u00a0· " : ""}
            </Fragment>
          ))}
        </p>
        {error && <p className="mt-1 text-[12.5px] text-[#e5484d]" role="alert">{error}</p>}
        {sent && going && (
          // Quiet, like the rest of the row's meta (Ed, 2026-12-19: green was too loud). A small mail icon
          // carries it; the gold one ties it to the theme without shouting.
          <p className="mt-1 inline-flex items-center gap-1.5 text-[12.5px] text-(--mx-soft)" role="status">
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-(--mx-gold-text)" aria-hidden="true">
              <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
              <path d="m2.5 4.5 5.5 4 5.5-4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Confirmation emailed, with a link to cancel if plans change.
          </p>
        )}
      </div>
      <div className="w-full shrink-0 pl-[5.5rem] empty:hidden sm:w-auto sm:pl-0">
      {e.mine ? (
        // Their own room booking (Ed, 2026-12-19). No cancel here until George's policy is set.
        <span className="shrink-0 text-right text-[12.5px] leading-snug text-(--mx-soft)">
          <span className="block font-medium text-(--mx-gold-text)">Your booking</span>
          <span className="block text-(--mx-faint)">To change it, text George</span>
        </span>
      ) : e.visibility === "private" ? (
        <span className="shrink-0 text-[12.5px] text-(--mx-faint)">Room booked</span>
      ) : e.rsvp?.admission === "ticket" ? (
        e.rsvp.ticketUrl ? (
          <a
            href={e.rsvp.ticketUrl}
            target="_blank"
            rel="noopener"
            className="shrink-0 rounded-[4px] border border-(--mx-gold) px-3 py-1.5 text-[13px] font-medium text-(--mx-text) hover:bg-(--mx-hover)"
          >
            Ticket{e.rsvp.ticketPrice ? ` · ${e.rsvp.ticketPrice}` : ""}
          </a>
        ) : null
      ) : e.url && !e.sample ? (
        // Sign-ups on a partner's or promoter's own page ("Tickets or sign-up on another site").
        <a
          href={e.url}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-[4px] border border-(--mx-gold) px-3 py-1.5 text-[13px] font-medium text-(--mx-text) hover:bg-(--mx-hover)"
        >
          {e.ticketLabel || "Reserve a spot"}
        </a>
      ) : e.sample || e.rsvp ? (
        full && !going ? (
          <span className="shrink-0 text-[12.5px] text-(--mx-faint)">Full</span>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              // Cancelling takes two taps, so a stray tap on a phone doesn't drop the RSVP.
              if (going && e.rsvp && !confirming) {
                setConfirming(true);
                window.setTimeout(() => setConfirming(false), 4000);
                return;
              }
              setConfirming(false);
              setBusy(true);
              setError("");
              const wasGoing = going;
              const r = await toggleRsvp(e);
              setBusy(false);
              if (!r.ok) setError(r.error);
              // Same note as the public site (Ed, 2026-12-19): where the confirmation went.
              else setSent(!wasGoing && Boolean(e.rsvp));
            }}
            aria-pressed={going}
            aria-label={going ? "Going. Tap to cancel your RSVP" : "RSVP"}
            title={going ? "Tap to cancel your RSVP" : undefined}
            className={`group shrink-0 rounded-[4px] border px-3 py-1.5 text-[13px] font-medium transition-colors disabled:opacity-60 ${going ? "border-(--mx-ok) bg-[#4cc773]/12 text-(--mx-ok) hover:border-[#e5484d] hover:bg-[#e5484d]/10 hover:text-[#e5484d]" : "border-(--mx-line-strong) text-(--mx-soft) hover:border-(--mx-gold) hover:text-(--mx-text)"}`}
          >
            {/* Going: hovering (or focusing) shows what a tap does (Ed, 2026-12-19: "no Can't make it"). */}
            {going && confirming ? (
              "Tap again to cancel"
            ) : going ? (
              <>
                <span className="group-hover:hidden group-focus-visible:hidden">Going ✓</span>
                <span className="hidden group-hover:inline group-focus-visible:inline">Can&apos;t make it</span>
              </>
            ) : (
              "RSVP"
            )}
          </button>
        )
      ) : null}
      </div>
    </li>
  );
}
