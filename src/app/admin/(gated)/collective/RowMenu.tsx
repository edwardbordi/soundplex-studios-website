"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type MenuItem = { label: string; onClick: () => void; danger?: boolean };

/**
 * A row's actions behind one "⋯" button (Ed, 2026-12-23: a line of links, with a bright red Remove,
 * crowded every row). Remove sits last, after a divider, and still asks before it does anything.
 * The menu floats above the page (Ed, 2026-12-27: inside the table it was cut off at the bottom of
 * the list): placed under the button, or above it when there isn't room below.
 */
export default function RowMenu({ label, items, disabled }: { label: string; items: MenuItem[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number; up: boolean; host: Element; vh: number } | null>(null);

  const place = () => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const need = 44 * items.length + 24;
    const up = window.innerHeight - r.bottom < need && r.top > need;
    // Inside Studio's frame (its colors live on .rz-admin), above the table that would clip it.
    setPos({ top: up ? r.top - 4 : r.bottom + 4, right: window.innerWidth - r.right, up, host: box.current?.closest(".rz-admin") ?? document.body, vh: window.innerHeight });
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !menu.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const close = () => setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <div ref={box} className="relative inline-block">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          if (!open) place();
          setOpen((v) => !v);
        }}
        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border border-transparent bg-transparent text-[var(--text-secondary)] hover:border-[var(--border)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)] disabled:opacity-50"
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <circle cx="3.5" cy="8" r="1.4" fill="currentColor" />
          <circle cx="8" cy="8" r="1.4" fill="currentColor" />
          <circle cx="12.5" cy="8" r="1.4" fill="currentColor" />
        </svg>
      </button>
      {open && pos && createPortal(
        <div
          ref={menu}
          className="rz-menu"
          role="menu"
          style={{ position: "fixed", minWidth: "12.5rem", right: pos.right, left: "auto", zIndex: 1000, ...(pos.up ? { bottom: pos.vh - pos.top, top: "auto" } : { top: pos.top, bottom: "auto" }) }}
        >
          {items.map((it, i) => (
            <div key={it.label}>
              {it.danger && i > 0 && <div className="rz-menu__sep" role="separator" />}
              <button
                type="button"
                role="menuitem"
                className="rz-menu__item"
                style={it.danger ? { color: "var(--status-down)" } : undefined}
                onClick={() => {
                  setOpen(false);
                  it.onClick();
                }}
              >
                {it.label}
              </button>
            </div>
          ))}
        </div>,
        pos.host,
      )}
    </div>
  );
}
