"use client";

import { useEffect, useRef, useState } from "react";

export type MenuItem = { label: string; onClick: () => void; danger?: boolean };

/**
 * A row's actions behind one "⋯" button (Ed, 2026-12-23: a line of links, with a bright red Remove,
 * crowded every row). Remove sits last, after a divider, and still asks before it does anything.
 */
export default function RowMenu({ label, items, disabled }: { label: string; items: MenuItem[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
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
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border border-transparent bg-transparent text-[var(--text-secondary)] hover:border-[var(--border)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)] disabled:opacity-50"
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <circle cx="3.5" cy="8" r="1.4" fill="currentColor" />
          <circle cx="8" cy="8" r="1.4" fill="currentColor" />
          <circle cx="12.5" cy="8" r="1.4" fill="currentColor" />
        </svg>
      </button>
      {open && (
        <div className="rz-menu" role="menu" style={{ minWidth: "12.5rem", top: "calc(100% + 4px)" }}>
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
        </div>
      )}
    </div>
  );
}
