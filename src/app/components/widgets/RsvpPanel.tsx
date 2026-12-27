"use client";

import { useEffect, useRef, useState } from "react";
import { SMS_CONSENT_LEAD } from "../../../lib/sms-consent";
import { loadServerRsvps, rsvpIdOf, toggleRsvp, useGoing, useRsvps, type RsvpPerson } from "../../../lib/members/rsvps";
import type { VenueEvent } from "../../../lib/venue/data";
import Check from "./Check";
import EmbeddedPay, { canEmbed } from "./EmbeddedPay";

/**
 * RSVP / ticket for one real production, in What's On's event sheet (Ed, 2026-12-19: members +
 * public, the 5 Degrees way). Free RSVP: a signed-in member taps once; a visitor fills a short
 * form (name, email, mobile, party size, optional text consent). Either way it lands in HighLevel
 * as an appointment on the room's RSVP calendar (/api/rsvp). Ticket (Ed, 2026-12-22): the same
 * details (a member skips them), then Stripe's payment page (/api/tickets); they're booked onto
 * the same calendar only once paid. A production with only its own ticket link gets a button to it.
 */

const ACCENT = "#d4a030";
/** How many tickets (Ed, 2026-12-27): a small − n + stepper, 1 up to `max`. Not a native select. */
function TicketCount({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  const btn = "grid h-9 w-9 place-items-center rounded-[4px] border border-white/20 text-[16px] font-semibold hover:border-white/50 disabled:opacity-35 disabled:hover:border-white/20";
  return (
    <div className="flex items-center gap-3">
      <span className="text-[13.5px] text-white/70">Tickets</span>
      <div className="flex items-center gap-2" role="group" aria-label="How many tickets">
        <button type="button" className={btn} disabled={value <= 1} onClick={() => onChange(value - 1)} aria-label="One fewer ticket">
          −
        </button>
        <span className="w-6 text-center text-[15px] font-semibold tabular-nums" aria-live="polite">{value}</span>
        <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label="One more ticket">
          +
        </button>
      </div>
    </div>
  );
}

const field = "w-full rounded-[4px] border border-white/15 bg-white/[0.04] px-3 py-2.5 text-[14.5px] text-white placeholder:text-white/35 focus:border-[#d4a030] focus:outline-none";

export default function RsvpPanel({ e, member, onDone, startOpen = false, onCancel, another = false }: { e: VenueEvent; member: boolean; onDone?: (msg: string) => void; /** Cancel on the form: close whatever opened it, if anything did. */ onCancel?: () => void; /** Start on the form for one more ticket, for someone else (Ed, 2026-12-23). */ another?: boolean; /** Opened by its own button already (a date row): show the form at once, not a second button. */ startOpen?: boolean }) {
  const rsvp = e.rsvp;
  const ids = useRsvps();
  const going = ids.includes(rsvpIdOf(e));
  const count = useGoing(e);
  const [formOpen, setFormOpen] = useState(startOpen || another);
  /** Buying one more ticket for someone else: the form even if they have one, even for a member. */
  const [buyAnother, setBuyAnother] = useState(another);
  /** Stripe's form, open on our page. */
  const [paying, setPaying] = useState<{ id: string; clientSecret: string } | null>(null);
  const [busy, setBusy] = useState(false);
  /** Tickets in this purchase: one buyer pays for the group; guests' names are taken at the door. */
  const [qty, setQty] = useState(1);
  const [error, setError] = useState<{ text: string; field?: string; suggestion?: string } | null>(null);
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", phone: "" });
  const [sms, setSms] = useState(false);
  const [typoOk, setTypoOk] = useState(false);
  const [emailStatus, setEmailStatus] = useState<"ok" | "fixed" | "kept" | null>(null);
  const [emailBefore, setEmailBefore] = useState("");
  /** Where the confirmation was just sent ("" = a member, address not shown); null = nothing just booked. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const latestEmail = useRef("");

  /** The survey's email check (/api/check-email, the same one /api/rsvp runs on submit), on leaving the field. */
  const checkEmailNow = async (value: string) => {
    const address = value.trim();
    if (!address) return setEmailStatus(null);
    try {
      const r = await fetch("/api/check-email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: address, typoConfirmed: typoOk }) });
      const d = (await r.json().catch(() => ({ ok: true }))) as { ok?: boolean; error?: string; suggestion?: string };
      if (address !== latestEmail.current.trim()) return; // they've changed it since
      if (r.ok && d.ok === false) {
        setEmailStatus(null);
        setError({ text: d.error || "That email doesn’t look right.", field: "email", suggestion: d.suggestion });
        return;
      }
    } catch {
      return; // network trouble: the RSVP checks again
    }
    setError((cur) => (cur?.field === "email" ? null : cur));
    setEmailStatus((cur) => (cur === "kept" || cur === "fixed" ? cur : "ok"));
  };
  // RSVPs are checked against HighLevel: a member's whole list (any device), a visitor's own
  // bookings by id (so one cancelled from the email's link stops saying "You're going").
  useEffect(() => {
    loadServerRsvps();
  }, [member]);
  if (!rsvp) return null;

  const left = count !== undefined ? rsvp.capacity - count : undefined;
  const full = left !== undefined && left <= 0;
  const countLine =
    count !== undefined && count > 0 ? (
      <p className="mt-3 text-[13px] text-white/55">
        {count} going{left !== undefined && left > 0 && left <= 10 ? ` · ${left} ${left === 1 ? "spot" : "spots"} left` : ""}
      </p>
    ) : null;

  const ticket = rsvp.admission === "ticket";
  // Up to 10 a purchase, never more than are left.
  const maxQty = Math.max(1, Math.min(10, left ?? 10));
  const n = Math.min(qty, maxQty);
  const each = Number(String(rsvp.ticketPrice ?? "").replace(/[^0-9.]/g, ""));
  const total = each > 0 ? `$${(each * n).toFixed(Number.isInteger(each * n) ? 0 : 2)}` : "";
  const priceTag = rsvp.ticketPrice ? ` · ${n > 1 && total ? total : rsvp.ticketPrice}` : "";
  const buyLabel = n > 1 ? `Buy ${n} tickets` : "Buy a ticket";
  if (ticket && rsvp.pay !== "stripe") {
    return rsvp.ticketUrl ? (
      <div className="w-full">
        <a href={rsvp.ticketUrl} target="_blank" rel="noopener" className="inline-block rounded-[4px] px-5 py-2.5 text-[14px] font-semibold text-[#050505]" style={{ background: ACCENT }}>
          Get a ticket{rsvp.ticketPrice ? ` · ${rsvp.ticketPrice}` : ""}
        </a>
        {countLine}
      </div>
    ) : null;
  }

  /** A ticket: open Stripe's payment page. Nothing is booked until Stripe says it's paid. */
  const buy = async (person?: RsvpPerson) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: rsvp.key, page: location.pathname, guest: buyAnother, embedded: canEmbed(), quantity: n, ...(person ?? {}) }),
      });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; id?: string; clientSecret?: string; error?: string; field?: string; suggestion?: string };
      if (j.ok && j.id && j.clientSecret) {
        setPaying({ id: j.id, clientSecret: j.clientSecret });
        setBusy(false);
        return;
      }
      if (j.ok && j.url) {
        location.href = j.url;
        return;
      }
      setError({ text: j.error ?? "Couldn’t open the payment page just now.", field: j.field, suggestion: j.suggestion });
    } catch {
      setError({ text: "No connection. Try again." });
    }
    setBusy(false);
  };

  const send = async (person?: RsvpPerson) => {
    if (ticket) return buy(person);
    setBusy(true);
    setError(null);
    const r = await toggleRsvp(e, { person });
    setBusy(false);
    if (r.ok) {
      // Just booked: say where the confirmation went (Ed, 2026-12-19). Cancelling clears it.
      setSentTo(going ? null : person?.email ?? "");
      setFormOpen(false);
      onDone?.(going ? "RSVP cancelled" : "You're on the list");
    } else setError({ text: r.error, field: r.field, suggestion: r.suggestion });
  };

  // Stripe's form is open on our page: it covers the screen, so this panel just says so.
  if (paying) {
    return (
      <div className="w-full">
        <p className="text-[13.5px] text-white/70">Finish your payment in the secure window.</p>
        <EmbeddedPay
          id={paying.id}
          clientSecret={paying.clientSecret}
          title={`${e.title} ${n > 1 ? `tickets (${n})` : "ticket"}`}
          onPaid={() => (setBuyAnother(false), setFormOpen(false), setQty(1))}
          onClose={() => setPaying(null)}
        />
      </div>
    );
  }

  if (going && !buyAnother) {
    return (
      <div className="w-full">
        <p className="inline-flex items-center gap-2 rounded-[4px] border border-[#4cc773]/50 bg-[#4cc773]/10 px-4 py-2.5 text-[14px] font-semibold text-[#7ee2a0]">
          <Check /> {ticket ? "You have a ticket" : "You're going"}
        </p>
        {sentTo !== null && (
          <p className="mt-3 text-[13.5px] leading-relaxed text-white/70" role="status">
            <svg viewBox="0 0 16 16" className="mr-1.5 inline-block h-3.5 w-3.5 -translate-y-px text-[#d4a030]" aria-hidden="true">
              <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
              <path d="m2.5 4.5 5.5 4 5.5-4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            We just emailed your confirmation{sentTo ? (
              <>
                {" "}to <span className="text-white">{sentTo}</span>
              </>
            ) : null}
            . It has a link to cancel if your plans change. Not there? Check your spam folder.
          </p>
        )}
        {ticket ? (
          <>
            <button type="button" onClick={() => (setBuyAnother(true), setFormOpen(true), setError(null))} className="mt-3 block rounded-[4px] border border-white/20 px-4 py-2 text-[13.5px] font-semibold hover:border-white/50">
              Buy more tickets
            </button>
            <p className="mt-3 text-[13px] text-white/55">Can&apos;t make it? Call or text us about a refund.</p>
          </>
        ) : member && (
          <button type="button" disabled={busy} onClick={() => send()} className="ml-3 text-[13px] text-white/55 underline underline-offset-4 hover:text-white disabled:opacity-50">
            Can&apos;t make it
          </button>
        )}
        {countLine}
        {error && <p className="mt-2 text-[13px] text-[#ff8a80]" role="alert">{error.text}</p>}
      </div>
    );
  }

  if (full) {
    return (
      <div className="w-full">
        <p className="text-[14px] text-white/70">{ticket ? "Sold out." : "This one's full."}</p>
        {countLine}
      </div>
    );
  }

  // A signed-in member: one tap, booked under their profile.
  if (member && !buyAnother) {
    return (
      <div className="w-full">
        {ticket && maxQty > 1 && (
          <div className="mb-3">
            <TicketCount value={n} max={maxQty} onChange={setQty} />
          </div>
        )}
        <button type="button" disabled={busy} onClick={() => send()} className="rounded-[4px] px-5 py-2.5 text-[14px] font-semibold text-[#050505] disabled:opacity-60" style={{ background: ACCENT }}>
          {busy ? (ticket ? "Opening payment…" : "Saving…") : ticket ? `${buyLabel}${priceTag}` : "RSVP · Free"}
        </button>
        {countLine}
        {error && <p className="mt-2 text-[13px] text-[#ff8a80]" role="alert">{error.text}</p>}
      </div>
    );
  }

  // A visitor: the short form. For tickets the count comes first, same as a member sees it (Ed, 2026-12-27).
  if (!formOpen) {
    return (
      <div className="w-full">
        {ticket && maxQty > 1 && (
          <div className="mb-3">
            <TicketCount value={n} max={maxQty} onChange={setQty} />
          </div>
        )}
        <button type="button" onClick={() => setFormOpen(true)} className="rounded-[4px] px-5 py-2.5 text-[14px] font-semibold text-[#050505]" style={{ background: ACCENT }}>
          {ticket ? `${buyLabel}${priceTag}` : "RSVP · Free"}
        </button>
        {countLine}
      </div>
    );
  }

  return (
    <form
      className="w-full space-y-2.5 rounded-[6px] border border-white/12 bg-white/[0.03] p-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        send({ firstName: f.firstName.trim(), lastName: f.lastName.trim(), email: f.email.trim(), phone: f.phone.trim(), smsConsent: sms, typoConfirmed: typoOk });
      }}
    >
      <p className="text-[14px] font-semibold">{buyAnother ? "Who are these tickets for?" : ticket ? "Your tickets" : "Save your spot"}</p>
      {ticket && maxQty > 1 && <TicketCount value={n} max={maxQty} onChange={setQty} />}
      <div className="grid grid-cols-2 gap-2">
        <input className={field} placeholder="First name" autoComplete="given-name" required value={f.firstName} onChange={(x) => setF({ ...f, firstName: x.target.value })} />
        <input className={field} placeholder="Last name" autoComplete="family-name" value={f.lastName} onChange={(x) => setF({ ...f, lastName: x.target.value })} />
      </div>
      {/* The email, with the same chip as the survey (Ed, 2026-12-19): checked when they leave the
          field; Verified, Fixed (with Undo) or Kept as typed shows at its end once it's settled. */}
      <span className="relative block">
        <input
          className={`${field} ${emailStatus ? "pr-36" : ""}`}
          type="email"
          placeholder="Email"
          autoComplete="email"
          required
          value={f.email}
          onChange={(x) => {
            setF({ ...f, email: x.target.value });
            latestEmail.current = x.target.value;
            setTypoOk(false);
            setEmailStatus(null);
            if (error?.field === "email") setError(null);
          }}
          onBlur={(x) => {
            latestEmail.current = x.target.value;
            void checkEmailNow(x.target.value);
          }}
          aria-invalid={error?.field === "email" || undefined}
        />
        {emailStatus && error?.field !== "email" && (
          <span className="absolute right-2 top-1/2 inline-flex -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#4cc773]/12 px-2 py-1 text-[12px] font-medium text-[#4cc773]" role="status">
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
              <path d="M3.5 8.3 6.5 11l6-6.2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {emailStatus === "fixed" ? "Fixed" : emailStatus === "kept" ? "Kept as typed" : "Verified"}
            {emailStatus === "fixed" && emailBefore && (
              <button
                type="button"
                className="ml-1 border-l border-[#4cc773]/35 pl-1.5 text-white/60 hover:text-white"
                onClick={() => {
                  setF({ ...f, email: emailBefore });
                  latestEmail.current = emailBefore;
                  setEmailStatus(null);
                  void checkEmailNow(emailBefore);
                }}
              >
                Undo
              </button>
            )}
          </span>
        )}
      </span>
      {error?.field === "email" && (
        <div className="text-[12.5px]" role="alert">
          <p className="text-[#ff8a80]">{error.text}</p>
          {error.suggestion && (
            <p className="mt-1.5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="rounded-[4px] px-3 py-1.5 font-semibold text-[#050505]"
                style={{ background: ACCENT }}
                onClick={() => {
                  const fixed = f.email.trim().replace(/@.*$/, `@${error.suggestion}`);
                  setEmailBefore(f.email.trim());
                  setF({ ...f, email: fixed });
                  latestEmail.current = fixed;
                  setError(null);
                  setEmailStatus("fixed");
                }}
              >
                Use @{error.suggestion}
              </button>
              <button
                type="button"
                className="text-white/60 underline underline-offset-2 hover:text-white"
                onClick={() => {
                  setTypoOk(true);
                  setError(null);
                  setEmailStatus("kept");
                }}
              >
                No, my address is right
              </button>
            </p>
          )}
        </div>
      )}
      <input className={field} type="tel" placeholder="Mobile" autoComplete="tel" required value={f.phone} onChange={(x) => setF({ ...f, phone: x.target.value })} />
      {/* One person per RSVP (Ed, 2026-12-19): no "+1s", so every seat is a real contact with a reminder. */}
      <p className="text-[12px] text-white/50">
        {ticket
          ? `${n > 1 ? "One payment covers your whole group, and we'll take your guests' names at the door. " : ""}Next, you pay by card on a secure page and get your receipt by email. Have a promo code? Add it on that page.`
          : "Bringing someone? Ask them to RSVP too, so we save them a seat."}
      </p>
      <label className="flex items-start gap-2 text-[11px] leading-snug text-white/45">
        <input type="checkbox" checked={sms} onChange={(x) => setSms(x.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#d4a030]" />
        <span>
          {SMS_CONSENT_LEAD}{" "}
          <span className="whitespace-nowrap">
            <a href="/privacy" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-white/80">
              Privacy
            </a>
            {" · "}
            <a href="/terms" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-white/80">
              Terms
            </a>
          </span>
        </span>
      </label>
      <input type="text" name="fax" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      {error && error.field !== "email" && <p className="text-[13px] text-[#ff8a80]" role="alert">{error.text}</p>}
      <div className="flex items-center gap-3 pt-1">
        <button type="submit" disabled={busy} className="rounded-[4px] px-5 py-2.5 text-[14px] font-semibold text-[#050505] disabled:opacity-60" style={{ background: ACCENT }}>
          {busy ? (ticket ? "Opening payment…" : "Saving…") : ticket ? `Continue to payment${priceTag}` : "RSVP"}
        </button>
        <button type="button" onClick={() => (setError(null), buyAnother ? (setBuyAnother(false), setFormOpen(false)) : onCancel ? onCancel() : setFormOpen(false))} className="text-[13px] text-white/55 hover:text-white">
          Cancel
        </button>
      </div>
    </form>
  );
}
