"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Long text on a member card, cut at three lines with "…" and a "Read more" link (Ed, 2026-12-27:
 * long profiles took over the directory). Tapping it opens the full text in place; "Show less"
 * folds it back. The link only appears when the text is actually cut. The full profile page always
 * shows everything.
 */
export default function ClampText({ text, lines = 3, className = "" }: { text: string; lines?: number; className?: string }) {
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      if (!open) setCut(el.scrollHeight > el.clientHeight + 1);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, open]);

  return (
    <>
      <p ref={ref} className={className} style={open ? undefined : { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lines, overflow: "hidden" }}>
        {text}
      </p>
      {(cut || open) && (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-1 text-[13px] text-(--mx-gold-text) hover:underline">
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </>
  );
}
