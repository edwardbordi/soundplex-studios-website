"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { Announcement } from "../../../lib/announcements/schema";
import ForwardArrow from "../../components/ForwardArrow";
import OutboundArrow from "../../components/OutboundArrow";

/**
 * George's announcements on the members home (Ed, 2026-12-28). Each can be closed; closed ones
 * are remembered on this device (keyed by its short name and dates, so an edited one shows again).
 */
const KEY = "sp-closed-announcements";
const listeners = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
};
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const idOf = (a: Announcement) => `${a.slug}:${a.showFrom}:${a.showUntil}`;

export default function Announcements({ items }: { items: Announcement[] }) {
  const raw = useSyncExternalStore(subscribe, read, () => "ALL");
  if (raw === "ALL") return null; // server render: wait to know what this member closed
  let closed: string[] = [];
  try {
    closed = JSON.parse(raw);
  } catch {
    /* none */
  }
  const shown = items.filter((a) => !closed.includes(idOf(a)));
  if (!shown.length) return null;
  const close = (a: Announcement) => {
    try {
      const keep = items.map(idOf);
      localStorage.setItem(KEY, JSON.stringify([...closed.filter((c) => keep.includes(c)), idOf(a)]));
    } catch {
      /* this visit only */
    }
    listeners.forEach((l) => l());
  };
  return (
    <div className="mb-6 space-y-3">
      {shown.map((a) => {
        const outside = !!a.link && /^https?:\/\//.test(a.link);
        return (
          <section key={idOf(a)} aria-label="Announcement" className="relative flex gap-4 rounded-[8px] rounded-bl-none border border-[#d4a030]/50 bg-[#d4a030]/[0.08] p-5 pr-14">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#d4a030]/20 text-[#d4a030]" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z" />
                <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="text-[11.5px] uppercase tracking-[0.16em] text-(--mx-gold-text)">From George</p>
              <h2 className="mt-1 font-[family-name:var(--font-poppins)] text-[17px] font-medium leading-snug text-(--mx-text)">{a.title}</h2>
              <p className="mt-1 text-[14.5px] leading-relaxed text-(--mx-soft)">{a.message}</p>
              {a.link ? (
                outside ? (
                  <a href={a.link} target="_blank" rel="noopener noreferrer" className="group mt-3 inline-flex items-center text-[14px] font-medium text-(--mx-gold-text) underline decoration-[#d4a030]/40 underline-offset-2 hover:decoration-[#d4a030]">
                    {a.linkLabel || "See the details"}
                    <OutboundArrow />
                  </a>
                ) : (
                  <Link href={a.link} className="group mt-3 inline-flex items-center text-[14px] font-medium text-(--mx-gold-text) underline decoration-[#d4a030]/40 underline-offset-2 hover:decoration-[#d4a030]">
                    {a.linkLabel || "See the details"}
                    <ForwardArrow />
                  </Link>
                )
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => close(a)}
              aria-label={`Close: ${a.title}`}
              title="Close"
              className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full text-(--mx-muted) transition-colors hover:bg-(--mx-hover) hover:text-(--mx-text)"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </section>
        );
      })}
    </div>
  );
}
