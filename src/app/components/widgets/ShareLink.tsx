"use client";

import { useState } from "react";

/**
 * "Bringing friends?" for a public production (Ed, 2026-12-23): one ticket or RSVP per person,
 * so the way to bring people is to send them the event's page and let each one sign up. Copies
 * the link; on a phone with a share sheet, the Share button opens it instead. Members-only
 * productions have no public page (no slug), so nothing renders for them.
 */
const PROMPTS = {
  rsvp: "Bringing friends? Send them this link so they can RSVP and get their own reminders.",
  // A buyer can pay for the group now (Ed, 2026-12-27); the link is for friends who'd rather buy their own.
  ticket: "Buying for a group? Pick how many tickets below. Or send friends this link to get their own.",
  other: "Know someone who'd like this? Send them this link.",
};

/** How people get in, so the line says what the friend will do with the link. */
export type ShareKind = keyof typeof PROMPTS;

export default function ShareLink({ slug, title, kind }: { slug?: string; title: string; kind: ShareKind }) {
  const prompt = PROMPTS[kind];
  const [copied, setCopied] = useState(false);
  if (!slug) return null;

  const link = () => `${location.origin}/studio-productions/${slug}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy this link:", link());
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title, url: link() });
    } catch {
      // Closed the share sheet, or it isn't allowed here: nothing to do.
    }
  };

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-white/60">
      <span>{prompt}</span>
      <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-[4px] border border-white/20 px-3 py-1.5 font-semibold text-white hover:border-[#d4a030]" aria-live="polite">
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
          <path d="M6.5 9.5a3 3 0 0 0 4.2 0l2.3-2.3a3 3 0 0 0-4.2-4.2l-.8.8M9.5 6.5a3 3 0 0 0-4.2 0L3 8.8A3 3 0 0 0 7.2 13l.8-.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        {copied ? "Link copied" : "Copy link"}
      </button>
      {canShare && (
        <button type="button" onClick={share} className="font-semibold text-white/80 underline underline-offset-4 hover:text-white">
          Share
        </button>
      )}
    </div>
  );
}
