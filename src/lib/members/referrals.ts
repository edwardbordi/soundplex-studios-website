"use client";

import { membersBrowser } from "./browser";

/**
 * Referrals between members (Ed, 2026-12-25). Private: a referral is read only by its giver and
 * receiver, through the database's my_referrals(), which hides the deal value from the giver
 * unless the receiver shared it. Nothing here is ever shown on the public site.
 * See supabase/migrations/20261225000001_member_referrals.sql.
 */
export type ReferralMode = "all" | "receive" | "give" | "off";
export type TermsKind = "unset" | "free" | "flat" | "percent" | "custom";
export type ValueVisibility = "private" | "shared" | "totals";
export type Stage = "made" | "connected" | "talking" | "closed" | "not_fit";
export type RefKind = "client" | "intro";

export type ReferralSettings = {
  mode: ReferralMode;
  terms_kind: TermsKind;
  terms_amount: number | null;
  terms_note: string | null;
  value_default: ValueVisibility;
  leaderboard: boolean;
};
export const DEFAULT_SETTINGS: ReferralSettings = { mode: "all", terms_kind: "unset", terms_amount: null, terms_note: null, value_default: "private", leaderboard: false };

export type Referral = {
  id: string;
  kind: RefKind;
  direction: "given" | "received";
  other_id: string;
  other_first: string;
  other_last: string;
  other_photo: string | null;
  prospect_name: string;
  prospect_contact: string | null;
  prospect_consent: boolean;
  note: string | null;
  terms: string | null;
  stage: Stage;
  value_cents: number | null;
  value_visibility: ValueVisibility;
  fee_paid_at: string | null;
  thanks_note: string | null;
  thanked_at: string | null;
  created_at: string;
  connected_at: string | null;
  closed_at: string | null;
  updated_at: string;
  ask_body: string | null;
};

export type Target = { id: string; first_name: string; last_name: string; photo_url: string | null; role: string; business: string; offers: string; looking: string; terms: string | null };
export type Notice = { id: string; referral_id: string | null; kind: string; body: string; created_at: string; read_at: string | null };
export type Ask = { id: string; member_id: string; body: string; created_at: string; closed_at: string | null };
export type Connector = { id: string; first_name: string; last_name: string; photo_url: string | null; given: number; closed: number };

export const STAGES: { id: Stage; label: string }[] = [
  { id: "made", label: "Sent" },
  { id: "connected", label: "Connected" },
  { id: "talking", label: "Talking" },
  { id: "closed", label: "Closed" },
  { id: "not_fit", label: "Not a fit" },
];
export const stageLabel = (s: Stage) => STAGES.find((x) => x.id === s)?.label ?? s;

/** Fired when notices are read, so the menu badge updates at once. */
export const REFERRALS_READ_EVENT = "sp-referrals-read";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const NOT_ON = "Referrals aren’t switched on yet.";
const friendly = (m = "") =>
  /not taking referrals/i.test(m)
    ? "They aren’t taking referrals right now."
    : /not giving/i.test(m)
      ? "Your settings say you don’t give referrals. Change that in Referrals → Settings."
      : /needs consent/i.test(m)
        ? "Tick the box to confirm they asked you to connect them."
        : /not an active/i.test(m)
          ? "Your membership is paused."
          : /could not find the function|does not exist|schema cache/i.test(m)
            ? NOT_ON
            : "That didn’t save. Try again in a moment.";

export async function loadSettings(): Promise<ReferralSettings | null> {
  const sb = membersBrowser();
  if (!sb) return null;
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await sb.from("referral_settings").select("mode, terms_kind, terms_amount, terms_note, value_default, leaderboard").eq("member_id", auth.user.id).maybeSingle();
  if (error) return null;
  return data ? { ...DEFAULT_SETTINGS, ...(data as ReferralSettings), terms_amount: data.terms_amount == null ? null : Number(data.terms_amount) } : DEFAULT_SETTINGS;
}

export async function saveSettings(s: ReferralSettings): Promise<Result> {
  const sb = membersBrowser();
  if (!sb) return { ok: false, error: NOT_ON };
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { ok: false, error: "Please sign in again." };
  const { error } = await sb
    .from("referral_settings")
    .upsert({ member_id: auth.user.id, ...s, terms_note: s.terms_note?.trim() || null, updated_at: new Date().toISOString() }, { onConflict: "member_id" });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}

export async function myReferrals(): Promise<Referral[] | null> {
  const sb = membersBrowser();
  if (!sb) return null;
  const { data, error } = await sb.rpc("my_referrals");
  return error ? null : ((data ?? []) as Referral[]).map((r) => ({ ...r, value_cents: r.value_cents == null ? null : Number(r.value_cents) }));
}

export async function referralTargets(): Promise<Target[]> {
  const sb = membersBrowser();
  if (!sb) return [];
  const { data } = await sb.rpc("referral_targets");
  return (data ?? []) as Target[];
}

export async function makeReferral(input: { receiver: string; kind: RefKind; prospect: string; contact: string; consent: boolean; note: string; ask?: string | null }): Promise<Result<{ id: string }>> {
  const sb = membersBrowser();
  if (!sb) return { ok: false, error: NOT_ON };
  const { data, error } = await sb.rpc("make_referral", {
    receiver: input.receiver,
    ref_kind: input.kind,
    prospect: input.prospect,
    contact: input.contact,
    consent: input.consent,
    ref_note: input.note,
    ask: input.ask ?? null,
  });
  if (error || typeof data !== "string") return { ok: false, error: friendly(error?.message) };
  return { ok: true, id: data };
}

async function call(fn: string, args: Record<string, unknown>): Promise<Result> {
  const sb = membersBrowser();
  if (!sb) return { ok: false, error: NOT_ON };
  const { error } = await sb.rpc(fn, args);
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}
export const setStage = (ref: string, stage: Stage) => call("set_referral_stage", { ref, new_stage: stage });
export const setValue = (ref: string, cents: number | null, vis: ValueVisibility) => call("set_referral_value", { ref, cents, vis });
export const markFeePaid = (ref: string, paid: boolean) => call("mark_referral_fee_paid", { ref, paid });
export const thankReferral = (ref: string, msg: string) => call("thank_referral", { ref, msg });

export async function refreshNudges() {
  const sb = membersBrowser();
  if (sb) await sb.rpc("refresh_referral_nudges");
}

export async function loadNotices(): Promise<Notice[]> {
  const sb = membersBrowser();
  if (!sb) return [];
  const { data } = await sb.from("referral_notices").select("id, referral_id, kind, body, created_at, read_at").order("created_at", { ascending: false }).limit(30);
  return (data ?? []) as Notice[];
}

export async function unreadNotices(): Promise<number> {
  const sb = membersBrowser();
  if (!sb) return 0;
  const { count } = await sb.from("referral_notices").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
}

export async function markNoticesRead() {
  const sb = membersBrowser();
  if (!sb) return;
  await sb.rpc("mark_referral_notices_read");
  window.dispatchEvent(new Event(REFERRALS_READ_EVENT));
}

export async function topConnectors(): Promise<Connector[]> {
  const sb = membersBrowser();
  if (!sb) return [];
  const { data } = await sb.rpc("top_connectors");
  return (data ?? []) as Connector[];
}

// ── Asks board ──
/** Asks stay on the board for 30 days, then close themselves (the asker can post it again). */
export const ASK_DAYS = 30;
const askCutoff = () => new Date(Date.now() - ASK_DAYS * 86_400_000).toISOString();
export type BoardAsk = Ask & { first_name: string; last_name: string; photo_url: string | null; role: string; business: string; answers: number };

export async function loadAsks(): Promise<{ open: BoardAsk[]; mineOld: BoardAsk[] }> {
  const sb = membersBrowser();
  if (!sb) return { open: [], mineOld: [] };
  const { data: auth } = await sb.auth.getUser();
  const me = auth.user?.id ?? "";
  const [{ data }, { data: counts }] = await Promise.all([
    sb.from("referral_asks").select("id, member_id, body, created_at, closed_at, members(first_name, last_name, photo_url, role, business)").order("created_at", { ascending: false }).limit(100),
    sb.rpc("ask_answer_counts"),
  ]);
  const n = new Map(((counts ?? []) as { ask_id: string; answers: number }[]).map((c) => [c.ask_id, c.answers]));
  type M = { first_name: string; last_name: string; photo_url: string | null; role?: string; business?: string };
  type Row = Ask & { members: M | M[] | null };
  const all = ((data ?? []) as Row[]).map(({ members, ...a }) => {
    const m = Array.isArray(members) ? members[0] : members;
    return { ...a, first_name: m?.first_name ?? "", last_name: m?.last_name ?? "", photo_url: m?.photo_url ?? null, role: m?.role ?? "", business: m?.business ?? "", answers: n.get(a.id) ?? 0 };
  });
  const cut = askCutoff();
  return {
    open: all.filter((a) => !a.closed_at && a.created_at >= cut),
    // Your own asks that ran out or that you closed, to post again in one tap.
    mineOld: all.filter((a) => a.member_id === me && (a.closed_at || a.created_at < cut)).slice(0, 5),
  };
}

export async function postAsk(body: string): Promise<Result> {
  const sb = membersBrowser();
  if (!sb) return { ok: false, error: NOT_ON };
  const { error } = await sb.from("referral_asks").insert({ body: body.trim().slice(0, 300) });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}

export async function closeAsk(id: string): Promise<Result> {
  const sb = membersBrowser();
  if (!sb) return { ok: false, error: NOT_ON };
  const { error } = await sb.from("referral_asks").update({ closed_at: new Date().toISOString() }).eq("id", id);
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}

/** Change the words of one of your asks. */
export async function editAsk(id: string, body: string): Promise<Result> {
  const sb = membersBrowser();
  if (!sb) return { ok: false, error: NOT_ON };
  const { error } = await sb.from("referral_asks").update({ body: body.trim().slice(0, 300) }).eq("id", id);
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}

/** Put one of your old asks back on the board, as new. */
export async function reopenAsk(id: string): Promise<Result> {
  const sb = membersBrowser();
  if (!sb) return { ok: false, error: NOT_ON };
  const { error } = await sb.from("referral_asks").update({ closed_at: null, created_at: new Date().toISOString() }).eq("id", id);
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}

// New asks since you last opened the board, for the menu badge (remembered in this browser).
const SEEN_KEY = "sp-asks-seen";
export function markAsksSeen() {
  try {
    localStorage.setItem(SEEN_KEY, new Date().toISOString());
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event(REFERRALS_READ_EVENT));
}
export async function newAsksCount(): Promise<number> {
  const sb = membersBrowser();
  if (!sb) return 0;
  let seen: string | null = null;
  try {
    seen = localStorage.getItem(SEEN_KEY);
  } catch {
    /* private mode */
  }
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return 0;
  const since = seen && seen > askCutoff() ? seen : askCutoff();
  const { count } = await sb.from("referral_asks").select("id", { count: "exact", head: true }).is("closed_at", null).gt("created_at", since).neq("member_id", auth.user.id);
  return count ?? 0;
}

// ── Formatting ──
export const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** Members who might fit what the prospect needs: words in common with their offers, role and business. */
export function suggest(targets: Target[], need: string): Target[] {
  const words = need
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3);
  if (!words.length) return [];
  return targets
    .map((t) => {
      const hay = `${t.offers} ${t.role} ${t.business}`.toLowerCase();
      return { t, score: words.filter((w) => hay.includes(w)).length };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.t);
}
