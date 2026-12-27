"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { roomOf, ticketsLeft, type VenueEvent } from "../../../lib/venue/data";
import { pushFeed, useFeed, type FeedItem, type LiveActivity } from "../../../lib/venue/feed";
import { useVenueSession } from "../../../lib/venue/session";

/**
 * LIVE AT HOLLOWBROOK — a quiet activity ticker, bottom-LEFT since 2026-11-24 (Ed: the Ask
 * widget takes the bottom-right corner). For signed-in editors the Studio pill also sits
 * bottom-left, so the ticker rides above it then (.sp-live in globals.css).
 *
 * Small by default: one line that changes every few seconds. Tap to see the last few, drag the
 * handle to move it, minimise to a dot, or close it. What it shows depends on who's looking:
 *   members → members checking in / on their way / heading out (full name + photo), plus events
 *   everyone → tickets being bought (first name + last initial) and shows starting soon
 * With the sample calendar it is simulated. With the real calendars it shows only to signed-in
 * members, on real data: members' check-ins come from MemberPresenceFeed (Ed, 2026-12-27).
 */

const GOLD = "#d4a030";
const BUYERS = ["Jess M.", "Daniel R.", "Kara P.", "Luis G.", "Megan T.", "Omar S.", "Beth W.", "Chris D.", "Ana V.", "Theo B."];
// A new key: positions saved when it lived bottom-right were measured from the right edge.
const POS_KEY = "sp-feed-pos-left";
/** How you left it (Ed, 2026-10-28): minimised stays minimised on every page until you open it
    again (this browser); closed stays closed for this visit (a new visit brings it back). */
const MODE_KEY = "sp-feed-mode";
const CLOSED_KEY = "sp-feed-closed";
type Pos = { left: number; bottom: number };

const ago = (t: number) => {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86_400);
  return d === 1 ? "yesterday" : `${d} days ago`;
};
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
/** "got 2 tickets to Kind Kamera, Jan 10" / "RSVP'd to Open Mic, Jan 12 (party of 3)": real, from HighLevel. */
const activityText = (a: LiveActivity) =>
  a.kind === "ticket"
    ? `got ${a.seats} ticket${a.seats > 1 ? "s" : ""} to ${a.title}, ${shortDate(a.startISO)}`
    : `RSVP'd to ${a.title}, ${shortDate(a.startISO)}${a.seats > 1 ? ` (party of ${a.seats})` : ""}`;
const until = (d: Date, now: number) => {
  const m = Math.round((d.getTime() - now) / 60_000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;
};

export default function LiveFeed({ events, activity = [] }: { events: VenueEvent[]; activity?: LiveActivity[] }) {
  const { member } = useVenueSession();
  const all = useFeed();
  const feed = all.filter((f) => member || f.audience === "all");
  const [mode, setMode] = useState<"ticker" | "open" | "dot" | "closed">("ticker");
  const [pos, setPos] = useState<Pos | null>(null);
  const [seen, setSeen] = useState(0);
  const drag = useRef<{ x: number; y: number; start: Pos } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  // Remembered position (this browser only).
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(POS_KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore once on mount
      if (p && typeof p.left === "number") setPos(p);
    } catch {}
    // (restore once on mount)
    let saved: string | null = null;
    try {
      saved = sessionStorage.getItem(CLOSED_KEY) ? "closed" : localStorage.getItem(MODE_KEY);
    } catch {}
    if (saved === "closed" || saved === "dot" || saved === "ticker") setMode(saved);
    // Phones, first time: start as a small "Live" dot, so it never sits on top of the page.
    else if (window.matchMedia("(max-width: 640px)").matches) setMode("dot");
  }, []);
  /** Change the mode and remember it (open counts as the ticker; closed lasts this visit). */
  const keep = (m: "ticker" | "open" | "dot" | "closed") => {
    setMode(m);
    try {
      if (m === "closed") sessionStorage.setItem(CLOSED_KEY, "1");
      else localStorage.setItem(MODE_KEY, m === "dot" ? "dot" : "ticker");
    } catch {}
  };

  // Everyone: tickets selling and shows coming up. (Members' comings and goings are pushed by
  // MemberPresenceFeed for real members, or the calendar's "who's here" demo without them.)
  useEffect(() => {
    let n = 0;
    const tick = () => {
      const now = Date.now();
      const pub = events.filter((e) => e.visibility === "public" && !e.ambient);
      const soon = pub.filter((e) => e.start.getTime() > now && e.start.getTime() - now < 36 * 3_600_000);
      const live = pub.filter((e) => e.start.getTime() <= now && e.end.getTime() > now);
      const next = pub.filter((e) => e.start.getTime() > now).sort((a, b) => a.start.getTime() - b.start.getTime());
      // Made-up ticket buyers only ever for SAMPLE events with a price — none now (George,
      // 2026-11-23: nothing public is sold), so this stays quiet unless a price comes back.
      const ticketed = soon.filter((e) => /\$/.test(e.price) && e.sample);
      n++;
      // Real RSVPs and ticket purchases (Ed, 2026-12-27): every other line, cycling through the
      // last week's, each with its real time. Keyed, so one purchase is one line in the list.
      if (activity.length && n % 2 === 0) {
        const a = activity[(n / 2 - 1) % activity.length];
        pushFeed({ audience: "all", kind: "ticket", key: `act:${a.id}`, at: a.at, who: { name: a.who }, text: activityText(a) });
        return;
      }
      // Something to say from the first tick (it used to be mostly ticket sales, and with no
      // prices the ticker sat empty and hidden for 20s+): what's on now, what's next, coming up.
      const on = live[(n - 1) % Math.max(1, live.length)];
      const up = soon[(n - 1) % Math.max(1, soon.length)] ?? next[(n - 1) % Math.max(1, Math.min(next.length, 5))];
      if (ticketed.length && n % 4 === 0) {
        const e = ticketed[Math.floor(Math.random() * ticketed.length)];
        const q = 1 + Math.floor(Math.random() * 3);
        pushFeed({ audience: "all", kind: "ticket", who: { name: BUYERS[Math.floor(Math.random() * BUYERS.length)] }, text: `got ${q} ticket${q > 1 ? "s" : ""} to ${e.title}` });
      } else if (on && (n % 2 === 1 || !up)) {
        pushFeed({ audience: "all", kind: "live", key: `live:${on.id}`, text: `${on.title} is on now in ${roomOf(on.room).name}` });
      } else if (up) {
        // Real sign-ups: the live seat count, said only at 10 or fewer (as the Availability row).
        const realLeft = !up.sample && up.rsvp && up.rsvp.going !== undefined ? Math.max(0, up.rsvp.capacity - up.rsvp.going) : null;
        const left = up.sample || !up.rsvp ? ticketsLeft(up, roomOf(up.room).capacity, new Date(now)) : realLeft !== null && realLeft <= 10 ? realLeft : null;
        const when =
          up.start.getTime() - now < 36 * 3_600_000
            ? `starts in ${until(up.start, now)}`
            : `is next, ${up.start.toLocaleDateString("en-US", up.start.getTime() - now > 6 * 86_400_000 ? { weekday: "short", month: "short", day: "numeric" } : { weekday: "short" })} ${up.start.toLocaleTimeString("en-US", { hour: "numeric", minute: up.start.getMinutes() ? "2-digit" : undefined })}`;
        const unit = up.rsvp?.admission === "rsvp" ? "spots" : "tickets";
        pushFeed({ audience: "all", kind: "soon", key: `soon:${up.id}`, text: `${up.title} ${when}${left === 0 ? " · sold out" : left !== null && left > 0 ? ` · ${left} ${left === 1 ? unit.slice(0, -1) : unit} left` : ""}` });
      }
    };
    const first = window.setTimeout(tick, 1500);
    const t = window.setInterval(tick, 9000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
    };
  }, [events, activity]);

  const unread = Math.max(0, feed.length - seen);
  const latest = feed[0];

  /* Drag by the handle: the box keeps its distance from the bottom-left corner. */
  const onDown = (e: React.PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    drag.current = { x: e.clientX, y: e.clientY, start: { left: r.left, bottom: window.innerHeight - r.bottom } };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const r = box.current?.getBoundingClientRect();
    if (!d || !r) return;
    const left = Math.min(window.innerWidth - r.width - 8, Math.max(8, d.start.left + (e.clientX - d.x)));
    const bottom = Math.min(window.innerHeight - r.height - 8, Math.max(8, d.start.bottom - (e.clientY - d.y)));
    setPos({ left, bottom });
  };
  const onUp = () => {
    if (drag.current && pos) {
      try {
        localStorage.setItem(POS_KEY, JSON.stringify(pos));
      } catch {}
    }
    drag.current = null;
  };

  if (mode === "closed" || !latest) return null;
  const style = pos ? { left: pos.left, bottom: pos.bottom } : undefined;
  // Tucked into the corner, level with the Ask button opposite (Ed, 2026-11-24: on phones it sat
  // higher). Ask is 48px tall at 16/20px; this pill is 40px, so 4px higher to share a centre line.
  const place = pos ? "" : "sp-live left-4 bottom-5 sm:bottom-6 sm:left-5";

  if (mode === "dot") {
    return (
      <button
        type="button"
        onClick={() => (keep("open"), setSeen(feed.length))}
        aria-label={`Live at SoundPlex${unread ? `, ${unread} new` : ""}`}
        className={`vo-pop fixed z-[65] flex h-10 items-center gap-2 rounded-full border border-white/12 bg-[#121212]/95 pl-3 pr-3.5 text-[12px] text-white/70 shadow-xl backdrop-blur ${place}`}
        style={style}
      >
        <LiveDot />
        Live
        {unread > 0 && <span className="rounded-full bg-white/10 px-1.5 tabular-nums text-white/80">{unread}</span>}
      </button>
    );
  }

  return (
    <div
      ref={box}
      role="region"
      aria-label="Live at SoundPlex"
      aria-live="polite"
      className={`vo-pop fixed z-[65] w-[300px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[8px] border border-white/10 bg-[#121212]/95 text-white shadow-2xl backdrop-blur ${place}`}
      style={style}
    >
      {/* Handle: drag to move; the buttons minimise or close. */}
      <div
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        className="flex cursor-grab touch-none select-none items-center gap-2 border-b border-white/[0.06] px-3 py-2 active:cursor-grabbing"
      >
        <LiveDot />
        <span className="flex-1 font-[family-name:var(--font-poppins)] text-[10px] font-medium uppercase tracking-[0.18em] text-white/50">
          Live at SoundPlex
        </span>
        <IconBtn label={mode === "open" ? "Show less" : "Show more"} onClick={() => (keep(mode === "open" ? "ticker" : "open"), setSeen(feed.length))}>
          <path d={mode === "open" ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
        </IconBtn>
        <IconBtn label="Minimise" onClick={() => (keep("dot"), setSeen(feed.length))}>
          <path d="M6 12h12" />
        </IconBtn>
        <IconBtn label="Close" onClick={() => keep("closed")}>
          <path d="M7 7l10 10M17 7 7 17" />
        </IconBtn>
      </div>
      {mode === "open" ? (
        <ul className="vo-scroll max-h-[260px] divide-y divide-white/[0.05] overflow-y-auto">
          {feed.slice(0, 8).map((f) => (
            <Row key={f.id} f={f} />
          ))}
        </ul>
      ) : (
        <div key={latest.id} className="vo-fade">
          <Row f={latest} />
        </div>
      )}
    </div>
  );
}

function Row({ f }: { f: FeedItem }) {
  return (
    <div className="flex items-center gap-2.5 px-3 py-2.5">
      {f.who?.photo ? (
        <Image src={f.who.photo} alt="" width={56} height={56} className="h-7 w-7 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/[0.06]" aria-hidden="true">
          <KindIcon kind={f.kind} />
        </span>
      )}
      <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-white/70">
        {f.who && <span className="font-medium text-white/90">{f.who.name} </span>}
        {f.text}
        {/* No time on "on now" / "is next": they aren't things that happened. */}
        {f.kind !== "soon" && f.kind !== "live" && <span className="block text-[11px] text-white/35">{ago(f.at)}</span>}
      </p>
    </div>
  );
}

function KindIcon({ kind }: { kind: FeedItem["kind"] }) {
  const p =
    kind === "ticket"
      ? "M4 8a2 2 0 0 0 0 4v4h16v-4a2 2 0 0 1 0-4V4H4zM10 4v12"
      : kind === "message"
        ? "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
        : kind === "live"
        ? "M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M5 12a7 7 0 0 1 14 0"
        : "M12 7v5l3 2M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18";
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-white/55" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={p} />
    </svg>
  );
}

function LiveDot() {
  return (
    <span className="relative flex h-2 w-2 shrink-0">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-50" style={{ background: GOLD }} />
      <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: GOLD }} />
    </span>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onClick}
      className="grid h-6 w-6 place-items-center rounded-[4px] text-white/45 transition-colors hover:bg-white/[0.08] hover:text-white"
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}
