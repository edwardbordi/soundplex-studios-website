import type { ReactNode } from "react";
import { HELP, NAV, SETTINGS } from "../MemberShell";

/**
 * The drawn screens in Help articles (Ed, 2026-12-25): small pictures of the real screens, in the
 * members area's own look, so an article can show where things are. Drawn, not screenshots, so
 * they never go stale or show another member's details. Keep each one in step with its screen.
 */
const Frame = ({ children }: { children: ReactNode }) => (
  <div className="overflow-hidden rounded-[8px] border border-(--mx-line-strong) bg-(--mx-bg,#0b0b0b) p-4 sm:p-5" aria-hidden="true">
    {children}
  </div>
);
const Dot = ({ c = "#d4a030" }: { c?: string }) => <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c }} />;
const Face = ({ l, size = 26 }: { l: string; size?: number }) => (
  <span className="grid shrink-0 place-items-center rounded-full bg-[#3a3127] text-[11px] font-medium text-[#e2b34e] ring-2 ring-[#d4a030]" style={{ width: size, height: size }}>
    {l}
  </span>
);
/** The real site's chevron (the Check in button and dropdowns), not a text arrow. */
const Chevron = () => (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9l6 6 6-6" />
  </svg>
);
const card = "rounded-[7px] border border-(--mx-line) bg-(--mx-field) p-3";

const Ico = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

/** The side menu, with the real items and icons (from MemberShell). */
function Menu() {
  return (
    <Frame>
      <div className="flex gap-4">
        <div className="w-44 shrink-0 space-y-0.5 text-[13px]">
          {NAV.map((n, i) => (
            <div key={n.href} className={`relative flex items-center gap-2.5 rounded-[6px] px-3 py-1.5 ${i === 0 ? "bg-(--mx-hover) font-medium text-(--mx-text)" : "text-(--mx-muted)"}`}>
              {i === 0 && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-(--mx-gold)" />}
              <span className={i === 0 ? "text-(--mx-gold-text)" : ""}>
                <Ico d={n.d} />
              </span>
              {n.label}
            </div>
          ))}
          <div className="mt-2 border-t border-(--mx-line) pt-2 text-(--mx-muted)">
            {[HELP, SETTINGS].map((n) => (
              <div key={n.href} className="flex items-center gap-2.5 px-3 py-1.5">
                <Ico d={n.d} />
                {n.label}
              </div>
            ))}
          </div>
        </div>
        <div className="hidden min-w-0 flex-1 space-y-2 sm:block">
          <div className="h-3 w-32 rounded bg-(--mx-line-strong)" />
          <div className="h-16 rounded-[6px] border border-(--mx-line) bg-(--mx-field)" />
          <div className="grid grid-cols-3 gap-2">
            <div className="h-12 rounded-[6px] border border-(--mx-line) bg-(--mx-field)" />
            <div className="h-12 rounded-[6px] border border-(--mx-line) bg-(--mx-field)" />
            <div className="h-12 rounded-[6px] border border-(--mx-line) bg-(--mx-field)" />
          </div>
        </div>
      </div>
    </Frame>
  );
}

function CheckIn() {
  return (
    <Frame>
      <div className="flex items-start justify-end gap-3">
        <div className="relative">
          <div className="inline-flex items-center gap-2.5 rounded-[6px] border border-[#d4a030] px-3.5 py-1.5 text-[13px] font-medium text-(--mx-gold-text)">Check in <Chevron /></div>
          <div className="mt-2 w-48 rounded-[8px] border border-(--mx-line-strong) bg-(--mx-pop) py-1 text-[13px]">
            {["WoodRoom", "Studio A", "SoundLounge"].map((r, i) => (
              <div key={r} className={`flex items-center gap-2 px-3 py-1.5 ${i === 0 ? "bg-(--mx-hover)" : ""}`}>
                <Dot c="#4cc773" /> {r}
              </div>
            ))}
            <div className="mt-1 border-t border-(--mx-line) px-3 pt-2 pb-1 text-(--mx-muted)">I’m on my way</div>
          </div>
        </div>
        <Face l="E" size={30} />
      </div>
    </Frame>
  );
}

function Stages() {
  const opts = [
    ["Sent", "#8a8172"],
    ["Connected", "#a08a57"],
    ["Talking", "#c19a45"],
    ["Closed", "#d4a030"],
  ] as const;
  return (
    <Frame>
      <div className="flex flex-wrap items-start gap-3">
        <span className="pt-1.5 text-[11px] uppercase tracking-[0.16em] text-(--mx-faint)">Stage</span>
        <div>
          <div className="inline-flex items-center gap-2 rounded-[6px] border border-(--mx-line-strong) bg-(--mx-field) px-3 py-1.5 text-[13px]">
            <Dot c="#a08a57" /> Connected <span className="text-(--mx-muted)"><Chevron /></span>
          </div>
          <div className="mt-1.5 w-44 rounded-[8px] border border-(--mx-line-strong) bg-(--mx-pop) py-1 text-[13px]">
            {opts.map(([t, c]) => (
              <div key={t} className={`flex items-center gap-2 px-3 py-1.5 ${t === "Connected" ? "bg-(--mx-hover)" : ""}`}>
                <Dot c={c} /> <span className="flex-1">{t}</span>
                {t === "Connected" && (
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-(--mx-gold-text)" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5 10 17.5 19 7.5" />
                  </svg>
                )}
              </div>
            ))}
            <div className="mt-1 flex items-center gap-2 border-t border-(--mx-line) px-3 pt-2 pb-1">
              <Dot c="#555" /> Not a fit
            </div>
          </div>
        </div>
        <span className="pt-1.5 text-[13px] text-(--mx-muted)">Next: set up a conversation, then mark it Talking.</span>
      </div>
    </Frame>
  );
}

function Pipeline() {
  const cols = [
    ["Sent", "#5a5146", [["Acme Roofing", "reach out"]]],
    ["Connected", "#7a6a45", [["Bloom Bakery", ""]]],
    ["Talking", "#a7853a", [["Shore Fitness", ""]]],
    ["Closed", "#d4a030", [["Corner Café", "fee due"]]],
  ] as const;
  return (
    <Frame>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cols.map(([t, c, cards]) => (
          <div key={t} className="overflow-hidden rounded-[7px] border border-(--mx-line) bg-(--mx-panel)">
            <div className="h-[3px]" style={{ background: c }} />
            <div className="px-2.5 pt-2 text-[10.5px] uppercase tracking-[0.14em] text-(--mx-faint)">{t}</div>
            <div className="space-y-1.5 p-2">
              {cards.map(([n, tag]) => (
                <div key={n} className={`${card} relative p-2.5`}>
                  {tag && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-(--mx-gold)" />}
                  <div className="text-[12.5px] font-medium">{n}</div>
                  {tag && <div className="mt-1.5 inline-block rounded-full bg-(--mx-gold)/15 px-1.5 text-[10.5px] text-(--mx-gold-text)">{tag}</div>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function Terms() {
  return (
    <Frame>
      <div className="max-w-md rounded-[7px] border border-(--mx-gold)/50 bg-(--mx-gold)/10 p-3.5">
        <div className="flex items-center gap-3">
          <Face l="E" size={32} />
          <div>
            <div className="text-[14px] font-medium">Ed Bordi</div>
            <div className="text-[12px] text-(--mx-muted)">Web Developer · Realiiz</div>
          </div>
        </div>
        <p className="mt-3 text-[13px] text-(--mx-soft)">
          <span className="text-(--mx-faint)">Their referral terms: </span>A flat $500 referral fee on every referral that closes.
        </p>
      </div>
    </Frame>
  );
}

function AskCard() {
  return (
    <Frame>
      <div className={`${card} flex flex-wrap items-start gap-3 p-3.5`}>
        <Face l="M" size={32} />
        <div className="min-w-0 flex-1">
          <div className="text-[11.5px] text-(--mx-muted)">Maria · Producer, Lopez Media · Dec 24</div>
          <div className="mt-1 text-[14px]">Looking for a videographer for a short promo shoot in January.</div>
          <div className="mt-1.5 inline-block rounded-full bg-(--mx-gold)/15 px-2 text-[11px] text-(--mx-gold-text)">No referrals yet</div>
        </div>
        <div className="flex gap-1.5 text-[12px]">
          <span className="rounded-[4px] border border-(--mx-line-strong) px-2.5 py-1.5 text-(--mx-soft)">I can help</span>
          <span className="rounded-[4px] bg-(--mx-gold) px-2.5 py-1.5 font-medium text-[#141414]">Refer someone</span>
        </div>
      </div>
    </Frame>
  );
}

const FIGURES: Record<string, () => ReactNode> = { menu: Menu, checkin: CheckIn, stages: Stages, pipeline: Pipeline, terms: Terms, ask: AskCard };

export default function Figure({ id, caption }: { id: string; caption: string }) {
  const F = FIGURES[id];
  if (!F) return null;
  return (
    <figure className="my-1">
      <F />
      {caption && <figcaption className="mt-2 text-[13px] text-(--mx-faint)">{caption}</figcaption>}
    </figure>
  );
}
