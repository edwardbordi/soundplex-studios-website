"use client";

import { useEffect, useRef, useState } from "react";
import Check from "./Check";

/**
 * "Columns": tick which columns a Studio list shows (Ed, 2026-12-27). Branded, never a native
 * select: Studio's own menu (rz-menu) with Studio's checkbox. The choice is kept by the caller.
 */
export default function ColumnPicker<K extends string>({ columns, shown, onToggle }: { columns: { key: K; label: string }[]; shown: Set<K>; onToggle: (k: K) => void }) {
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
  return (
    <div ref={wrap} className="acct-dd" style={{ display: "inline-block", position: "relative" }}>
      <button type="button" className="acct-dd__btn" style={{ width: "auto", height: 34, justifyContent: "flex-start", fontSize: ".85rem" }} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        Columns
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="rz-menu" role="group" aria-label="Columns to show" style={{ minWidth: "12rem", top: "calc(100% + 4px)", right: 0, padding: ".35rem 0" }}>
          {columns.map((c) => (
            <label key={c.key} className="rz-menu__item" style={{ cursor: "pointer" }}>
              <Check checked={shown.has(c.key)} onChange={() => onToggle(c.key)} label={c.label} />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
