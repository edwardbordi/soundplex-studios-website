"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Studio's branded dropdown (never a native <select>), the same markup and classes as the
 * package's own (acct-dd + rz-menu, styled by Studio), for this site's own Studio screens.
 */
export default function Dropdown<T extends string>({ value, options, onChange, label, align = "left" }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const current = options.find((o) => o.value === value);
  return (
    <div ref={wrap} className={`acct-dd${align === "right" ? " acct-dd--right" : ""}`} style={{ display: "inline-block" }}>
      <button type="button" className="acct-dd__btn" style={{ width: "auto", height: 34, justifyContent: "flex-start", fontSize: ".85rem" }} aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen((v) => !v)}>
        {current?.label ?? value}
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="rz-menu acct-dd__menu" role="listbox" aria-label={label}>
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              className="rz-menu__item acct-dd__item"
              onClick={() => {
                setOpen(false);
                if (o.value !== value) onChange(o.value);
              }}
            >
              <span className="acct-dd__check" aria-hidden="true">
                {o.value === value ? "✓" : ""}
              </span>
              <span className="acct-dd__text">
                <span>{o.label}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
