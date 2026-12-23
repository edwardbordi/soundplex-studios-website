"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ForwardArrow from "../components/ForwardArrow";
import { MEDIUMS, pieceName, type ArtPiece, type Medium } from "../../lib/gallery/art";

/**
 * The SoundPlex Gallery (Ed, 2026-10-28; honest version 2026-12-23). A hang, not a grid: pieces sit
 * in justified rows at their own proportions, each with a small museum label. Filter by kind of work.
 * A piece opens in a side panel: a big picture (tap for full screen), its name, and one way in:
 * "Ask George about this piece". Nothing is for sale on the site until we have real details.
 *
 * Shareable: the open piece is in the URL hash (/gallery#sybil style, by slug), so a link opens
 * straight to it. Arrow keys step through pieces; Esc closes.
 */
/**
 * The colored wall each piece hangs on (Ed: color, like the sketches, instead of all white). Two
 * tones from the art's own average color, deepened and muted (lib/gallery/art.ts `wall`), dark at
 * the top-left corner to lighter at the bottom-right. Drawings with no color of their own got a
 * hue from the sketch palette (rust, slate, umber, plum, moss, sand).
 */
const wallBg = (p: ArtPiece) => ({
  background: `linear-gradient(135deg, ${p.wall?.[0] ?? "#2a2622"}, ${p.wall?.[1] ?? "#6b6157"})`,
});

/** Target row height (px) for the justified wall; smaller on a phone. */
const ROW_H = 260;
const GAP = 12; // matches gap-3

/** Break pieces into rows that exactly fill `width`.
 *  - A row closes once adding a piece would bring it under the target height. If the row WITHOUT
 *    that last piece is closer to the target (and not over 125% of it), it closes there instead
 *    and the piece starts the next row. That keeps every row near the same height, so one very
 *    wide piece can't make a row tower over the rest (Ed: the Procession row).
 *  - Leftovers form a partial row held back behind "Show more · N more pieces". */
const rowH = (items: ArtPiece[], width: number) => (width - GAP * (items.length - 1)) / items.reduce((s, p) => s + p.width / p.height, 0);

function justify(list: ArtPiece[], width: number) {
  const target = width < 640 ? 190 : ROW_H;
  const rows: { items: ArtPiece[]; h: number; full: boolean }[] = [];
  let cur: ArtPiece[] = [];
  for (const p of list) {
    const next = [...cur, p];
    const h = rowH(next, width);
    if (h > target) {
      cur = next;
      continue;
    }
    const before = cur.length ? rowH(cur, width) : Infinity;
    if (cur.length && before <= target * 1.25 && before - target < target - h) {
      rows.push({ items: cur, h: before, full: true });
      cur = [p];
    } else {
      rows.push({ items: next, h, full: true });
      cur = [];
    }
  }
  // Leftovers always wait behind "Show more" (Ed tried folding them into the row above; it
  // squashed that row, and he preferred the button).
  if (cur.length) rows.push({ items: cur, h: target, full: false });
  return rows;
}

// One shape for every control (Ed): rounded squares, like the site's buttons. Never pills.
// Radio dots and status dots stay round; they're marks, not controls.


export default function Gallery({ pieces, intro }: { pieces: ArtPiece[]; intro?: React.ReactNode }) {
  const [medium, setMedium] = useState<Medium | "all">("all");
  const [open, setOpen] = useState<string | null>(null);

  // The piece marked `spotlight` hangs in the hero, so it's left out of the wall below (Ed: not shown twice).
  const spotlight = pieces.find((p) => p.spotlight) ?? pieces.find((p) => p.featured) ?? null;

  const shown = useMemo(() => {
    const list = pieces.filter((p) => p.slug !== spotlight?.slug && (medium === "all" || p.medium === medium));
    // Featured first; `last` pieces (the big WoodRoom painting) hang at the end.
    return [...list].sort((a, b) => Number(!!a.last) - Number(!!b.last) || Number(!!b.featured) - Number(!!a.featured));
  }, [pieces, medium, spotlight?.slug]);

  const count = (m: Medium | "all") => pieces.filter((p) => m === "all" || p.medium === m).length;
  // The count line includes the hero's piece when it matches the view, so it agrees with the chips.
  const spotIn = !!spotlight && (medium === "all" || spotlight.medium === medium);
  const total = shown.length + (spotIn ? 1 : 0);

  // The wall's measured width drives the justified rows (ResizeObserver; a sensible guess first).
  const wallRef = useRef<HTMLDivElement>(null);
  const [wallW, setWallW] = useState(1104);
  useEffect(() => {
    const el = wallRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWallW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [shown.length]);
  const rows = useMemo(() => justify(shown, wallW), [shown, wallW]);
  // "Show more" reveals the held-back partial row. Any filter change folds it away again.
  const [moreFor, setMoreFor] = useState("");
  const viewKey = medium;
  const more = moreFor === viewKey;
  const setMore = (v: boolean) => setMoreFor(v ? viewKey : "");
  // A filter so narrow there's no full row at all: just show what there is, no button.
  const anyFull = rows.some((r) => r.full);
  const showAll = more || !anyFull;
  const held = showAll ? 0 : rows.filter((r) => !r.full).reduce((n, r) => n + r.items.length, 0);

  // The open piece lives in the URL hash, so a link can open straight to it.
  const show = useCallback((slug: string | null) => {
    setOpen(slug);
    const url = slug ? `#${slug}` : window.location.pathname + window.location.search;
    window.history.replaceState(null, "", url);
  }, []);
  useEffect(() => {
    const fromHash = () => {
      const slug = decodeURIComponent(window.location.hash.slice(1));
      if (slug && pieces.some((p) => p.slug === slug)) setOpen(slug);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [pieces]);

  const index = open ? shown.findIndex((p) => p.slug === open) : -1;
  const current = open ? pieces.find((p) => p.slug === open) ?? null : null;
  const step = (d: 1 | -1) => {
    if (index < 0 || !shown.length) return;
    show(shown[(index + d + shown.length) % shown.length].slug);
  };

  return (
    <div>
      {/* The hero: the page's words on the left, the featured piece on the right. Compact, so
          the wall starts on the first screen. */}
      {/* items-start: the card's top lines up with the eyebrow on the left (Ed), not centered. */}
      <div className="mb-10 grid items-start gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_29rem]">
        <div>{intro}</div>
        {spotlight && <Spotlight piece={spotlight} onOpen={() => show(spotlight.slug)} />}
      </div>

      {/* Toolbar: the kind of work. (Room, price and "available" filters left with the made-up details, Ed 2026-12-23.) */}
      <div className="sticky top-[calc(var(--hdr-now,64px)-1px)] z-30 -mx-6 mb-10 bg-black px-6 py-3 before:absolute before:-top-4 before:bottom-0 before:left-1/2 before:-z-10 before:w-screen before:-translate-x-1/2 before:border-b before:border-white/[0.06] before:bg-black before:content-['']">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex overflow-x-auto rounded-[6px] border border-white/10 bg-white/[0.03] p-1 [scrollbar-width:none]" role="group" aria-label="Kind of work">
            {([{ id: "all", label: "All work" }, ...MEDIUMS] as { id: Medium | "all"; label: string }[]).map((m) => {
              const on = medium === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setMedium(m.id)}
                  className={`relative whitespace-nowrap rounded-[4px] px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[13px] transition-colors ${on ? "bg-[#d4a030] text-black shadow-[0_4px_14px_-4px_rgba(212,160,48,0.6)]" : "text-white/65 hover:text-white"}`}
                >
                  {m.label}
                  <span className={`ml-1.5 tabular-nums ${on ? "text-black/55" : "text-white/35"}`}>{count(m.id)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <p className="mb-8 flex items-center gap-3 font-[family-name:var(--font-poppins)] text-[11.5px] uppercase tracking-[0.18em] text-white/40" aria-live="polite">
        <span className="h-px w-8 bg-[#d4a030]/50" />
        {total} {total === 1 ? "piece" : "pieces"} on the wall
      </p>

      {shown.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-white/15 p-12 text-center">
          <p className="font-[family-name:var(--font-lora)] text-[18px] italic text-white/70">Nothing hanging that matches.</p>
          <button
            type="button"
            onClick={() => setMedium("all")}
            className="card-cta mt-3"
          >
            Show everything
          </button>
        </div>
      ) : (
        // JUSTIFIED ROWS (Ed: "some pics fit nice, some don't"). Every row is exactly the wall's
        // width, every piece at its true proportions, edge to edge: no crop, no leftover bands.
        // Measured, not CSS-guessed: pieces are added to a row until it would be shorter than the
        // target height, then the row is scaled to fill the width exactly. A last row that can't
        // fill is held back behind "Show more" (Ed), so the wall always ends on a full row.
        // Color: each piece's own tone glows under it on hover (its `wall` color).
        <div ref={wallRef}>
          <ul className="grid gap-y-7">
            {rows
              .filter((r) => r.full || showAll)
              .map((r, ri) => (
                <li key={ri} className="flex gap-3">
                  {r.items.map((p, i) => {
                    const w = (p.width / p.height) * r.h;
                    return (
                      <div key={p.slug} className={`min-w-0 ${r.full && i === r.items.length - 1 ? "flex-1" : "shrink-0"}`} style={r.full && i === r.items.length - 1 ? undefined : { width: w }}>
              <button type="button" onClick={() => show(p.slug)} className="group block w-full text-left" aria-label={pieceName(p)}>
                <span
                  className="relative block overflow-hidden rounded-[2px] bg-[#0b0b0b] transition-[box-shadow,transform] duration-500 group-hover:-translate-y-1 group-hover:[box-shadow:0_22px_44px_-14px_var(--glow)]"
                  style={{ height: r.h, ["--glow" as string]: p.wall?.[1] ?? "#d4a030" }}
                >
                  <Image
                    src={`/gallery/${p.slug}.webp`}
                    alt={p.alt}
                    fill
                    sizes={`${Math.round(w * 1.6)}px`}
                    className="object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                  />
                </span>
                {/* The museum label: the name, and the artist when it's confirmed. No prices (Ed, 2026-12-23). */}
                <span className="mt-2.5 block font-[family-name:var(--font-poppins)] text-[14.5px] font-medium leading-snug text-white transition-colors [overflow-wrap:anywhere] group-hover:text-[#e2b34e]">{p.title}</span>
                {p.artist && <span className="mt-0.5 block truncate font-[family-name:var(--font-lora)] text-[13.5px] italic text-white/55">{p.artist}</span>}
              </button>
                      </div>
                    );
                  })}
                </li>
              ))}
          </ul>
          {held > 0 && (
            <div className="mt-10 flex justify-center">
              <button
                type="button"
                onClick={() => setMore(true)}
                className="group inline-flex items-center gap-2 rounded-[4px] border border-white/15 px-5 py-3 font-[family-name:var(--font-poppins)] text-[13.5px] text-white/85 transition-colors hover:border-[#d4a030]/60 hover:text-[#e2b34e]"
              >
                Show more
                <span className="text-white/40">
                  · {held} more {held === 1 ? "piece" : "pieces"}
                </span>
                <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 transition-transform group-hover:translate-y-0.5">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
            </div>
          )}
        </div>
      )}

      {current && <PieceSheet piece={current} onClose={() => show(null)} onStep={step} canStep={shown.length > 1 && index >= 0} />}
    </div>
  );
}

/* ── The spotlight ─────────────────────────────────────────────────────── */

function Spotlight({ piece: p, onOpen }: { piece: ArtPiece; onOpen: () => void }) {
  return (
    // Compact, for the hero's right side: the piece on its own colored wall, the label beside it.
    <section aria-label="Featured piece" className="relative overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0a0a0a]">
      <div className="relative grid grid-cols-[55%_1fr] items-stretch">
        <button type="button" onClick={onOpen} className="group relative grid min-h-[290px] place-items-center overflow-hidden p-5" style={wallBg(p)} aria-label={`Open ${p.title}`}>
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_60%_at_50%_0%,rgba(255,240,215,0.16),transparent_70%)]" />
          <Image
            src={`/gallery/${p.slug}.webp`}
            alt={p.alt}
            width={p.width}
            height={p.height}
            sizes="280px"
            priority
            // Fills the card at its own shape: full width, or 255px tall, whichever comes first.
            style={{ width: `min(100%, ${Math.round(255 * (p.width / p.height))}px)`, height: "auto" }}
            className="relative shadow-[0_14px_24px_-8px_rgba(0,0,0,0.55),0_3px_6px_rgba(0,0,0,0.25)] transition-transform duration-700 group-hover:-translate-y-1"
          />
        </button>
        <div className="flex flex-col p-5">
          <p className="font-[family-name:var(--font-poppins)] text-[10.5px] uppercase tracking-[0.2em] text-[#d4a030]">From our walls</p>
          <h2 className="mt-2.5 font-[family-name:var(--font-poppins)] text-[24px] font-medium leading-tight text-white">{p.title}</h2>
          {p.artist && <p className="mt-1 font-[family-name:var(--font-lora)] text-[15px] italic text-white/65">{p.artist}</p>}
          <p className="mt-3 text-[13px] leading-relaxed text-white/50">Interested in this piece? George can tell you more about it.</p>
          <button
            type="button"
            onClick={onOpen}
            className="group mt-auto inline-flex items-center justify-center gap-2 rounded-[4px] bg-[#d4a030] px-4 py-2.5 font-[family-name:var(--font-poppins)] text-[13px] font-semibold text-black transition-colors hover:bg-[#e2b34e]"
          >
            View this piece <ForwardArrow />
          </button>
        </div>
      </div>
    </section>
  );
}

/* ── The piece, opened ─────────────────────────────────────────────────── */

/** Also used by ShopSpots (the hotspots on room photos), so a painting clicked on a wall opens
 *  the same panel as in the gallery. */
export function PieceSheet({ piece: p, onClose, onStep, canStep }: { piece: ArtPiece; onClose: () => void; onStep: (d: 1 | -1) => void; canStep: boolean }) {
  const [zoom, setZoom] = useState(false);
  const [copied, setCopied] = useState(false);
  const name = pieceName(p);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoom) setZoom(false);
        else onClose();
      }
      if (!zoom && canStep && e.key === "ArrowRight") onStep(1);
      if (!zoom && canStep && e.key === "ArrowLeft") onStep(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [zoom, canStep, onClose, onStep]);

  // Open the Ask box straight into Text George, message already written (AskWidget listens for "sp:ask-about").
  const ask = () => {
    onClose();
    window.dispatchEvent(new CustomEvent("sp:ask-about", { detail: { title: p.title, text: `Hi George, I'm interested in "${name}" from the gallery. Can you tell me more about it?` } }));
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(name);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy the piece's name:", name);
    }
  };

  return (
    <>
      <button type="button" aria-label="Close" onClick={onClose} className="vo-fade fixed inset-0 z-[80] bg-black/70 backdrop-blur-[3px]" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={name}
        className="fixed inset-y-0 right-0 z-[81] flex w-full max-w-[560px] flex-col overflow-y-auto border-l border-white/10 bg-[#0b0b0b] shadow-[-30px_0_80px_-20px_rgba(0,0,0,0.9)] animate-[vo-slide_0.32s_ease-out]"
      >
        {/* Top bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.06] bg-[#0b0b0b]/95 px-5 py-3 backdrop-blur">
          <p className="font-[family-name:var(--font-poppins)] text-[11px] uppercase tracking-[0.18em] text-white/50">The SoundPlex Gallery</p>
          <div className="flex items-center gap-1">
            {canStep && (
              <>
                <IconBtn label="Previous piece" onClick={() => onStep(-1)}>
                  <path d="M15 6l-6 6 6 6" />
                </IconBtn>
                <IconBtn label="Next piece" onClick={() => onStep(1)}>
                  <path d="M9 6l6 6-6 6" />
                </IconBtn>
              </>
            )}
            <IconBtn label="Close" onClick={onClose}>
              <path d="M6 6l12 12M18 6L6 18" />
            </IconBtn>
          </div>
        </div>

        {/* The picture, on a dark wall */}
        <button type="button" onClick={() => setZoom(true)} className="group relative block w-full overflow-hidden px-8 py-10" style={wallBg(p)} aria-label="See it full screen">
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_60%_at_50%_0%,rgba(255,240,215,0.16),transparent_70%)]" />
          <Image
            key={p.slug}
            src={`/gallery/${p.slug}.webp`}
            alt={p.alt}
            width={p.width}
            height={p.height}
            sizes="(min-width: 560px) 480px, 90vw"
            // As big as the panel allows at the piece's own shape (Ed: a wide relief came out
            // tiny): full width, unless that would make it taller than 50vh, then 50vh tall.
            style={{ width: `min(100%, calc(50vh * ${p.width / p.height}))`, height: "auto" }}
            className="vo-fade relative mx-auto block shadow-[0_16px_28px_-10px_rgba(0,0,0,0.5),0_3px_6px_rgba(0,0,0,0.25)]"
          />
          <span className="absolute bottom-3 right-3 rounded-[3px] bg-black/60 px-2.5 py-1 text-[11.5px] text-white/75 opacity-0 backdrop-blur transition-opacity group-hover:opacity-100">
            Full screen
          </span>
        </button>

        <div className="flex-1 px-6 pb-8 pt-6">
          <h2 className="font-[family-name:var(--font-poppins)] text-[24px] font-medium leading-tight text-white">{p.title}</h2>
          {p.artist && <p className="mt-1 font-[family-name:var(--font-lora)] text-[17px] italic text-white/70">{p.artist}</p>}

          <p className="mt-5 border-y border-white/[0.08] py-5 text-[15px] leading-relaxed text-white/70">
            On the walls at SoundPlex. We&apos;re still gathering the details on each piece, so if this one catches your eye, ask George. He can tell you about it and whether it&apos;s available.
          </p>

          <div className="mt-6 grid gap-3">
            <button type="button" onClick={ask} className="evp__btn group justify-center">
              Ask George about this piece <ForwardArrow />
            </button>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 pt-1 text-[13.5px] text-white/55">
              <span>Prefer to call or text? Mention</span>
              <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-[4px] border border-white/15 px-2.5 py-1 font-semibold text-white hover:border-[#d4a030]" aria-live="polite">
                {copied ? "Name copied" : `"${p.title}"`}
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true"><rect x="5" y="5" width="8.5" height="8.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M10.5 3H4a1.5 1.5 0 0 0-1.5 1.5V11" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
              </button>
            </div>
            <div className="flex justify-center pt-1">
              <Link href={`/start?path=collective&from=gallery-${p.slug}`} className="card-cta group inline-flex items-center gap-2">
                See it in person <ForwardArrow />
              </Link>
            </div>
          </div>
        </div>
      </aside>

      {/* Full screen */}
      {zoom && (
        <button type="button" onClick={() => setZoom(false)} aria-label="Close full screen" className="vo-fade fixed inset-0 z-[90] grid cursor-zoom-out place-items-center bg-black/95 p-6">
          <Image src={`/gallery/${p.slug}.webp`} alt={p.alt} width={p.width} height={p.height} sizes="100vw" style={{ width: `min(94vw, calc(92vh * ${p.width / p.height}))`, height: "auto" }} className="block" />
        </button>
      )}
    </>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="grid h-9 w-9 place-items-center rounded-[6px] text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white">
      <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
        {children}
      </svg>
    </button>
  );
}
