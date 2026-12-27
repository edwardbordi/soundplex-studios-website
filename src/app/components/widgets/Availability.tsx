"use client";

import { useGoing } from "../../../lib/members/rsvps";

/**
 * How full a production date is, said the way that helps it sell (Ed, 2026-12-27). Uses the same
 * live seat count as the sold-out check:
 *   - fewer than 10 going: "Tickets available" (no count: a small number makes it look empty)
 *   - 10 or more going:    "24 going"
 *   - 10 or fewer left:    "Only 6 spots left", highlighted
 *   - full:                "Sold out" (or "Full" for a free RSVP)
 */
export const SHOW_GOING_FROM = 10;
export const FEW_LEFT = 10;

export function availabilityText(going: number | undefined, capacity: number, ticket: boolean): { text: string; tone: "plain" | "hot" | "out" } {
  const left = going === undefined ? undefined : capacity - going;
  if (left !== undefined && left <= 0) return { text: ticket ? "Sold out" : "Full", tone: "out" };
  if (left !== undefined && left <= FEW_LEFT) return { text: `Only ${left} ${left === 1 ? "spot" : "spots"} left`, tone: "hot" };
  if (going !== undefined && going >= SHOW_GOING_FROM) return { text: `${going} going`, tone: "plain" };
  return { text: ticket ? "Tickets available" : "Spots available", tone: "plain" };
}

export default function Availability({ e, className = "" }: { e: { rsvp?: { key: string; admission: string; capacity: number; going?: number } }; className?: string }) {
  const going = useGoing(e);
  if (!e.rsvp) return null;
  const a = availabilityText(going, e.rsvp.capacity, e.rsvp.admission === "ticket");
  return (
    <span className={`${a.tone === "hot" ? "font-semibold text-[#d4a030]" : a.tone === "out" ? "text-white/55" : ""} ${className}`.trim()} aria-live="polite">
      {a.text}
    </span>
  );
}
