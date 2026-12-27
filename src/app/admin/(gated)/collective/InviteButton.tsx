"use client";

import { useEffect, useRef, useState } from "react";

/**
 * "Send invite ▾" (Ed, 2026-12-27): one button with a menu of the two ways to invite. Picking one
 * submits the invite form that way: an email from the site, or an invite link George sends himself.
 * Studio's own button and menu look, never a native select.
 */
export type InviteMode = "email" | "link";

export default function InviteButton({ pending, onPick }: { pending: boolean; onPick: (mode: InviteMode) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const pick = (m: InviteMode) => {
    setOpen(false);
    onPick(m);
  };
  return (
    <div ref={wrap} className="relative inline-block">
      <button type="button" className="rz-btn rz-btn--md rz-btn--primary" disabled={pending} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {pending ? "Working…" : "Send invite"}
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="rz-menu" role="menu" style={{ left: 0, right: "auto", top: "calc(100% + 4px)", minWidth: "17rem" }}>
          <button type="button" role="menuitem" className="rz-menu__item" style={{ flexDirection: "column", alignItems: "flex-start", gap: 2 }} onClick={() => pick("email")}>
            <span style={{ color: "var(--text-primary)" }}>Send invite email</span>
            <span style={{ fontSize: ".75rem", color: "var(--text-muted)" }}>The site emails them a link to set up their account.</span>
          </button>
          <button type="button" role="menuitem" className="rz-menu__item" style={{ flexDirection: "column", alignItems: "flex-start", gap: 2 }} onClick={() => pick("link")}>
            <span style={{ color: "var(--text-primary)" }}>Create invite link</span>
            <span style={{ fontSize: ".75rem", color: "var(--text-muted)" }}>No email. You get their link to text or send yourself.</span>
          </button>
        </div>
      )}
    </div>
  );
}
