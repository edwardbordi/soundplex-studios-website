"use client";

import { useState } from "react";
import { MAX_SERVICES } from "../../lib/members/full-profile";

/**
 * Services as chips in one field (ported from the Realiiz partner area, Ed 2026-12-22): type a
 * service and press Enter (or a comma) to add it; × removes one; common ones are offered as one-tap
 * suggestions. Up to 12. Members filter the directory by these.
 * Drag a chip to reorder (mouse or finger), or focus it and use the arrow keys (Ed, 2026-12-22): the
 * order is the order they show in, and the card shows the first six.
 */
const SUGGEST = [
  // Each word capitalized and no dashes, as the profile guide asks (Ed, 2026-12-27).
  "Music Production",
  "Mixing and Mastering",
  "Recording",
  "Songwriting",
  "Podcasting",
  "Podcast Editing",
  "Video Production",
  "Photography",
  "Voiceover",
  "Live Performance",
  "Graphic Design",
  "Social Media",
  "Coaching",
  "Event Hosting",
];

export default function ServiceInput({ id, value, onChange }: { id: string; value: string[]; onChange: (next: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const has = (s: string) => value.some((v) => v.toLowerCase() === s.trim().toLowerCase());
  const add = (raw: string) => {
    const s = raw.replace(/,+$/, "").trim().slice(0, 40);
    if (s && !has(s) && value.length < MAX_SERVICES) onChange([...value, s]);
    setDraft("");
  };
  const remove = (s: string) => onChange(value.filter((v) => v !== s));
  const [drag, setDrag] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= value.length) return;
    const next = [...value];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    onChange(next);
  };
  const left = SUGGEST.filter((s) => !has(s));

  return (
    <div className="normal-case tracking-normal">
      <div className="flex min-h-[3rem] flex-wrap items-center gap-1.5 rounded-[4px] border border-(--mx-line-strong) bg-(--mx-field) px-2.5 py-2 focus-within:border-(--mx-gold)">
        {value.map((s, i) => (
          <span
            key={s}
            data-i={i}
            tabIndex={0}
            title="Drag to reorder"
            aria-label={`${s}, ${i + 1} of ${value.length}. Use the left and right arrow keys to move it.`}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest("button")) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag(i);
            }}
            onPointerMove={(e) => {
              if (drag === null) return;
              const over = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-i]");
              const to = over ? Number(over.dataset.i) : NaN;
              if (Number.isInteger(to) && to !== drag) {
                move(drag, to);
                setDrag(to);
              }
            }}
            onPointerUp={() => setDrag(null)}
            onPointerCancel={() => setDrag(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                move(i, e.key === "ArrowLeft" ? i - 1 : i + 1);
              }
            }}
            style={{ touchAction: "none" }}
            className={`inline-flex cursor-grab select-none items-center gap-1.5 rounded-[4px] border py-1 pl-2 pr-1 text-[13px] leading-tight text-(--mx-text) outline-none focus-visible:border-(--mx-gold) ${drag === i ? "cursor-grabbing border-(--mx-gold) bg-[#d4a030]/25" : "border-[#d4a030]/40 bg-[#d4a030]/10"}`}
          >
            {s}
            <button type="button" onClick={() => remove(s)} aria-label={`Remove ${s}`} className="grid h-4 w-4 place-items-center rounded-[3px] text-(--mx-muted) hover:bg-(--mx-hover) hover:text-(--mx-text)">
              ×
            </button>
          </span>
        ))}
        {value.length < MAX_SERVICES && (
          <input
            id={id}
            value={draft}
            onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setDraft(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(draft);
              } else if (e.key === "Backspace" && !draft && value.length) remove(value[value.length - 1]);
            }}
            onBlur={() => draft.trim() && add(draft)}
            placeholder={value.length ? "Add another…" : "Type a service and press Enter"}
            className="min-w-[10rem] flex-1 bg-transparent px-1 py-1 text-[15px] text-(--mx-text) outline-none placeholder:text-(--mx-faint)"
          />
        )}
      </div>
      {value.length > 1 && <p className="mt-1.5 text-[12.5px] text-(--mx-faint)">Drag to put them in order. Your card shows the first six.</p>}
      {left.length > 0 && value.length < MAX_SERVICES && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {left.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded-[4px] border border-dashed border-(--mx-line-strong) px-2 py-1 text-[12.5px] leading-tight text-(--mx-muted) transition-colors hover:border-[#d4a030]/60 hover:text-(--mx-text)">
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
