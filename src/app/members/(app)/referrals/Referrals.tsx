"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  closeAsk,
  DEFAULT_SETTINGS,
  loadAsks,
  loadNotices,
  loadSettings,
  makeReferral,
  markFeePaid,
  markNoticesRead,
  money,
  myReferrals,
  postAsk,
  reopenAsk,
  editAsk,
  markAsksSeen,
  newAsksCount,
  ASK_DAYS,
  referralTargets,
  refreshNudges,
  saveSettings,
  setStage,
  setValue,
  stageLabel,
  suggest,
  thankReferral,
  topConnectors,
  type Ask,
  type BoardAsk,
  type Connector,
  type Notice,
  type Referral,
  type ReferralSettings,
  type RefKind,
  type Stage,
  type Target,
  type ValueVisibility,
} from "../../../../lib/members/referrals";
import { startConversation } from "../../../../lib/members/messages";
import { Avatar } from "../MemberShell";
import { EYEBROW, Em, PANEL, PageHead, useNow } from "../shared";

/**
 * Referrals (Ed, 2026-12-25). Five tabs: Overview (updates, your numbers, Top connectors),
 * Received (move each one along, record the value, mark the fee paid, say thanks), Sent (watch
 * them move), Asks (members asking for someone; answer with a referral) and Settings (taking
 * part, your referral terms, who sees a deal value, Top connectors). All private: each referral
 * is seen only by its two members, and nothing here reaches the public site.
 */
export type RefTab = "overview" | "received" | "sent" | "asks" | "settings";
const TABS: { id: RefTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "received", label: "Received" },
  { id: "sent", label: "Sent" },
  { id: "asks", label: "Asks" },
  { id: "settings", label: "Settings" },
];

const field =
  "w-full rounded-[4px] border border-(--mx-line-strong) bg-(--mx-field) px-3.5 py-3 text-[15px] text-(--mx-text) outline-none transition-colors placeholder:text-(--mx-faint) focus:border-[#d4a030]";
const label = "block text-[12px] uppercase tracking-[0.16em] text-(--mx-muted)";
const btnGold = "inline-flex items-center justify-center gap-2 rounded-[4px] bg-(--mx-gold) px-4 py-2.5 text-[14.5px] font-medium text-[#141414] disabled:opacity-50";
const btnLine =
  "inline-flex items-center justify-center gap-2 rounded-[4px] border border-(--mx-line-strong) px-4 py-2 text-[14px] text-(--mx-soft) hover:border-(--mx-gold) hover:text-(--mx-text) disabled:opacity-50";
const fullName = (f: string, l: string) => [f, l].filter(Boolean).join(" ");
const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
};

export default function Referrals({ meId, tab, to, ask, me }: { meId: string; tab: RefTab; to: string | null; ask?: string | null; me: Me }) {
  // On a phone the tabs scroll sideways: keep the current one in view (Ed, 2026-12-27: Settings was cut off).
  const tabsNav = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = tabsNav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && tabsNav.current && tabsNav.current.scrollWidth > tabsNav.current.clientWidth) el.scrollIntoView({ inline: "center", block: "nearest" });
  }, [tab]);
  const router = useRouter();
  const [refs, setRefs] = useState<Referral[] | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [settings, setSettings] = useState<ReferralSettings | null>(null);
  const [making, setMaking] = useState<{ to?: string | null; ask?: { id: string; body: string } | null } | null>(to ? { to } : null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  // From a profile's "Refer someone" on an ask: open the form answering that ask.
  useEffect(() => {
    if (!ask || !to) return;
    let live = true;
    loadAsks().then((b) => {
      const a = b.open.find((x) => x.id === ask);
      if (live && a) setMaking({ to, ask: { id: a.id, body: a.body } });
    });
    return () => {
      live = false;
    };
  }, [ask, to]);
  // New asks since you last looked at the board: a count on the Asks tab.
  const [newAsks, setNewAsks] = useState(0);
  useEffect(() => {
    let live = true;
    if (tab !== "asks") newAsksCount().then((n) => live && setNewAsks(n));
    return () => {
      live = false;
    };
  }, [tab]);

  const reload = useCallback(async () => {
    const [r, n] = await Promise.all([myReferrals(), loadNotices()]);
    setRefs(r ?? []);
    setNotices(n);
  }, []);

  useEffect(() => {
    (async () => {
      await refreshNudges();
      await reload();
      setSettings((await loadSettings()) ?? DEFAULT_SETTINGS);
    })();
  }, [reload]);

  // Seen on the Overview: the updates count as read (the menu badge clears).
  useEffect(() => {
    if (tab === "overview" && notices.some((n) => !n.read_at)) {
      const t = window.setTimeout(() => void markNoticesRead(), 1500);
      return () => window.clearTimeout(t);
    }
  }, [tab, notices]);

  const flash = (ok: boolean, text: string) => {
    setToast({ ok, text });
    window.setTimeout(() => setToast(null), 4000);
  };

  const received = (refs ?? []).filter((r) => r.direction === "received");
  const sent = (refs ?? []).filter((r) => r.direction === "given");
  const canGive = !settings || settings.mode === "all" || settings.mode === "give";

  return (
    <>
      <PageHead
        eyebrow="Referrals"
        title={
          <>
            Your <Em>referrals.</Em>
          </>
        }
        sub="Send business to other members, see what happens next, and keep track of what comes back. Private to the two of you."
        right={
          <div className="flex items-center gap-4">
            <Link href="/members/help#referrals" className="text-[14px] text-(--mx-muted) underline-offset-2 hover:text-(--mx-text) hover:underline">
              How referrals work
            </Link>
            {canGive && (
              <button type="button" className={btnGold} onClick={() => setMaking({})}>
                Make a referral
              </button>
            )}
          </div>
        }
      />

      <nav ref={tabsNav} className="mb-8 flex gap-0.5 overflow-x-auto border-b border-(--mx-line) [scrollbar-width:none] sm:gap-1" aria-label="Referrals">
        {TABS.map((t) => {
          const on = t.id === tab;
          const count = t.id === "received" ? received.filter((r) => r.stage === "made").length : t.id === "asks" && tab !== "asks" ? newAsks : 0;
          return (
            <Link
              key={t.id}
              href={`/members/referrals?tab=${t.id}`}
              scroll={false}
              aria-current={on ? "page" : undefined}
              className={`-mb-px flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-2.5 py-2.5 outline-none text-[14.5px] transition-colors sm:px-4 ${on ? "border-(--mx-gold) font-medium text-(--mx-text)" : "border-transparent text-(--mx-muted) hover:text-(--mx-text)"}`}
            >
              {t.label}
              {count > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-(--mx-gold) px-1.5 text-[11px] font-bold text-[#141414]">{count}</span>}
            </Link>
          );
        })}
      </nav>

      {refs === null ? (
        <div className="h-64" aria-hidden="true" />
      ) : tab === "overview" ? (
        <Overview refs={refs} notices={notices} settings={settings} onMake={() => setMaking({})} canGive={canGive} />
      ) : tab === "received" ? (
        <List refs={received} empty="Nothing sent your way yet. When a member sends you a referral, it shows here." onChange={reload} flash={flash} />
      ) : tab === "sent" ? (
        <List refs={sent} empty="You haven’t sent a referral yet. Press Make a referral to send your first." onChange={reload} flash={flash} />
      ) : tab === "asks" ? (
        <Asks meId={meId} me={me} canGive={canGive} onAnswer={(a) => setMaking({ to: a.member_id, ask: { id: a.id, body: a.body } })} flash={flash} />
      ) : !settings ? (
        <div className="h-64" aria-hidden="true" />
      ) : (
        <SettingsTab
          initial={settings}
          me={me}
          onSaved={(s) => {
            setSettings(s);
            flash(true, "Saved.");
          }}
          flash={flash}
        />
      )}

      {making && (
        <MakeReferral
          preset={making}
          onClose={() => setMaking(null)}
          onSent={async () => {
            setMaking(null);
            flash(true, "Referral sent. You’ll see each step here as it moves.");
            await reload();
            if (tab !== "sent") router.push("/members/referrals?tab=sent", { scroll: false });
          }}
        />
      )}

      {toast && (
        <div role="status" className={`fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-[6px] border px-4 py-3 text-[14px] shadow-lg md:bottom-8 ${toast.ok ? "border-(--mx-gold)/50 bg-(--mx-pop) text-(--mx-text)" : "border-red-500/50 bg-(--mx-pop) text-red-300"}`}>
          {toast.text}
        </div>
      )}
    </>
  );
}

// ── Overview ─────────────────────────────────────────────────────────────────────────────
// Scorecards in the Visibility Tracker's style, a "needs you" strip, the activity timeline with an
// icon per kind of update, your terms, and Top connectors (Ed, 2026-12-25, idea 1).

/** A number that counts up when the page opens (none for people who ask for less motion). */
function CountUp({ to, format = (n: number) => String(n) }: { to: number; format?: (n: number) => string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still || to === 0) {
      const t = window.setTimeout(() => setN(to), 0);
      return () => window.clearTimeout(t);
    }
    let raf = 0;
    const start = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 700);
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{format(n)}</>;
}

/** Six small bars, one per month (oldest first); the last is this month, in gold. */
function Spark({ values }: { values: number[] }) {
  const peak = Math.max(1, ...values);
  return (
    <div className="mt-4 flex h-6 items-end gap-[3px]" aria-hidden="true">
      {values.map((v, i) => (
        <span key={i} className={`flex-1 rounded-[1px] ${i === values.length - 1 && v > 0 ? "bg-(--mx-gold)" : "bg-(--mx-line-strong)"}`} style={{ height: `${Math.max(14, (v / peak) * 100)}%` }} />
      ))}
    </div>
  );
}

const months6 = (dates: string[]) => {
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    return dates.filter((iso) => {
      const x = new Date(iso);
      return x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth();
    }).length;
  });
};

/** "$500" out of "A flat $500 referral fee…", for adding up fees owed; null for percentages and own words. */
const flatFee = (terms: string | null) => {
  const m = terms?.match(/^A flat \$([\d,]+(?:\.\d+)?)/);
  return m ? Math.round(parseFloat(m[1].replace(/,/g, "")) * 100) : null;
};
const feeDue = (r: Referral) => r.stage === "closed" && !r.fee_paid_at && !!r.terms && !/^No referral fee/.test(r.terms);

/** The terms as members see them, from your settings. */
function termsText(s: ReferralSettings | null): string | null {
  if (!s) return null;
  const amt = s.terms_amount == null ? "0" : s.terms_amount % 1 ? s.terms_amount.toFixed(2) : s.terms_amount.toLocaleString("en-US");
  const extra = s.terms_note?.trim() ? ` ${s.terms_note.trim()}` : "";
  switch (s.terms_kind) {
    case "free":
      return `No referral fee. Referrals are goodwill.${extra}`;
    case "flat":
      return `A flat $${amt} referral fee on every referral that closes.${extra}`;
    case "percent":
      return `A ${amt}% referral fee on referrals that close.${extra}`;
    case "custom":
      return s.terms_note?.trim() || null;
    default:
      return null;
  }
}

const NOTICE_ICON: Record<string, { d: string; gold?: boolean }> = {
  made: { d: "M17 7 7 17M7 8v9h9" },
  connected: { d: "M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-.5.5M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l.5-.5" },
  talking: { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" },
  closed: { d: "M5 12.5 10 17.5 19 7.5", gold: true },
  closed_self: { d: "M5 12.5 10 17.5 19 7.5", gold: true },
  paid: { d: "M12 3v18M16.5 7.5C16 6 14.3 5 12 5c-2.8 0-4.5 1.4-4.5 3.3 0 4.4 9 2.5 9 7 0 1.9-1.8 3.4-4.5 3.4-2.4 0-4.2-1-4.7-2.7", gold: true },
  thanks: { d: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z", gold: true },
  not_fit: { d: "M6 6l12 12M18 6 6 18" },
  nudge: { d: "M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0" },
};

function Overview({ refs, notices, settings, onMake, canGive }: { refs: Referral[]; notices: Notice[]; settings: ReferralSettings | null; onMake: () => void; canGive: boolean }) {
  const [top, setTop] = useState<Connector[] | null>(null);
  useEffect(() => void topConnectors().then(setTop), []);
  const given = refs.filter((r) => r.direction === "given");
  const got = refs.filter((r) => r.direction === "received");
  const closedGiven = given.filter((r) => r.stage === "closed").length;
  const closedGot = got.filter((r) => r.stage === "closed").length;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const due = got.filter(feeDue);
  const dueFlat = due.map((r) => flatFee(r.terms));
  const dueSum = dueFlat.every((x) => x != null) ? dueFlat.reduce<number>((a, x) => a + (x ?? 0), 0) : null;
  const waiting = got.filter((r) => r.stage === "made");
  const yourValue = got.filter((r) => r.stage === "closed" && r.value_cents).reduce((a, r) => a + (r.value_cents ?? 0), 0);
  const terms = termsText(settings);

  // One line per update: the same step twice in a row (moved off and back) shows once.
  const feed = notices.filter((n, i) => i === 0 || !(n.body === notices[i - 1].body && n.referral_id === notices[i - 1].referral_id));

  const cards = [
    { k: "Sent", v: given.length, sub: `${closedGiven} closed`, spark: months6(given.map((r) => r.created_at)) },
    { k: "Received", v: got.length, sub: `${got.filter((r) => r.created_at >= monthStart).length} this month`, spark: months6(got.map((r) => r.created_at)) },
    { k: "Close rate", v: got.length ? Math.round((closedGot / got.length) * 100) : 0, pct: true, sub: got.length ? `${closedGot} of ${got.length} received` : "Nothing received yet", spark: months6(got.filter((r) => r.closed_at).map((r) => r.closed_at as string)) },
    {
      k: "Fees you owe",
      v: dueSum ?? due.length,
      money: dueSum != null,
      sub: due.length ? `${due.length} not marked paid` : "All paid up",
      spark: null,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.k} className={`${PANEL} p-5`}>
            <p className={EYEBROW}>{c.k}</p>
            <p className="mt-3 font-[family-name:var(--font-poppins)] text-[32px] font-medium leading-none tracking-tight">
              <CountUp to={c.v} format={(n) => (c.money ? money(n) : c.pct ? `${n}%` : String(n))} />
            </p>
            <p className="mt-2 text-[13px] text-(--mx-muted)">{c.sub}</p>
            {c.spark ? <Spark values={c.spark} /> : <div className="mt-4 h-6" aria-hidden="true" />}
          </div>
        ))}
      </div>

      {/* What needs you: referrals to reach out on, fees to mark paid. */}
      {(waiting.length > 0 || due.length > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded-[8px] rounded-bl-none border border-(--mx-gold)/40 bg-(--mx-gold)/10 px-4 py-3">
          <span className="mx-bell-ring inline-flex shrink-0">
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-(--mx-gold-text)" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={NOTICE_ICON.nudge.d} />
            </svg>
          </span>
          <p className="min-w-0 flex-1 text-[14.5px]">
            {[
              waiting.length ? `${waiting.length} referral${waiting.length === 1 ? " is" : "s are"} waiting for you to mark ${waiting.length === 1 ? "it" : "them"} Connected` : null,
              due.length ? `${due.length} referral fee${due.length === 1 ? "" : "s"} to mark paid` : null,
            ]
              .filter(Boolean)
              .join(", and ")}
            .
          </p>
          <Link href="/members/referrals?tab=received" className={btnGold}>
            Review
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className={`${PANEL} p-5 sm:p-6`}>
          <p className={EYEBROW}>Activity</p>
          {feed.length === 0 ? (
            <div className="mt-3 text-[14.5px] text-(--mx-muted)">
              <p>No updates yet. When a referral moves, you’ll see it here.</p>
              {canGive && (
                <button type="button" className={`${btnLine} mt-4`} onClick={onMake}>
                  Make your first referral
                </button>
              )}
            </div>
          ) : (
            <ol className="mt-3">
              {feed.map((n, i) => {
                const ic = NOTICE_ICON[n.kind] ?? NOTICE_ICON.made;
                return (
                  <li key={n.id} className={`flex gap-3.5 py-3.5 ${i < feed.length - 1 ? "border-b border-(--mx-line)" : ""}`}>
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${ic.gold ? "bg-(--mx-gold)/15 text-(--mx-gold-text)" : "bg-(--mx-field) text-(--mx-soft)"}`}>
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d={ic.d} />
                      </svg>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`text-[14.5px] leading-snug ${n.read_at ? "text-(--mx-soft)" : "text-(--mx-text)"}`}>{n.body}</p>
                      <p className="mt-1 flex items-center gap-2 text-[12.5px] text-(--mx-faint)">
                        {fmtDate(n.created_at)}
                        {!n.read_at && <span className="h-1.5 w-1.5 rounded-full bg-(--mx-gold)" aria-label="New" />}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <div className="space-y-6">
          <section className={`${PANEL} p-5 sm:p-6`}>
            <p className={EYEBROW}>Your terms</p>
            <p className="mt-2 text-[15px] leading-snug">{terms ?? "You haven’t set any terms. Members will agree them with you."}</p>
            {yourValue > 0 && (
              <p className="mt-3 text-[13.5px] text-(--mx-muted)">
                Business you’ve closed from referrals: <span className="text-(--mx-text)">{money(yourValue)}</span>
              </p>
            )}
            <Link href="/members/referrals?tab=settings" className="mt-3 inline-block text-[13.5px] text-(--mx-gold-text) underline-offset-2 hover:underline">
              {terms ? "Edit your terms" : "Set your terms"}
            </Link>
          </section>

          <section className={`${PANEL} p-5 sm:p-6`}>
            <p className={EYEBROW}>Top connectors</p>
            {top === null ? null : top.length === 0 ? (
              <p className="mt-2 text-[14.5px] text-(--mx-muted)">No one on the list yet.</p>
            ) : (
              <ol className="mt-3 space-y-3">
                {top.map((c, i) => (
                  <li key={c.id} className="flex items-center gap-3">
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11.5px] font-semibold ${i === 0 ? "bg-(--mx-gold) text-[#141414]" : "bg-(--mx-field) text-(--mx-soft)"}`}>{i + 1}</span>
                    <Avatar photo={c.photo_url ?? ""} name={c.first_name} size={30} />
                    <span className="min-w-0 flex-1 truncate text-[14.5px]">{fullName(c.first_name, c.last_name)}</span>
                    <span className="text-[13px] text-(--mx-muted)">
                      {c.closed} of {c.given}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-3 text-[13px] text-(--mx-faint)">
              {settings?.leaderboard ? "You’re on this list. Only members see it." : (
                <>
                  Members who chose to be listed, by referrals that closed.{" "}
                  <Link href="/members/referrals?tab=settings" className="underline underline-offset-2 hover:text-(--mx-text)">
                    Join the list
                  </Link>
                </>
              )}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

// ── Received and Sent ────────────────────────────────────────────────────────────────────
// Compact rows that open into the full card (Ed, 2026-12-25): one status control (the step
// tracker), two columns (the referral on the left, what to do on the right), a clear fee line,
// a value that saves itself, a next-step prompt, quick actions, and a small history.
const segBtn = (on: boolean) =>
  `rounded-[4px] px-3 py-1.5 outline-none transition-colors ${on ? "bg-(--mx-gold) font-medium text-[#141414]" : "text-(--mx-muted) hover:text-(--mx-text)"}`;

function List({ refs, empty, onChange, flash }: { refs: Referral[]; empty: string; onChange: () => Promise<void>; flash: (ok: boolean, t: string) => void }) {
  const [filter, setFilter] = useState<"open" | "closed" | "all">("open");
  const isOpen = (r: Referral) => r.stage !== "closed" && r.stage !== "not_fit";
  const counts = { open: refs.filter(isOpen).length, closed: refs.filter((r) => !isOpen(r)).length, all: refs.length };
  const shown = refs.filter((r) => (filter === "all" ? true : filter === "open" ? isOpen(r) : !isOpen(r)));
  const [openId, setOpenId] = useState<string | null>(null);
  // List or Pipeline, remembered in this browser (Ed, 2026-12-25: "like HighLevel").
  const [view, setView] = useState<"list" | "board">(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem("sp-ref-view") === "board" ? "board" : "list";
    } catch {
      return "list";
    }
  });
  const pickView = (v: "list" | "board") => {
    setView(v);
    try {
      localStorage.setItem("sp-ref-view", v);
    } catch {
      /* private mode */
    }
  };
  // The first one starts open, so the page never opens on a wall of closed rows.
  const current = openId === null ? (shown[0]?.id ?? null) : openId;
  if (refs.length === 0) return <p className={`${PANEL} p-6 text-[14.5px] text-(--mx-muted)`}>{empty}</p>;
  const viewSwitch = (
    <div className="ml-auto inline-flex gap-1 rounded-[6px] border border-(--mx-line) bg-(--mx-field) p-1 text-[13.5px]" role="radiogroup" aria-label="View">
      {(
        [
          ["list", "List", "M4 6h16M4 12h16M4 18h10"],
          ["board", "Pipeline", "M3 5h18l-7 8v6l-4 2v-8z"],
        ] as const
      ).map(([id, text, d]) => (
        <button key={id} type="button" role="radio" aria-checked={view === id} onClick={() => pickView(id)} className={`${segBtn(view === id)} inline-flex items-center gap-1.5`}>
          <Ico d={d} className="h-3.5 w-3.5" />
          {text}
        </button>
      ))}
    </div>
  );
  if (view === "board") {
    return (
      <>
        <div className="mb-5 flex items-center">{viewSwitch}</div>
        <Board
          refs={refs}
          onOpen={(id) => {
            setFilter("all");
            setOpenId(id);
            pickView("list");
          }}
          onChange={onChange}
          flash={flash}
        />
      </>
    );
  }
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
      <div className="inline-flex gap-1 rounded-[6px] border border-(--mx-line) bg-(--mx-field) p-1 text-[13.5px]" role="radiogroup" aria-label="Show">
        {(
          [
            ["open", "Open"],
            ["closed", "Finished"],
            ["all", "All"],
          ] as const
        ).map(([id, text]) => (
          <button key={id} type="button" role="radio" aria-checked={filter === id} onClick={() => { setFilter(id); setOpenId(null); }} className={segBtn(filter === id)}>
            {text} <span className={filter === id ? "text-[#141414]/60" : "text-(--mx-faint)"}>{counts[id]}</span>
          </button>
        ))}
      </div>
      {viewSwitch}
      </div>
      {shown.length === 0 ? (
        <p className="text-[14.5px] text-(--mx-muted)">Nothing here right now.</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((r) => (
            <RefCard key={r.id} r={r} open={current === r.id} onToggle={() => setOpenId(current === r.id ? "" : r.id)} onChange={onChange} flash={flash} />
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * The pipeline: one column per step. On Received, drag a card to another column to move it (the
 * sender is told, as with the step buttons); on Sent it's read-only. A click opens the full card.
 */
const COLUMNS: Stage[] = ["made", "connected", "talking", "closed", "not_fit"];

function Board({ refs, onOpen, onChange, flash }: { refs: Referral[]; onOpen: (id: string) => void; onChange: () => Promise<void>; flash: (ok: boolean, t: string) => void }) {
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const now = useNow();
  const dragged = refs.find((r) => r.id === drag);
  const drop = async (st: Stage) => {
    setOver(null);
    const r = dragged;
    setDrag(null);
    if (!r || r.direction !== "received" || r.stage === st) return;
    setMoving(r.id);
    const res = await setStage(r.id, st);
    setMoving(null);
    if (!res.ok) return flash(false, res.error);
    flash(true, st === "closed" ? `Closed. ${r.other_first} has been told. Open it to mark the fee and say thanks.` : `Moved to ${stageLabel(st)}. ${r.other_first} can see it.`);
    await onChange();
  };
  // Column colours warm up toward Closed (Ed, 2026-12-25 mockup).
  const TONE: Record<Stage, string> = { made: "#5a5146", connected: "#7a6a45", talking: "#a7853a", closed: "#d4a030", not_fit: "#3a3a3a" };
  const inProgress = refs.filter((r) => r.stage === "made" || r.stage === "connected" || r.stage === "talking").length;
  const closed = refs.filter((r) => r.stage === "closed");
  const value = closed.reduce((a, r) => a + (r.value_cents ?? 0), 0);
  const age = (iso: string) => {
    if (!now) return "";
    const d = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
    return d <= 0 ? "today" : d === 1 ? "1 day" : `${d} days`;
  };
  return (
    <div>
      {/* The summary strip. */}
      <div className={`${PANEL} mb-4 flex flex-wrap items-center gap-x-8 gap-y-4 px-5 py-4`}>
        {[
          ["In progress", String(inProgress), false],
          ["Closed", String(closed.length), true],
          ["Value closed", value ? money(value) : "–", false],
        ].map(([k, v, g]) => (
          <div key={k as string}>
            <p className={EYEBROW}>{k}</p>
            <p className={`mt-1 font-[family-name:var(--font-poppins)] text-[22px] font-medium leading-none ${g ? "text-(--mx-gold-text)" : ""}`}>{v}</p>
          </div>
        ))}
        <div className="min-w-56 flex-1">
          <div className="flex h-2 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
            {COLUMNS.map((st) => {
              const n = refs.filter((r) => r.stage === st).length;
              return n ? <span key={st} style={{ flex: n, background: TONE[st] }} /> : null;
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-(--mx-muted)">
            {COLUMNS.map((st) => (
              <span key={st} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[2px]" style={{ background: TONE[st] }} aria-hidden="true" />
                {stageLabel(st)} {refs.filter((r) => r.stage === st).length}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-scroll -mx-1 overflow-x-auto px-1 pb-2">
        <div className="grid min-w-[900px] grid-cols-5 gap-3">
          {COLUMNS.map((st) => {
            const list = refs.filter((r) => r.stage === st);
            const colValue = st === "closed" ? list.reduce((a, r) => a + (r.value_cents ?? 0), 0) : 0;
            const waiting = st === "made" ? list.filter((r) => r.direction === "received").length : 0;
            const canDrop = !!dragged && dragged.direction === "received" && dragged.stage !== st;
            return (
              <section
                key={st}
                aria-label={stageLabel(st)}
                onDragOver={(e) => {
                  if (!canDrop) return;
                  e.preventDefault();
                  setOver(st);
                }}
                onDragLeave={() => setOver((o) => (o === st ? null : o))}
                onDrop={(e) => {
                  e.preventDefault();
                  void drop(st);
                }}
                className={`min-h-72 overflow-hidden rounded-[9px] border transition-colors ${over === st ? "border-(--mx-gold) bg-(--mx-gold)/[0.06]" : "border-(--mx-line) bg-(--mx-panel)"}`}
              >
                <div className="h-[3px]" style={{ background: TONE[st] }} aria-hidden="true" />
                <div className="flex items-baseline justify-between px-3 pt-3">
                  <span className={EYEBROW}>{stageLabel(st)}</span>
                  <span className="text-[14px] font-medium">{list.length}</span>
                </div>
                <p className="min-h-[18px] px-3 pb-2 pt-0.5 text-[12px] text-(--mx-faint)">{st === "closed" && colValue ? money(colValue) : waiting ? "Waiting on you" : ""}</p>
                <ul className="space-y-2 px-2.5 pb-2.5">
                  {list.map((r) => {
                    const pill = rowPill(r);
                    const can = r.direction === "received";
                    const needs = pill.text.includes("·");
                    return (
                      <li key={r.id}>
                        <button
                          type="button"
                          draggable={can}
                          onDragStart={(e) => {
                            setDrag(r.id);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", r.id);
                          }}
                          onDragEnd={() => {
                            setDrag(null);
                            setOver(null);
                          }}
                          onClick={() => onOpen(r.id)}
                          className={`w-full rounded-[7px] border bg-(--mx-field) p-3 text-left transition-colors hover:border-(--mx-gold)/70 ${can ? "cursor-grab active:cursor-grabbing" : ""} ${drag === r.id || moving === r.id ? "opacity-40" : ""} border-(--mx-line) relative ${st === "not_fit" ? "opacity-70" : ""}`}
                        >
                          {/* Needs you: a small gold dot in the corner (Ed, 2026-12-25, option A). */}
                          {needs && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-(--mx-gold) shadow-[0_0_0_3px_rgba(212,160,48,0.18)]" aria-label="Needs you" />}
                          <span className="block truncate pr-4 text-[14px] font-medium">{r.prospect_name}</span>
                          {r.note && <span className="mt-0.5 block truncate text-[12.5px] text-(--mx-muted)">{r.note.split("\n")[0]}</span>}
                          {st === "closed" && r.value_cents != null && <span className="mt-0.5 block text-[12.5px] text-(--mx-soft)">{money(r.value_cents)}</span>}
                          <span className="mt-2.5 flex items-center gap-2">
                            <span className="inline-flex shrink-0 rounded-full border-[1.5px] border-[#d4a030] p-px">
                              <Avatar photo={r.other_photo ?? ""} name={r.other_first} size={20} />
                            </span>
                            <span className="min-w-0 truncate text-[12px] text-(--mx-muted)">{r.other_first}</span>
                            {needs ? (
                              <span className="ml-auto shrink-0 rounded-full bg-(--mx-gold)/15 px-2 py-px text-[11px] text-(--mx-gold-text)">{pill.text.split("·")[1].trim()}</span>
                            ) : (
                              <span className="ml-auto shrink-0 text-[11.5px] text-(--mx-faint)">{st === "closed" || st === "not_fit" ? fmtDate(r.updated_at) : age(r.created_at)}</span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                  {canDrop ? (
                    <li className="grid h-11 place-items-center rounded-[7px] border border-dashed border-(--mx-gold)/60 bg-(--mx-gold)/[0.05] text-[12px] text-(--mx-gold-text)">Drop to move here</li>
                  ) : (
                    list.length === 0 && <li className="grid h-14 place-items-center rounded-[7px] border border-dashed border-(--mx-line) text-[12px] text-(--mx-faint)">Nothing here</li>
                  )}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
      {refs.some((r) => r.direction === "received") && <p className="mt-3 text-[12.5px] text-(--mx-faint)">Drag a card to move it. Click a card to open it.</p>}
      {refs.every((r) => r.direction === "given") && <p className="mt-3 text-[12.5px] text-(--mx-faint)">The member you sent each one to moves it along. Click a card to open it.</p>}
    </div>
  );
}

/** What each side should do next, in a line. Null when there's nothing to do. */
function nextStep(r: Referral): string | null {
  const who = r.other_first;
  if (r.direction === "received") {
    if (r.stage === "made") return `Next: reach out to ${r.prospect_name}, then mark it Connected.`;
    if (r.stage === "connected") return `Next: set up a conversation with ${r.prospect_name}, then mark it Talking.`;
    if (r.stage === "talking") return "Next: mark it Closed if it went ahead, or Not a fit if it didn’t.";
    if (r.stage === "closed" && feeDue(r)) return `Next: mark the fee paid${r.thanked_at ? "" : ` and say thank you to ${who}`}.`;
    if (r.stage === "closed" && !r.thanked_at) return `Next: say thank you to ${who}.`;
    return null;
  }
  if (r.stage === "made") return `Waiting for ${who} to reach out to ${r.prospect_name}.`;
  if (r.stage === "connected" || r.stage === "talking") return `${who} is working on it.`;
  if (r.stage === "closed" && feeDue(r)) return `Closed. ${who} hasn’t marked the fee paid yet.`;
  return null;
}

/** The row's status pill: the step, plus what it needs. */
function rowPill(r: Referral): { text: string; gold: boolean } {
  const label = stageLabel(r.stage);
  if (r.direction === "received") {
    if (r.stage === "made") return { text: `${label} · reach out`, gold: true };
    if (r.stage === "closed" && feeDue(r)) return { text: `${label} · fee due`, gold: true };
  } else if (r.stage === "closed" && r.thanked_at) return { text: `${label} · thanked`, gold: true };
  return { text: label, gold: r.stage === "closed" };
}

/** Call, email and text links from whatever contact the giver left. */
function contactLinks(contact: string | null) {
  if (!contact) return [];
  const out: { label: string; href: string; d: string }[] = [];
  const email = contact.match(/[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+/)?.[0];
  const digits = contact.replace(/[^\d+]/g, "");
  if (digits.replace(/\D/g, "").length >= 10) {
    out.push({ label: "Call", href: `tel:${digits}`, d: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" });
    out.push({ label: "Text", href: `sms:${digits}`, d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" });
  }
  if (email) out.push({ label: "Email", href: `mailto:${email}`, d: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6" });
  return out;
}

const Ico = ({ d, className = "h-4 w-4" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const STAGE_TONE: Record<Stage, string> = { made: "#8a8172", connected: "#a08a57", talking: "#c19a45", closed: "#d4a030", not_fit: "#555" };
const STAGE_OPTIONS: Stage[] = ["made", "connected", "talking", "closed", "not_fit"];

/** The stage as a branded dropdown, in the members area's own look (never a native select). */
function StageDropdown({ value, onChange, disabled }: { value: Stage; onChange: (s: Stage) => void; disabled?: boolean }) {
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
    <div ref={wrap} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Stage: ${stageLabel(value)}. Change it`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-[6px] border border-(--mx-line-strong) bg-(--mx-field) px-3 py-1.5 text-[14px] text-(--mx-text) transition-colors hover:border-(--mx-gold) disabled:opacity-60"
      >
        <span className="h-2 w-2 rounded-full" style={{ background: STAGE_TONE[value] }} aria-hidden="true" />
        {stageLabel(value)}
        <Ico d="M6 9l6 6 6-6" className="h-3.5 w-3.5 text-(--mx-muted)" />
      </button>
      {open && (
        <div role="listbox" aria-label="Stage" className="absolute left-0 top-full z-30 mt-1.5 min-w-48 overflow-hidden rounded-[8px] border border-(--mx-line-strong) bg-(--mx-pop) py-1 shadow-lg">
          {STAGE_OPTIONS.map((st) => (
            <button
              key={st}
              type="button"
              role="option"
              aria-selected={st === value}
              onClick={() => {
                setOpen(false);
                if (st !== value) onChange(st);
              }}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[14px] hover:bg-(--mx-hover) ${st === "not_fit" ? "mt-1 border-t border-(--mx-line) pt-2.5" : ""}`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: STAGE_TONE[st] }} aria-hidden="true" />
              <span className="flex-1">{stageLabel(st)}</span>
              {st === value && <Ico d="M5 12.5 10 17.5 19 7.5" className="h-3.5 w-3.5 text-(--mx-gold-text)" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function RefCard({ r, open, onToggle, onChange, flash }: { r: Referral; open: boolean; onToggle: () => void; onChange: () => Promise<void>; flash: (ok: boolean, t: string) => void }) {
  const router = useRouter();
  const mine = r.direction === "received";
  const [busy, setBusy] = useState(false);
  const [val, setVal] = useState(r.value_cents != null ? String(r.value_cents / 100) : "");
  const [vis, setVis] = useState<ValueVisibility>(r.value_visibility);
  const [saved, setSaved] = useState(false);
  const [thanks, setThanks] = useState("");
  const [thanking, setThanking] = useState(false);
  const other = fullName(r.other_first, r.other_last);
  const pill = rowPill(r);
  const next = nextStep(r);
  const fee = flatFee(r.terms);
  const links = contactLinks(r.prospect_contact);

  const run = async (p: Promise<{ ok: boolean; error?: string }>, done?: string) => {
    setBusy(true);
    const res = await p;
    setBusy(false);
    if (!res.ok) {
      flash(false, ("error" in res && res.error) || "That didn’t save.");
      return false;
    }
    if (done) flash(true, done);
    await onChange();
    return true;
  };
  const saveValue = async (v: ValueVisibility = vis) => {
    const cents = val ? Math.round(parseFloat(val) * 100) : null;
    if (cents === r.value_cents && v === r.value_visibility) return;
    if (await run(setValue(r.id, cents, v))) {
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    }
  };
  const messageThem = async () => {
    const res = await startConversation(r.other_id);
    if (res.ok) router.push(`/members/messages/${res.id}`);
    else flash(false, res.error);
  };

  const now = useNow();
  const openDays = now && r.stage !== "closed" && r.stage !== "not_fit" ? Math.max(0, Math.floor((now.getTime() - new Date(r.created_at).getTime()) / 86_400_000)) : null;
  const move = (st: Stage) => run(setStage(r.id, st), st === "closed" ? `Closed. ${r.other_first} has been told.` : st === "not_fit" ? `Marked not a fit. ${r.other_first} has been told.` : `Moved to ${stageLabel(st)}. ${r.other_first} can see it.`);

  return (
    <li className={`${PANEL} overflow-hidden ${open ? "border-(--mx-gold)/40" : ""}`}>
      {/* The row: always shown; opens the card. */}
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left outline-none hover:bg-(--mx-hover) focus-visible:bg-(--mx-hover) sm:px-5">
        <span className="inline-flex shrink-0 rounded-full border-2 border-[#d4a030] p-[2px]">
          <Avatar photo={r.other_photo ?? ""} name={r.other_first} size={34} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-medium">{r.prospect_name}</span>
          <span className="block truncate text-[13px] text-(--mx-muted)">
            {mine ? `From ${other}` : `To ${other}`}
            {r.note ? ` · ${r.note.split("\n")[0]}` : ""}
          </span>
        </span>
        {openDays != null && <span className="hidden shrink-0 rounded-full bg-(--mx-gold)/12 px-2.5 py-0.5 text-[12px] text-(--mx-gold-text) lg:inline">Open {openDays === 0 ? "today" : openDays === 1 ? "1 day" : `${openDays} days`}</span>}
        <span className={`hidden shrink-0 rounded-full border px-2.5 py-0.5 text-[12px] sm:inline ${pill.gold ? "border-(--mx-gold)/45 text-(--mx-gold-text)" : "border-(--mx-line-strong) text-(--mx-soft)"}`}>{pill.text}</span>
        <span className="hidden shrink-0 text-[12.5px] text-(--mx-faint) md:inline">{fmtDate(r.created_at)}</span>
        <Ico d={open ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} className="h-4 w-4 shrink-0 text-(--mx-muted)" />
      </button>

      {open && (
        <div className="border-t border-(--mx-line) px-4 pb-5 pt-4 sm:px-5">
          {/* A simple detail view (Ed, 2026-12-25): the stage is one field. The receiver changes it
              from a dropdown; the giver just sees it. The next step is a quiet line beside it. */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className={EYEBROW}>Stage</span>
            {mine ? (
              <StageDropdown value={r.stage} disabled={busy} onChange={(st) => void move(st)} />
            ) : (
              <span className="inline-flex items-center gap-2 rounded-[6px] border border-(--mx-line) bg-(--mx-field) px-3 py-1.5 text-[14px]">
                <span className="h-2 w-2 rounded-full" style={{ background: STAGE_TONE[r.stage] }} aria-hidden="true" />
                {stageLabel(r.stage)}
              </span>
            )}
            {next && <span className="min-w-0 flex-1 text-[14px] text-(--mx-muted)">{next}</span>}
          </div>

          <div className="mt-5 grid gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            {/* Left: the referral. */}
            <div>
              <p className={EYEBROW}>{r.kind === "intro" ? "Why you should meet" : "What they need"}</p>
              <p className="mt-1.5 whitespace-pre-line text-[14.5px]">{r.note || "No note left."}</p>
              {r.ask_body && <p className="mt-1.5 text-[13px] text-(--mx-faint)">In answer to: “{r.ask_body}”</p>}
              {r.prospect_contact && <p className="mt-2 text-[14px] text-(--mx-soft)">{r.prospect_contact}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {links.map((l) => (
                  <a key={l.label} href={l.href} className="inline-flex items-center gap-1.5 rounded-[4px] border border-(--mx-line-strong) px-3 py-1.5 text-[13px] text-(--mx-soft) hover:border-(--mx-gold) hover:text-(--mx-text)">
                    <Ico d={l.d} className="h-3.5 w-3.5" />
                    {l.label}
                  </a>
                ))}
                <button type="button" onClick={() => void messageThem()} className="inline-flex items-center gap-1.5 rounded-[4px] border border-(--mx-line-strong) px-3 py-1.5 text-[13px] text-(--mx-soft) hover:border-(--mx-gold) hover:text-(--mx-text)">
                  <Ico d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" className="h-3.5 w-3.5" />
                  Message {r.other_first}
                </button>
              </div>
              {r.terms && (
                <div className="mt-4 flex items-start gap-3 rounded-[6px] border border-dashed border-(--mx-gold)/45 bg-(--mx-gold)/[0.05] px-3.5 py-3">
                  <Ico d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6" className="mt-0.5 h-4 w-4 shrink-0 text-(--mx-gold-text)" />
                  <div className="min-w-0">
                    <p className={EYEBROW}>{mine ? "Your terms when it was sent" : `${r.other_first}’s terms`}</p>
                    <p className="mt-1 text-[14px] text-(--mx-soft)">{r.terms}</p>
                  </div>
                </div>
              )}
              <p className={`${EYEBROW} mt-5`}>History</p>
              <ol className="relative mt-3 space-y-2.5 pl-5 text-[13.5px] before:absolute before:bottom-1.5 before:left-[5px] before:top-1.5 before:w-px before:bg-(--mx-line-strong)">
                {(
                  [
                    ["Sent", r.created_at, null],
                    ["Connected", r.connected_at, r.created_at],
                    ["Closed", r.closed_at, r.connected_at ?? r.created_at],
                    ["Fee paid", r.fee_paid_at, r.closed_at],
                  ] as [string, string | null, string | null][]
                )
                  .filter(([k, at2]) => at2 || (k === "Closed" && r.stage !== "not_fit"))
                  .map(([k, at2, prev]) => (
                    <li key={k} className="relative">
                      <span className={`absolute -left-5 top-1.5 h-[11px] w-[11px] rounded-full ${at2 ? "bg-(--mx-gold)" : "border-[1.5px] border-(--mx-line-strong) bg-(--mx-panel-solid)"}`} aria-hidden="true" />
                      <span className={at2 ? "text-(--mx-text)" : "text-(--mx-faint)"}>{k}</span>
                      {at2 && (
                        <span className="text-(--mx-faint)">
                          {" "}
                          · {fmtDate(at2)}
                          {prev ? ` · ${daysBetween(prev, at2)}` : ""}
                        </span>
                      )}
                    </li>
                  ))}
                {r.stage === "not_fit" && (
                  <li className="relative">
                    <span className="absolute -left-5 top-1.5 h-[11px] w-[11px] rounded-full bg-(--mx-muted)" aria-hidden="true" />
                    <span className="text-(--mx-muted)">Not a fit</span>
                  </li>
                )}
              </ol>
            </div>

            {/* Right: what to do (the receiver), or what came back (the giver). */}
            <div className="space-y-3">
              {r.stage === "closed" && r.terms && !/^No referral fee/.test(r.terms) && (
                <div className={`flex items-center gap-3 rounded-[6px] border px-4 py-3 ${r.fee_paid_at ? "border-(--mx-gold)/40 bg-(--mx-gold)/10" : "border-(--mx-line) bg-(--mx-field)"}`}>
                  <div className="min-w-0 flex-1">
                    <p className={EYEBROW}>{r.fee_paid_at ? "Fee paid" : mine ? "Fee due" : "Fee"}</p>
                    <p className="mt-1 font-[family-name:var(--font-poppins)] text-[20px] font-medium leading-tight">
                      {fee != null ? money(fee) : "As agreed"}
                      <span className="ml-1.5 text-[13px] font-normal text-(--mx-muted)">{mine ? `to ${r.other_first}` : `from ${r.other_first}`}</span>
                    </p>
                    {r.fee_paid_at && <p className="mt-0.5 text-[12.5px] text-(--mx-gold-text)">Paid {fmtDate(r.fee_paid_at)}</p>}
                    {!r.fee_paid_at && !mine && <p className="mt-0.5 text-[12.5px] text-(--mx-muted)">Not marked paid yet</p>}
                  </div>
                  {mine &&
                    (r.fee_paid_at ? (
                      <button type="button" disabled={busy} onClick={() => run(markFeePaid(r.id, false), "Marked not paid.")} className="text-[13px] text-(--mx-faint) underline underline-offset-2 hover:text-(--mx-text)">
                        Undo
                      </button>
                    ) : (
                      <button type="button" className={btnGold} disabled={busy} onClick={() => run(markFeePaid(r.id, true), `Marked paid. ${r.other_first} has been told.`)}>
                        Mark paid
                      </button>
                    ))}
                </div>
              )}

              {r.stage === "closed" &&
                (mine ? (
                  <div className="rounded-[6px] border border-(--mx-line) bg-(--mx-field) px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <label className={EYEBROW} htmlFor={`v-${r.id}`}>
                        Deal value · optional
                      </label>
                      {saved && <span className="text-[12px] text-[#7fc28f]">Saved</span>}
                    </div>
                    <div className="relative mt-2">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-(--mx-faint)">$</span>
                      <input
                        id={`v-${r.id}`}
                        inputMode="decimal"
                        className="w-full rounded-[4px] border border-(--mx-line-strong) bg-(--mx-panel-solid) py-2 pl-7 pr-3 text-[15px] text-(--mx-text) outline-none focus:border-[#d4a030]"
                        value={val}
                        onChange={(e) => setVal(e.target.value.replace(/[^0-9.]/g, ""))}
                        onBlur={() => void saveValue()}
                        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
                        placeholder="0"
                      />
                    </div>
                    {/* One column on a phone, so "Me and George" and "Count in totals" are never cut short (Ed, 2026-12-27). */}
                    <div className="mt-2.5 grid grid-cols-1 gap-1 rounded-[6px] border border-(--mx-line) bg-(--mx-panel-solid) p-1 text-[12.5px] sm:grid-cols-3" role="radiogroup" aria-label="Who sees the value">
                      {(
                        [
                          ["private", "Just me"],
                          ["shared", `Me and ${r.other_first}`],
                          ["totals", "Count in totals"],
                        ] as const
                      ).map(([id, text]) => (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={vis === id}
                          title={id === "totals" ? `${r.other_first} sees it, and it counts in the Collective’s anonymous totals` : undefined}
                          onClick={() => {
                            setVis(id);
                            void saveValue(id);
                          }}
                          className={`rounded-[4px] px-1.5 py-1.5 leading-tight outline-none transition-colors ${vis === id ? "bg-(--mx-gold)/15 font-medium text-(--mx-gold-text)" : "text-(--mx-muted) hover:text-(--mx-text)"}`}
                        >
                          {text}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  r.value_cents != null && (
                    <div className="rounded-[6px] border border-(--mx-line) bg-(--mx-field) px-4 py-3">
                      <p className={EYEBROW}>Deal value</p>
                      <p className="mt-1 font-[family-name:var(--font-poppins)] text-[20px] font-medium">{money(r.value_cents)}</p>
                    </div>
                  )
                ))}

              {r.stage === "closed" &&
                (r.thanked_at ? (
                  <div className="flex items-start gap-3 rounded-[6px] border border-(--mx-gold)/40 bg-(--mx-gold)/10 px-4 py-3 text-[14px]">
                    <Ico d={NOTICE_ICON.thanks.d} className="mt-0.5 h-4 w-4 shrink-0 text-(--mx-gold-text)" />
                    <span>
                      {mine ? `You thanked ${r.other_first} on ${fmtDate(r.thanked_at)}.` : `${r.other_first} said thank you.`}
                      {r.thanks_note && <span className="mt-0.5 block text-(--mx-soft)">“{r.thanks_note}”</span>}
                    </span>
                  </div>
                ) : (
                  mine && (
                    <div className="rounded-[6px] border border-(--mx-line) bg-(--mx-field) px-4 py-3">
                      {thanking ? (
                        <div className="flex flex-col gap-2">
                          <input className={field} maxLength={500} autoFocus value={thanks} onChange={(e) => setThanks(e.target.value)} placeholder={`A line for ${r.other_first} (optional)`} />
                          <div className="flex gap-2">
                            <button type="button" className={btnGold} disabled={busy} onClick={() => run(thankReferral(r.id, thanks), `Thank-you sent to ${r.other_first}.`)}>
                              Send thank-you
                            </button>
                            <button type="button" className={btnLine} onClick={() => setThanking(false)}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setThanking(true)} className="flex w-full items-center gap-3 text-left text-[14px]">
                          <Ico d={NOTICE_ICON.thanks.d} className="h-4 w-4 shrink-0 text-(--mx-gold-text)" />
                          <span className="flex-1">Say thank you to {r.other_first}</span>
                          <span className="text-[13px] text-(--mx-muted)">Write a note</span>
                        </button>
                      )}
                    </div>
                  )
                ))}

              {r.stage !== "closed" && r.stage !== "not_fit" && (
                // A faded preview of what comes at the close, so the terms are in view the whole time.
                <div className="rounded-[6px] border border-(--mx-line) bg-(--mx-field) px-4 py-3 opacity-75">
                  <p className={EYEBROW}>When it closes</p>
                  {r.terms && !/^No referral fee/.test(r.terms) ? (
                    <p className="mt-1 font-[family-name:var(--font-poppins)] text-[19px] font-medium leading-tight">
                      {fee != null ? money(fee) : "Fee as agreed"}
                      <span className="ml-1.5 text-[13px] font-normal text-(--mx-muted)">{mine ? `due to ${r.other_first}` : "to you"}</span>
                    </p>
                  ) : (
                    <p className="mt-1 text-[14.5px]">No referral fee.</p>
                  )}
                  <p className="mt-1 text-[12.5px] text-(--mx-muted)">{mine ? "Then record the deal value and say thanks." : `${r.other_first} records the outcome and can say thanks.`}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

const daysBetween = (a: string, b: string) => {
  const d = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);
  return d <= 0 ? "same day" : d === 1 ? "1 day" : `${d} days`;
};

// ── Make a referral ──────────────────────────────────────────────────────────────────────
function MakeReferral({ preset, onClose, onSent }: { preset: { to?: string | null; ask?: { id: string; body: string } | null }; onClose: () => void; onSent: () => void }) {
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [kind, setKind] = useState<RefKind>("client");
  const [receiver, setReceiver] = useState<string>(preset.to ?? "");
  const [search, setSearch] = useState("");
  const [prospect, setProspect] = useState("");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => void referralTargets().then(setTargets), []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const chosen = targets?.find((t) => t.id === receiver) ?? null;
  const ideas = useMemo(() => (targets && !receiver ? suggest(targets, note) : []), [targets, receiver, note]);
  const matches = useMemo(() => {
    if (!targets) return [];
    const q = search.trim().toLowerCase();
    return (q ? targets.filter((t) => `${t.first_name} ${t.last_name} ${t.role} ${t.business} ${t.offers}`.toLowerCase().includes(q)) : targets).slice(0, 8);
  }, [targets, search]);

  const send = async () => {
    setErr(null);
    if (!receiver) return setErr("Choose the member you’re sending this to.");
    if (!prospect.trim()) return setErr(kind === "intro" ? "Add the name of the person they should meet." : "Add the name of the person or business you’re referring.");
    if (kind === "client" && !consent) return setErr("Tick the box to confirm they asked you to connect them.");
    setBusy(true);
    const res = await makeReferral({ receiver, kind, prospect, contact, consent: kind === "client" ? consent : true, note, ask: preset.ask?.id ?? null });
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    onSent();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Make a referral" onClick={onClose}>
      <div className="mx-scroll max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[10px] border border-(--mx-line) bg-(--mx-pop) p-5 sm:rounded-[10px] sm:p-7" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className={EYEBROW}>New referral</p>
            <p className="mt-1 font-[family-name:var(--font-poppins)] text-[22px] font-medium">Make a referral</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-[4px] px-2 py-1 text-[22px] leading-none text-(--mx-muted) hover:text-(--mx-text)" aria-label="Close">
            ×
          </button>
        </div>
        {preset.ask && <p className="mt-3 rounded-[6px] border border-(--mx-line) bg-(--mx-field) px-3.5 py-2.5 text-[13.5px] text-(--mx-soft)">Answering: “{preset.ask.body}”</p>}

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-[6px] border border-(--mx-line) bg-(--mx-field) p-1 text-[13.5px]" role="radiogroup" aria-label="Kind of referral">
          {(
            [
              ["client", "Sending a client"],
              ["intro", "You two should meet"],
            ] as const
          ).map(([id, text]) => (
            <button key={id} type="button" role="radio" aria-checked={kind === id} onClick={() => setKind(id)} className={`rounded-[4px] px-2 py-2 transition-colors ${kind === id ? "bg-(--mx-gold) font-medium text-[#141414]" : "text-(--mx-muted) hover:text-(--mx-text)"}`}>
              {text}
            </button>
          ))}
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label className={label} htmlFor="ref-prospect">
              {kind === "intro" ? "Who should they meet?" : "Who are you referring?"}
            </label>
            <input id="ref-prospect" className={`${field} mt-2`} maxLength={120} value={prospect} onChange={(e) => setProspect(e.target.value)} placeholder="Name, and their business if there is one" />
          </div>
          <div>
            <label className={label} htmlFor="ref-contact">
              How to reach them (optional)
            </label>
            <input id="ref-contact" className={`${field} mt-2`} maxLength={200} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Phone or email" />
          </div>
          <div>
            <label className={label} htmlFor="ref-note">
              What do they need?
            </label>
            <textarea id="ref-note" className={`${field} mt-2 min-h-24`} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="A sentence or two, so the member knows how to help." />
          </div>

          <div>
            <p className={label}>Send it to</p>
            {chosen ? (
              <div className="mt-2 rounded-[6px] border border-(--mx-gold)/50 bg-(--mx-gold)/10 p-3.5">
                <div className="flex items-center gap-3">
                  <Avatar photo={chosen.photo_url ?? ""} name={chosen.first_name} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{fullName(chosen.first_name, chosen.last_name)}</p>
                    <p className="truncate text-[13px] text-(--mx-muted)">{[chosen.role, chosen.business].filter(Boolean).join(" · ")}</p>
                  </div>
                  {!preset.to && (
                    <button type="button" className="text-[13px] text-(--mx-muted) underline underline-offset-2 hover:text-(--mx-text)" onClick={() => setReceiver("")}>
                      Change
                    </button>
                  )}
                </div>
                <p className="mt-3 text-[13.5px] text-(--mx-soft)">
                  <span className="text-(--mx-faint)">Their referral terms: </span>
                  {chosen.terms ?? "They haven’t set any terms. Agree between you."}
                </p>
              </div>
            ) : targets === null ? (
              <p className="mt-2 text-[14px] text-(--mx-muted)">Loading members…</p>
            ) : targets.length === 0 ? (
              <p className="mt-2 text-[14px] text-(--mx-muted)">No members are taking referrals right now.</p>
            ) : (
              <>
                {preset.to && <p className="mt-2 text-[14px] text-(--mx-muted)">That member isn’t taking referrals right now. Choose someone else.</p>}
                {ideas.length > 0 && (
                  <div className="mt-2">
                    <p className="text-[13px] text-(--mx-faint)">Might be a fit, from what they offer:</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {ideas.map((t) => (
                        <button key={t.id} type="button" onClick={() => setReceiver(t.id)} className="flex items-center gap-2 rounded-full border border-(--mx-gold)/50 py-1 pl-1 pr-3 text-[13.5px] hover:bg-(--mx-gold)/10">
                          <Avatar photo={t.photo_url ?? ""} name={t.first_name} size={24} />
                          {fullName(t.first_name, t.last_name)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <input className={`${field} mt-3`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search members by name, role or what they offer" aria-label="Search members" />
                <ul className="mt-2 max-h-56 overflow-y-auto rounded-[6px] border border-(--mx-line)">
                  {matches.map((t) => (
                    <li key={t.id}>
                      <button type="button" onClick={() => setReceiver(t.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-(--mx-hover)">
                        <Avatar photo={t.photo_url ?? ""} name={t.first_name} size={30} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14.5px]">{fullName(t.first_name, t.last_name)}</span>
                          <span className="block truncate text-[12.5px] text-(--mx-muted)">{t.offers || [t.role, t.business].filter(Boolean).join(" · ")}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                  {matches.length === 0 && <li className="px-3 py-2.5 text-[14px] text-(--mx-muted)">No one matches that.</li>}
                </ul>
              </>
            )}
          </div>

          {kind === "client" && (
            <label className="flex items-start gap-3 text-[14px] text-(--mx-soft)">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[#d4a030]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              They asked me to connect them, or said it’s fine to pass on their details.
            </label>
          )}

          {err && <p className="text-[14px] text-red-400">{err}</p>}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="button" className={btnGold} disabled={busy} onClick={send}>
              {busy ? "Sending…" : "Send referral"}
            </button>
            <button type="button" className={btnLine} onClick={onClose}>
              Cancel
            </button>
          </div>
          <p className="text-[12.5px] text-(--mx-faint)">Among members, only you and the member you send it to can see this referral.</p>
        </div>
      </div>
    </div>
  );
}

// ── Asks board ───────────────────────────────────────────────────────────────────────────
// Your asks first, with how each is doing; then the Collective's, to answer (Ed, 2026-12-25).
const ASK_IDEAS = ["Looking for a videographer for a short promo shoot", "Looking for a bookkeeper who works with small businesses", "Looking for a venue contact for a 100-person event"];

/** A small "more" menu for one of your asks: Edit, Close ask (Ed, 2026-12-27: was "Found someone", which didn't fit closing a duplicate). */
function AskMenu({ onEdit, onFound }: { onEdit: () => void; onFound: () => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);
  return (
    <div ref={wrap} className="relative">
      <button type="button" aria-label="More" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="grid h-7 w-7 place-items-center rounded-[4px] text-(--mx-muted) hover:bg-(--mx-hover) hover:text-(--mx-text)">
        <Ico d="M5 12h.01M12 12h.01M19 12h.01" className="h-4 w-4" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1 min-w-40 overflow-hidden rounded-[8px] border border-(--mx-line-strong) bg-(--mx-pop) py-1 shadow-lg">
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onEdit(); }} className="block w-full px-3.5 py-2 text-left text-[14px] hover:bg-(--mx-hover)">
            Edit
          </button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onFound(); }} className="block w-full px-3.5 py-2 text-left text-[14px] hover:bg-(--mx-hover)">
            Close ask
          </button>
        </div>
      )}
    </div>
  );
}

function Asks({ meId, me, canGive, onAnswer, flash }: { meId: string; me: Me; canGive: boolean; onAnswer: (a: Ask) => void; flash: (ok: boolean, t: string) => void }) {
  const router = useRouter();
  const now = useNow();
  const [board, setBoard] = useState<Awaited<ReturnType<typeof loadAsks>> | null>(null);
  const [takers, setTakers] = useState<Set<string>>(new Set());
  const [body, setBody] = useState("");
  const [ideas, setIdeas] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState<"new" | "needs">("new");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const load = useCallback(async () => {
    const [a, t] = await Promise.all([loadAsks(), referralTargets()]);
    setBoard(a);
    setTakers(new Set(t.map((x) => x.id)));
  }, []);
  useEffect(() => {
    let live = true;
    Promise.all([loadAsks(), referralTargets()]).then(([a, t]) => {
      if (!live) return;
      setBoard(a);
      setTakers(new Set(t.map((x) => x.id)));
    });
    markAsksSeen();
    return () => {
      live = false;
    };
  }, []);

  const post = async () => {
    if (body.trim().length < 3) return;
    setBusy(true);
    const res = await postAsk(body);
    setBusy(false);
    if (!res.ok) return flash(false, res.error);
    setBody("");
    setIdeas(false);
    flash(true, "Posted. Members can answer it with a referral.");
    await load();
  };
  const act = async (p: Promise<{ ok: boolean; error?: string }>, done: string) => {
    const res = await p;
    if (!res.ok) return flash(false, ("error" in res && res.error) || "That didn’t save.");
    flash(true, done);
    await load();
  };
  const help = async (a: BoardAsk) => {
    const res = await startConversation(a.member_id);
    if (res.ok) router.push(`/members/messages/${res.id}`);
    else flash(false, res.error);
  };
  const daysIn = (iso: string) => (now ? Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000)) : 0);

  const mine = board?.open.filter((a) => a.member_id === meId) ?? [];
  const others = (board?.open.filter((a) => a.member_id !== meId) ?? []).slice().sort((x, y) => (sort === "needs" ? x.answers - y.answers || (x.created_at < y.created_at ? 1 : -1) : x.created_at < y.created_at ? 1 : -1));

  return (
    <div className="space-y-8">
      {/* The post box: like writing a message. */}
      <section className={`${PANEL} p-4 sm:p-5`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <span className="hidden shrink-0 rounded-full border-2 border-[#d4a030] p-[2px] sm:inline-flex">
            <Avatar photo={me.photo} name={me.first} size={34} />
          </span>
          <div className="relative flex-1">
            <input
              className={`${field} pr-14`}
              maxLength={300}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void post()}
              placeholder="Who are you looking for?"
              aria-label="Your ask"
            />
            {body && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-(--mx-faint)">{300 - body.length}</span>}
          </div>
          <button type="button" className={btnGold} disabled={busy || body.trim().length < 3} onClick={post}>
            Post
          </button>
        </div>
        {!body && (
          <div className="mt-2.5 sm:pl-[50px]">
            {ideas ? (
              <div className="flex flex-wrap gap-2">
                {ASK_IDEAS.map((t) => (
                  <button key={t} type="button" onClick={() => setBody(t)} className="rounded-full border border-(--mx-line-strong) px-3 py-1 text-[12.5px] text-(--mx-soft) hover:border-(--mx-gold) hover:text-(--mx-text)">
                    {t}
                  </button>
                ))}
              </div>
            ) : (
              <button type="button" onClick={() => setIdeas(true)} className="text-[13px] text-(--mx-gold-text) underline-offset-2 hover:underline">
                Need an idea?
              </button>
            )}
          </div>
        )}
      </section>

      {board === null ? null : (
        <>
          {mine.length > 0 && (
            <section>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className={EYEBROW}>
                  Your asks <span className="text-(--mx-faint)">{mine.length}</span>
                </p>
                <p className="text-[12.5px] text-(--mx-faint)">Members see these on the board and on your profile.</p>
              </div>
              <ul className="mt-3 grid gap-3 md:grid-cols-2">
                {mine.map((a) => {
                  const used = daysIn(a.created_at);
                  return (
                    <li key={a.id} className={`${PANEL} p-4`}>
                      {editing?.id === a.id ? (
                        <div className="space-y-2">
                          <input className={field} maxLength={300} autoFocus value={editing.text} onChange={(e) => setEditing({ id: a.id, text: e.target.value })} aria-label="Edit your ask" />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              className={btnGold}
                              disabled={editing.text.trim().length < 3}
                              onClick={async () => {
                                await act(editAsk(a.id, editing.text), "Ask updated.");
                                setEditing(null);
                              }}
                            >
                              Save
                            </button>
                            <button type="button" className={btnLine} onClick={() => setEditing(null)}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex gap-4">
                          <p className="min-w-0 flex-1 text-[14.5px] leading-snug">{a.body}</p>
                          <div className="shrink-0 text-right">
                            <p className={`font-[family-name:var(--font-poppins)] text-[24px] font-medium leading-none ${a.answers ? "text-(--mx-gold-text)" : ""}`}>{a.answers}</p>
                            <p className="mt-1 text-[11.5px] text-(--mx-faint)">referral{a.answers === 1 ? "" : "s"}</p>
                          </div>
                        </div>
                      )}
                      <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-(--mx-line-strong)" aria-hidden="true">
                        <span className="block h-full rounded-full bg-(--mx-gold)" style={{ width: `${Math.min(100, Math.max(3, (used / ASK_DAYS) * 100))}%` }} />
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <span className="text-[12.5px] text-(--mx-faint)">
                          Posted {fmtDate(a.created_at)} · {Math.max(0, ASK_DAYS - used)} days left
                        </span>
                        <AskMenu onEdit={() => setEditing({ id: a.id, text: a.body })} onFound={() => void act(closeAsk(a.id), "Taken off the board.")} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className={EYEBROW}>
                From the Collective <span className="text-(--mx-faint)">{others.length}</span>
              </p>
              {others.length > 1 && (
                <div className="inline-flex gap-1 rounded-[6px] border border-(--mx-line) bg-(--mx-field) p-1 text-[13px]" role="radiogroup" aria-label="Sort">
                  {(
                    [
                      ["new", "Newest"],
                      ["needs", "Needs referrals"],
                    ] as const
                  ).map(([id, text]) => (
                    <button key={id} type="button" role="radio" aria-checked={sort === id} onClick={() => setSort(id)} className={segBtn(sort === id)}>
                      {text}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {others.length === 0 ? (
              <p className={`${PANEL} mt-3 p-6 text-[14.5px] text-(--mx-muted)`}>No one else is asking right now. New asks show here, and on the menu badge.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {others.map((a) => (
                  <li key={a.id} className={`${PANEL} flex flex-wrap items-start gap-4 p-4 sm:p-5`}>
                    <span className="inline-flex shrink-0 rounded-full border-2 border-[#d4a030] p-[2px]">
                      <Avatar photo={a.photo_url ?? ""} name={a.first_name} size={36} />
                    </span>
                    {/* min-w: on a phone the text keeps its width and the buttons drop to their own row
                        (Ed, 2026-12-27: they squeezed the ask into a one-word column). */}
                    <div className="min-w-[13rem] flex-1">
                      <p className="truncate text-[12.5px] text-(--mx-muted)">
                        {fullName(a.first_name, a.last_name)}
                        {[a.role, a.business].filter(Boolean).length > 0 && ` · ${[a.role, a.business].filter(Boolean).join(", ")}`} · {fmtDate(a.created_at)}
                      </p>
                      <p className="mt-1 text-[15.5px] leading-snug">{a.body}</p>
                      <p className="mt-2">
                        {a.answers ? (
                          <span className="text-[12.5px] text-(--mx-faint)">
                            {a.answers} referral{a.answers === 1 ? "" : "s"} sent
                          </span>
                        ) : (
                          <span className="rounded-full bg-(--mx-gold)/15 px-2.5 py-0.5 text-[12px] text-(--mx-gold-text)">No referrals yet</span>
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2 max-sm:w-full max-sm:pl-[60px]">
                      <button type="button" className={btnLine} onClick={() => void help(a)}>
                        I can help
                      </button>
                      {canGive && takers.has(a.member_id) && (
                        <button type="button" className={btnGold} onClick={() => onAnswer(a)}>
                          Refer someone
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {board.mineOld.length > 0 && (
            <section>
              <p className={EYEBROW}>Your past asks</p>
              <ul className={`${PANEL} mt-3 divide-y divide-(--mx-line)`}>
                {board.mineOld.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    {/* min-w: on a phone the status and Ask again drop under the text (Ed, 2026-12-27). */}
                    <span className="min-w-[13rem] flex-1 text-[14.5px] text-(--mx-soft)">{a.body}</span>
                    <span className="text-[12.5px] text-(--mx-faint)">
                      {a.closed_at ? "Closed" : "Closed after 30 days"}
                      {a.answers > 0 ? ` · ${a.answers} referral${a.answers === 1 ? "" : "s"}` : ""}
                    </span>
                    <button type="button" className={btnLine} onClick={() => act(reopenAsk(a.id), "Back on the board for another 30 days.")}>
                      Ask again
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

// ── Settings ─────────────────────────────────────────────────────────────────────────────
// Option cards, terms with quick picks, a live preview of what members see, and a save bar that
// shows only when something changed (Ed, 2026-12-25).
export type Me = { first: string; last: string; photo: string; role: string; business: string };

const I = {
  both: "M7 7h13l-4-4M17 17H4l4 4",
  receive: "M17 7 7 17M7 8v9h9",
  give: "M7 17 17 7M8 7h9v9",
  off: "M9 5v14M15 5v14",
  free: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  flat: "M12 3v18M16.5 7.5C16 6 14.3 5 12 5c-2.8 0-4.5 1.4-4.5 3.3 0 4.4 9 2.5 9 7 0 1.9-1.8 3.4-4.5 3.4-2.4 0-4.2-1-4.7-2.7",
  percent: "M19 5 5 19M6.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  custom: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
  lock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3",
  people: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM8.5 12l2.5 2.5 4.5-5",
};

function OptionCard({ on, icon, title, note, onClick }: { on: boolean; icon: string; title: string; note?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={`flex flex-col items-start rounded-[8px] border p-3.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-(--mx-gold)/40 ${on ? "border-(--mx-gold) bg-(--mx-gold)/[0.08]" : "border-(--mx-line) bg-(--mx-field) hover:border-(--mx-line-strong)"}`}
    >
      <Ico d={icon} className={`h-[18px] w-[18px] ${on ? "text-(--mx-gold-text)" : "text-(--mx-muted)"}`} />
      <span className="mt-2 text-[14px] font-medium text-(--mx-text)">{title}</span>
      {note && <span className="mt-0.5 text-[12.5px] leading-snug text-(--mx-muted)">{note}</span>}
    </button>
  );
}

const same = (a: ReferralSettings, b: ReferralSettings) =>
  a.mode === b.mode && a.terms_kind === b.terms_kind && (a.terms_amount ?? null) === (b.terms_amount ?? null) && (a.terms_note ?? "").trim() === (b.terms_note ?? "").trim() && a.value_default === b.value_default && a.leaderboard === b.leaderboard;

function SettingsTab({ initial, me, onSaved, flash }: { initial: ReferralSettings; me: Me; onSaved: (s: ReferralSettings) => void; flash: (ok: boolean, t: string) => void }) {
  // Mounted once the settings have loaded (see the parent), so it starts from them.
  const [base, setBase] = useState<ReferralSettings>(initial);
  const [s, setS] = useState<ReferralSettings>(initial);
  const [amount, setAmount] = useState(initial.terms_amount != null ? String(initial.terms_amount) : "");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ReferralSettings>(k: K, v: ReferralSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const amt = amount ? parseFloat(amount) : null;
  const next: ReferralSettings = { ...s, terms_amount: s.terms_kind === "flat" || s.terms_kind === "percent" ? (amt != null && !Number.isNaN(amt) ? amt : null) : null };
  const dirty = !same(next, base);
  const section = `${PANEL} p-5 sm:p-6`;
  const title = "font-[family-name:var(--font-poppins)] text-[17px] font-medium text-(--mx-text)";
  const note = "mt-1 text-[14px] text-(--mx-muted)";
  const preview = termsText(next);
  const picks = s.terms_kind === "flat" ? ["250", "500", "1000"] : s.terms_kind === "percent" ? ["5", "10", "15"] : [];

  const undo = () => {
    setS(base);
    setAmount(base.terms_amount != null ? String(base.terms_amount) : "");
  };
  const save = async () => {
    if ((s.terms_kind === "flat" || s.terms_kind === "percent") && next.terms_amount == null) return flash(false, s.terms_kind === "flat" ? "Add the fee amount." : "Add the percentage.");
    if (s.terms_kind === "custom" && !s.terms_note?.trim()) return flash(false, "Write your terms in your own words.");
    setBusy(true);
    const res = await saveSettings(next);
    setBusy(false);
    if (!res.ok) return flash(false, res.error);
    setBase(next);
    onSaved(next);
  };

  return (
    <div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className={section}>
            <p className={title}>Taking part</p>
            <p className={note}>How you want to use referrals. You can change it any time.</p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" role="radiogroup" aria-label="Taking part">
              <OptionCard on={s.mode === "all"} icon={I.both} title="Give and receive" note="Send and get referrals" onClick={() => set("mode", "all")} />
              <OptionCard on={s.mode === "receive"} icon={I.receive} title="Receive only" note="Members send to you" onClick={() => set("mode", "receive")} />
              <OptionCard on={s.mode === "give"} icon={I.give} title="Give only" note="You send to others" onClick={() => set("mode", "give")} />
              <OptionCard on={s.mode === "off"} icon={I.off} title="Off" note="Your history stays" onClick={() => set("mode", "off")} />
            </div>
          </section>

          <section className={section}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className={title}>Your referral terms</p>
                <p className={note}>Optional. Members see these before they send you a referral, and both of you are reminded of them when it closes.</p>
              </div>
              {s.terms_kind !== "unset" && (
                <button type="button" onClick={() => set("terms_kind", "unset")} className="shrink-0 text-[13px] text-(--mx-faint) underline underline-offset-2 hover:text-(--mx-text)">
                  Clear
                </button>
              )}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" role="radiogroup" aria-label="Referral terms">
              <OptionCard on={s.terms_kind === "free"} icon={I.free} title="No fee" note="Goodwill" onClick={() => set("terms_kind", "free")} />
              <OptionCard on={s.terms_kind === "flat"} icon={I.flat} title="Flat fee" note="Same on every close" onClick={() => set("terms_kind", "flat")} />
              <OptionCard on={s.terms_kind === "percent"} icon={I.percent} title="Percentage" note="Of the job" onClick={() => set("terms_kind", "percent")} />
              <OptionCard on={s.terms_kind === "custom"} icon={I.custom} title="Own words" note="Write your own" onClick={() => set("terms_kind", "custom")} />
            </div>
            {picks.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <label className="sr-only" htmlFor="terms-amount">
                  {s.terms_kind === "flat" ? "Fee per closed referral" : "Percentage"}
                </label>
                <div className="relative">
                  {s.terms_kind === "flat" && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] text-(--mx-faint)">$</span>}
                  <input
                    id="terms-amount"
                    inputMode="decimal"
                    className={`w-36 rounded-[6px] border border-(--mx-line-strong) bg-(--mx-field) py-2.5 font-[family-name:var(--font-poppins)] text-[22px] font-medium text-(--mx-text) outline-none focus:border-[#d4a030] ${s.terms_kind === "flat" ? "pl-8 pr-3" : "pl-3.5 pr-9"}`}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                    placeholder={s.terms_kind === "flat" ? "500" : "10"}
                  />
                  {s.terms_kind === "percent" && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[18px] text-(--mx-faint)">%</span>}
                </div>
                {picks.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setAmount(p)}
                    className={`rounded-full border px-3.5 py-1.5 text-[13.5px] transition-colors ${amount === p ? "border-(--mx-gold) text-(--mx-gold-text)" : "border-(--mx-line-strong) text-(--mx-soft) hover:border-(--mx-gold)"}`}
                  >
                    {s.terms_kind === "flat" ? `$${Number(p).toLocaleString("en-US")}` : `${p}%`}
                  </button>
                ))}
              </div>
            )}
            {s.terms_kind !== "unset" && (
              <div className="mt-4">
                <label className={label} htmlFor="terms-note">
                  {s.terms_kind === "custom" ? "Your terms" : "Anything to add (optional)"}
                </label>
                <textarea
                  id="terms-note"
                  className={`${field} mt-2 min-h-20`}
                  maxLength={300}
                  value={s.terms_note ?? ""}
                  onChange={(e) => set("terms_note", e.target.value)}
                  placeholder={s.terms_kind === "custom" ? "For example: a free session for every referral that books." : "For example: paid within 30 days of the job starting."}
                />
              </div>
            )}
            <p className="mt-3 text-[13px] text-(--mx-faint)">Fees are agreed between members. SoundPlex keeps the record and sends the reminder, and never handles the money.</p>
          </section>

          <section className={section}>
            <p className={title}>Deal values</p>
            <p className={note}>Who sees what a closed referral was worth, by default. You can change it on each one.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Who sees a deal value">
              <OptionCard on={s.value_default === "private"} icon={I.lock} title="Just me" note="Only you see it" onClick={() => set("value_default", "private")} />
              <OptionCard on={s.value_default === "shared"} icon={I.people} title="Me and the referrer" note="The member who sent it sees it too" onClick={() => set("value_default", "shared")} />
              <OptionCard on={s.value_default === "totals"} icon={I.chart} title="Count in totals" note="Also in the Collective’s anonymous totals" onClick={() => set("value_default", "totals")} />
            </div>
          </section>

          <section className={section}>
            <button type="button" role="switch" aria-checked={s.leaderboard} onClick={() => set("leaderboard", !s.leaderboard)} className="flex w-full items-start justify-between gap-4 text-left">
              <span>
                <span className={`${title} block`}>Show me in Top connectors</span>
                <span className={`${note} block`}>A members-only list of who sends the most referrals that close. Off by default.</span>
              </span>
              <span className={`relative mt-1 h-6 w-10 shrink-0 rounded-[4px] transition-colors ${s.leaderboard ? "bg-[#d4a030]" : "bg-(--mx-line-strong)"}`} aria-hidden>
                <span className={`absolute top-1 h-4 w-4 rounded-[3px] bg-white shadow transition-all ${s.leaderboard ? "left-5" : "left-1"}`} />
              </span>
            </button>
          </section>

          <section className={section}>
            <p className={title}>Your privacy</p>
            <ul className="mt-3 space-y-2.5 text-[14px] text-(--mx-soft)">
              {[
                "Among members, only you and the other member on it see a referral.",
                "Details about the person you refer are seen only by the two of you.",
                "Nothing about referrals, terms or fees is ever shown on the public website.",
                "SoundPlex can see referral records in its admin dashboard: who referred whom, the step and the terms. A value shows there only if you chose to count it, and contact details are never shown.",
              ].map((t) => (
                <li key={t} className="flex gap-3">
                  <Ico d={I.shield} className="mt-0.5 h-4 w-4 shrink-0 text-(--mx-gold-text)" />
                  {t}
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* The live preview: what other members see. */}
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <section className={section}>
            <p className={EYEBROW}>What members see</p>
            <p className="mt-1 text-[13.5px] text-(--mx-muted)">On your profile and in the referral form.</p>
            {next.mode === "give" || next.mode === "off" ? (
              <p className="mt-4 rounded-[6px] border border-(--mx-line) bg-(--mx-field) p-4 text-[14px] text-(--mx-muted)">You won’t appear when members make a referral, because you’re not receiving them.</p>
            ) : (
              <div className="mt-4 rounded-[6px] border border-(--mx-gold)/50 bg-(--mx-gold)/10 p-4">
                <div className="flex items-center gap-3">
                  <Avatar photo={me.photo} name={me.first} size={38} />
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-medium">{fullName(me.first, me.last)}</p>
                    <p className="truncate text-[13px] text-(--mx-muted)">{[me.role, me.business].filter(Boolean).join(" · ")}</p>
                  </div>
                </div>
                <p className="mt-3 text-[13.5px] text-(--mx-soft)">
                  <span className="text-(--mx-faint)">Their referral terms: </span>
                  {preview ?? "They haven’t set any terms. Agree between you."}
                </p>
              </div>
            )}
            <p className={`${EYEBROW} mt-6`}>On Top connectors</p>
            <p className="mt-1 text-[13.5px] text-(--mx-muted)">On the Referrals overview, for members only.</p>
            {next.leaderboard ? (
              <div className="mt-3 flex items-center gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-(--mx-gold) text-[11.5px] font-semibold text-[#141414]">1</span>
                <Avatar photo={me.photo} name={me.first} size={28} />
                <span className="min-w-0 flex-1 truncate text-[14.5px]">{fullName(me.first, me.last)}</span>
                <span className="text-[13px] text-(--mx-muted)">listed</span>
              </div>
            ) : (
              <p className="mt-2 text-[14px] text-(--mx-muted)">You’re not listed.</p>
            )}
          </section>
        </aside>
      </div>

      {/* Shows only when something changed. */}
      {dirty && (
        <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 mt-6 md:bottom-6">
          <div className="flex items-center gap-3 rounded-[8px] border border-(--mx-gold)/45 bg-(--mx-pop) px-4 py-3 shadow-lg">
            <span className="h-2 w-2 rounded-full bg-(--mx-gold)" aria-hidden="true" />
            <span className="flex-1 text-[14.5px]">Unsaved changes</span>
            <button type="button" className={btnLine} onClick={undo} disabled={busy}>
              Undo
            </button>
            <button type="button" className={btnGold} onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
