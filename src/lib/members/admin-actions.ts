"use server";

import { revalidatePath } from "next/cache";
import { studio } from "../admin/studio";
import { membersAdmin, membersAdminConfigured } from "./server";
import { AUTH_LANDING, type MemberRow } from "./env";
import { formatPhone } from "../phone";
import { inviteData, origin, sendInvite } from "./invite-core";
import { addLevelsById, addRosterLevels } from "./level-assign";

/**
 * Studio's Members screen (Ed, 2026-10-28). Invitation only: George (or his team) invites a member
 * after checking the membership is paid; the member gets an email, clicks it, and is signed in.
 *
 * EVERY action re-checks Studio's admin session FIRST (studio.requireAdmin(); it throws when the
 * person isn't signed in to Studio for this site), and only then uses the service-role key.
 */
export type MembersResult = { ok: true; message?: string } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;


/** A member row plus their sign-in state, for Studio's list. */
export type AdminMember = MemberRow & {
  /** Invited, but hasn't finished setting up (no password chosen yet). */
  pending: boolean;
  last_sign_in_at: string | null;
};

export async function listMembers(): Promise<{ ok: true; members: AdminMember[] } | { ok: false; error: string }> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "not-configured" };
  const admin = membersAdmin();
  const [{ data, error }, users] = await Promise.all([
    admin.from("members").select("*").order("created_at", { ascending: false }),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  if (error) return { ok: false, error: error.message };
  const byId = new Map((users.data?.users ?? []).map((u) => [u.id, u]));
  const members = ((data ?? []) as MemberRow[]).map((m) => {
    const u = byId.get(m.id);
    return { ...m, pending: !u?.user_metadata?.password_set, last_sign_in_at: u?.last_sign_in_at ?? null };
  });
  return { ok: true, members };
}

const landing = async (query: string) => `${await origin()}${AUTH_LANDING}?${query}`;

/**
 * Resend an invite (Ed, 2026-11-07) to someone who hasn't finished setting up. If they've never
 * opened the first one, it's the same invite email again. If they opened it but never chose a
 * password (or Supabase won't re-invite), they get a sign-in link instead, which lands on
 * "Set up your account" just the same.
 */
export async function resendInvite(id: string): Promise<MembersResult> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  const admin = membersAdmin();
  const { data: m } = await admin.from("members").select("email, first_name").eq("id", id).maybeSingle();
  if (!m?.email) return { ok: false, error: "Couldn’t find that member." };
  const redirectTo = await landing(`next=${encodeURIComponent("/members")}`);

  const { data: u } = await admin.auth.admin.getUserById(id);
  if (u.user?.user_metadata?.password_set) return { ok: false, error: `${m.first_name || m.email} has already set up their account. Send a password reset instead.` };

  if (!u.user?.email_confirmed_at) {
    const { error } = await admin.auth.admin.inviteUserByEmail(m.email, { redirectTo, data: await inviteData(m.first_name) });
    if (!error) return { ok: true, message: `Invite sent again to ${m.email}.` };
  }
  const { error } = await admin.auth.signInWithOtp({ email: m.email, options: { shouldCreateUser: false, emailRedirectTo: redirectTo } });
  if (error) return { ok: false, error: /rate|seconds/i.test(error.message) ? "An email was just sent. Wait a minute and try again." : `Couldn’t send it: ${error.message}` };
  return { ok: true, message: `A fresh sign-in link is on its way to ${m.email}. It takes them to “Set up your account”.` };
}

/**
 * An invite link for a member who was invited but hasn't set up their account yet (Ed, 2026-12-27),
 * for George to text or send himself when the invite email didn't arrive. Uses the same links as
 * the Waiting to join list: their row there is made (or reused) already marked invited, so the
 * link signs them straight in to "Set up your account" (lib/members/join-actions.ts).
 */
export async function memberInviteLink(id: string): Promise<{ ok: true; link: string; expires: string; name: string } | { ok: false; error: string }> {
  const session = await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  const admin = membersAdmin();
  const { data: m } = await admin.from("members").select("id, email, first_name, last_name, phone, business").eq("id", id).maybeSingle();
  if (!m?.email) return { ok: false, error: "Couldn’t find that member." };
  const { data: u } = await admin.auth.admin.getUserById(id);
  if (u.user?.user_metadata?.password_set) return { ok: false, error: `${m.first_name || m.email} has already set up their account. Send a password reset instead.` };
  const { data: row, error } = await admin
    .from("member_roster")
    .upsert(
      { email: String(m.email).toLowerCase(), first_name: m.first_name ?? "", last_name: m.last_name ?? "", phone: m.phone ?? null, business: m.business ?? "", imported_by: session.user.email ?? "Studio", invited_at: new Date().toISOString(), member_id: id, last_error: null },
      { onConflict: "email" },
    )
    .select("id")
    .single();
  if (error || !row) return { ok: false, error: error?.message ?? "Couldn’t make the link." };
  const res = await inviteLinks([row.id as string]);
  if (!res.ok) return res;
  return { ok: true, link: res.links[0].link, expires: res.links[0].expires, name: (m.first_name as string) || (m.email as string) };
}

/** Send a member the "choose a new password" email (Ed, 2026-11-07). */
export async function sendPasswordReset(id: string): Promise<MembersResult> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  const admin = membersAdmin();
  const { data: m } = await admin.from("members").select("email, first_name").eq("id", id).maybeSingle();
  if (!m?.email) return { ok: false, error: "Couldn’t find that member." };
  const { error } = await admin.auth.resetPasswordForEmail(m.email, {
    redirectTo: await landing(`reset=1&next=${encodeURIComponent("/members")}`),
  });
  if (error) return { ok: false, error: /rate|seconds/i.test(error.message) ? "An email was just sent. Wait a minute and try again." : `Couldn’t send it: ${error.message}` };
  return { ok: true, message: `Password reset sent to ${m.email}. The link lets them choose a new password.` };
}

export async function inviteMember(form: FormData): Promise<MembersResult> {
  const session = await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };

  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const first = String(form.get("first_name") ?? "").trim().slice(0, 60);
  const last = String(form.get("last_name") ?? "").trim().slice(0, 60);
  const role = String(form.get("role") ?? "").trim().slice(0, 80);
  // Phone (Ed, 2026-12-21): members-only contact detail; the member can change it in the wizard.
  const phone = formatPhone(String(form.get("phone") ?? "")) || null;
  const business = String(form.get("business") ?? "").trim().slice(0, 120);
  if (!EMAIL_RE.test(email)) return { ok: false, error: "That email doesn’t look right." };
  if (!first) return { ok: false, error: "Add their first name." };

  const res = await sendInvite({ email, first, last, role, phone, business }, session.user.email ?? "Studio");
  // Levels ticked on the invite form (Ed, 2026-12-27).
  if (res.ok) await addLevelsById(res.memberId, form.getAll("level_ids").map(String).filter(Boolean));
  revalidatePath("/admin/collective");
  return res.ok ? { ok: true, message: res.message } : res;
}

/**
 * Invite by link instead of email (Ed, 2026-12-27): the same form as "Invite member", but nothing
 * is emailed. The person goes on the "Waiting to join" list (with their level), and George gets
 * their own invite link to send himself. They join when they open it (lib/members/join-actions.ts).
 */
export async function inviteByLink(form: FormData): Promise<{ ok: true; link: string; expires: string; name: string } | { ok: false; error: string }> {
  const session = await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const first = String(form.get("first_name") ?? "").trim().slice(0, 60);
  const last = String(form.get("last_name") ?? "").trim().slice(0, 60);
  const phone = formatPhone(String(form.get("phone") ?? "")) || null;
  const business = String(form.get("business") ?? "").trim().slice(0, 120);
  if (!EMAIL_RE.test(email)) return { ok: false, error: "That email doesn’t look right." };
  if (!first) return { ok: false, error: "Add their first name." };
  const admin = membersAdmin();

  const { data: member } = await admin.from("members").select("id").eq("email", email).maybeSingle();
  if (member) return { ok: false, error: `${email} is already a member. To help them sign in, use Send password reset in their row’s menu.` };

  // Their level goes with them, by name (the list stores names, as an imported file does).
  const levelId = String(form.get("level_ids") ?? "");
  let levels = "";
  if (levelId) {
    const { data: lv } = await admin.from("member_levels").select("name").eq("id", levelId).maybeSingle();
    levels = (lv?.name as string | undefined) ?? "";
  }
  const row = { email, first_name: first, last_name: last, phone, business, imported_by: session.user.email ?? "Studio", last_error: null, invited_at: null, member_id: null };
  let { data: saved, error } = await admin.from("member_roster").upsert({ ...row, levels }, { onConflict: "email" }).select("id").single();
  if (error && /levels/.test(error.message)) ({ data: saved, error } = await admin.from("member_roster").upsert(row, { onConflict: "email" }).select("id").single());
  if (error || !saved) return { ok: false, error: error?.message ?? "Couldn’t add them to the list." };

  const res = await inviteLinks([saved.id as string]);
  revalidatePath("/admin/collective");
  if (!res.ok) return res;
  const l = res.links[0];
  return { ok: true, link: l.link, expires: l.expires, name: first };
}

// ── The imported list: people waiting to be invited (Ed, 2026-12-22) ─────────────────────────

/** One person on the "not invited yet" list. */
export type RosterRow = { id: string; email: string; first_name: string; last_name: string; phone: string | null; business: string; created_at: string; last_error: string | null; invite_expires_at?: string | null };
/** One row from a CSV, as Studio's import sends it. */
export type RosterInput = { first_name: string; last_name: string; email: string; phone: string; business: string; levels?: string };

/** Everyone imported and not invited yet. `missing` = the roster migration hasn't run. */
export async function listRoster(): Promise<{ ok: true; rows: RosterRow[] } | { ok: false; error: string }> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "not-configured" };
  const { data, error } = await membersAdmin()
    .from("member_roster")
    .select("id, email, first_name, last_name, phone, business, created_at, last_error, invite_expires_at")
    .is("invited_at", null)
    .order("first_name");
  // Before the invite-link migration runs, the list still loads (just without the link column).
  if (error && /invite_expires_at/.test(error.message)) {
    const plain = await membersAdmin()
      .from("member_roster")
      .select("id, email, first_name, last_name, phone, business, created_at, last_error")
      .is("invited_at", null)
      .order("first_name");
    if (!plain.error) return { ok: true, rows: (plain.data ?? []) as RosterRow[] };
  }
  if (error) return { ok: false, error: /member_roster|does not exist|schema cache/i.test(error.message) ? "missing" : error.message };
  return { ok: true, rows: (data ?? []) as RosterRow[] };
}

/**
 * Add imported people to the list. NO email goes out and no login is created. Skips anyone who's
 * already a member; someone already on the list (not invited yet) gets their details refreshed.
 */
export async function importRoster(rows: RosterInput[]): Promise<{ ok: true; added: number; updated: number; skipped: string[] } | { ok: false; error: string }> {
  const session = await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  if (!Array.isArray(rows) || rows.length === 0) return { ok: false, error: "Nothing to import." };
  if (rows.length > 1000) return { ok: false, error: "That’s over 1,000 rows. Split the file." };
  const admin = membersAdmin();

  const clean = rows
    .map((r) => ({
      email: String(r.email ?? "").trim().toLowerCase(),
      first_name: String(r.first_name ?? "").trim().slice(0, 60),
      last_name: String(r.last_name ?? "").trim().slice(0, 60),
      phone: formatPhone(String(r.phone ?? "")) || null,
      business: String(r.business ?? "").trim().slice(0, 120),
      levels: String(r.levels ?? "").trim().slice(0, 300),
    }))
    .filter((r) => EMAIL_RE.test(r.email) && r.first_name);
  const emails = [...new Set(clean.map((r) => r.email))];

  const [{ data: members }, { data: listed, error: listErr }] = await Promise.all([
    admin.from("members").select("email").in("email", emails),
    admin.from("member_roster").select("email, invited_at").in("email", emails),
  ]);
  if (listErr) return { ok: false, error: /member_roster|does not exist|schema cache/i.test(listErr.message) ? "Run the member list migration first (20261222000001)." : listErr.message };
  const isMember = new Set((members ?? []).map((m) => String(m.email).toLowerCase()));
  const onList = new Map((listed ?? []).map((m) => [String(m.email).toLowerCase(), m.invited_at as string | null]));

  const skipped: string[] = [];
  const seen = new Set<string>();
  const upserts = clean.filter((r) => {
    if (seen.has(r.email)) return false;
    seen.add(r.email);
    if (isMember.has(r.email) || onList.get(r.email)) {
      skipped.push(r.email);
      return false;
    }
    return true;
  });
  if (upserts.length) {
    const rowsOut = upserts.map((r) => ({ ...r, imported_by: session.user.email ?? "Studio", last_error: null }));
    let { error } = await admin.from("member_roster").upsert(rowsOut, { onConflict: "email" });
    // Before the member levels migration there's no levels column: import without it.
    if (error && /levels/.test(error.message)) ({ error } = await admin.from("member_roster").upsert(rowsOut.map(({ levels: _l, ...r }) => (void _l, r)), { onConflict: "email" }));
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath("/admin/collective");
  const updated = upserts.filter((r) => onList.has(r.email)).length;
  return { ok: true, added: upserts.length - updated, updated, skipped };
}

/** Invite ONE person from the list (Studio calls this once per person, so it can show progress). */
export async function inviteFromRoster(id: string): Promise<MembersResult> {
  const session = await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  const admin = membersAdmin();
  const { data: r } = await admin.from("member_roster").select("email, first_name, last_name, phone, business, invited_at").eq("id", id).maybeSingle();
  if (!r) return { ok: false, error: "That person isn’t on the list any more." };
  if (r.invited_at) return { ok: true, message: `${r.first_name || r.email} was already invited.` };

  const res = await sendInvite(
    { email: r.email, first: r.first_name, last: r.last_name, role: "", phone: r.phone, business: r.business ?? "" },
    session.user.email ?? "Studio",
  );
  if (!res.ok) {
    await admin.from("member_roster").update({ last_error: res.error }).eq("id", id);
    return res;
  }
  await admin.from("member_roster").update({ invited_at: new Date().toISOString(), member_id: res.memberId, last_error: null }).eq("id", id);
  await addRosterLevels(id, res.memberId);
  return { ok: true, message: res.message };
}

/** Take someone off the list (never invited, so there's nothing else to undo). */
export async function removeFromRoster(id: string): Promise<MembersResult> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  const { error } = await membersAdmin().from("member_roster").delete().eq("id", id).is("invited_at", null);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** After a batch: refresh Studio's lists once instead of after every single invite. */
export async function refreshMembersPage(): Promise<MembersResult> {
  await studio.requireAdmin();
  revalidatePath("/admin/collective");
  return { ok: true };
}

export async function setMemberStatus(id: string, status: "active" | "paused"): Promise<MembersResult> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  const admin = membersAdmin();
  const { error } = await admin.from("members").update({ status }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  // Pausing also clears where they're checked in, so they vanish from "who's here" at once.
  if (status === "paused") await admin.from("check_ins").delete().eq("member_id", id);
  revalidatePath("/admin/collective");
  return { ok: true };
}

/**
 * George's decision on a member's request to be on the public Connection Wall (Ed, 2026-12-21:
 * "george must approve first"). Approved = they show on the wall straight from their own profile
 * (portrait, name, role, line, offer, looking), within a few minutes. 'pending' puts it back in
 * the queue (an undo). Only for members who asked (on_wall); members can't set wall_review.
 */
export async function reviewWall(id: string, decision: "approved" | "declined" | "pending"): Promise<MembersResult> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  const admin = membersAdmin();
  const { data: m } = await admin.from("members").select("first_name, email, on_wall").eq("id", id).maybeSingle();
  if (!m) return { ok: false, error: "Couldn’t find that member." };
  if (decision === "approved" && !m.on_wall) return { ok: false, error: `${m.first_name || m.email} hasn’t asked to be on the wall.` };
  const { error } = await admin.from("members").update({ wall_review: decision === "pending" ? null : decision }).eq("id", id);
  if (error) return { ok: false, error: /wall_review/.test(error.message) ? "Run the member onboarding migration first (20261221000001)." : error.message };
  revalidatePath("/admin/collective");
  revalidatePath("/");
  revalidatePath("/membership");
  const who = m.first_name || m.email;
  return {
    ok: true,
    message: decision === "approved" ? `${who} is on the public wall.` : decision === "declined" ? `${who} won’t be on the wall.` : `${who} is back in the queue.`,
  };
}

/**
 * George's order for the public Connection Wall (Ed, 2026-12-24): the member ids, first place
 * first, as he dragged them in Studio → Members → Wall order.
 */
export async function setWallOrder(ids: string[]): Promise<MembersResult> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  if (!Array.isArray(ids) || ids.length > 500 || ids.some((id) => typeof id !== "string")) return { ok: false, error: "That order didn’t look right. Reload and try again." };
  const admin = membersAdmin();
  const results = await Promise.all(ids.map((id, i) => admin.from("members").update({ wall_order: i + 1 }).eq("id", id)));
  const failed = results.find((r) => r.error);
  if (failed?.error) return { ok: false, error: /wall_order/.test(failed.error.message) ? "Run the wall order migration first (20261224000001)." : failed.error.message };
  const { forgetWallCache } = await import("./members");
  forgetWallCache();
  revalidatePath("/admin/collective");
  revalidatePath("/");
  revalidatePath("/membership");
  return { ok: true, message: "Wall order saved. The public wall shows it now." };
}

/**
 * The referrals report for Studio → Members → Referrals (Ed, 2026-12-25): the totals, the last six
 * months, the opted-in top connectors, and every referral in one table. Deal values show only
 * where the member chose to count them; the referred person's contact details are never included.
 * Inside Studio only, never on the public website.
 */
export type ReferralRow = {
  id: string;
  createdAt: string;
  kind: "client" | "intro";
  giver: string;
  receiver: string;
  prospect: string;
  stage: string;
  terms: string | null;
  feePaidAt: string | null;
  /** Only when the member chose to count it; otherwise null. */
  valueCents: number | null;
  valuePrivate: boolean;
  closedAt: string | null;
  thanked: boolean;
};
export type ReferralReport = {
  made: number;
  connected: number;
  talking: number;
  closed: number;
  notFit: number;
  open: number;
  feesPaid: number;
  valueCents: number;
  valueCount: number;
  thisMonth: number;
  months: { label: string; sent: number; closed: number }[];
  top: { name: string; given: number; closed: number }[];
  rows: ReferralRow[];
};

export async function referralReport(): Promise<{ ok: true; report: ReferralReport } | { ok: false; error: string }> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "not-configured" };
  const admin = membersAdmin();
  const { data, error } = await admin
    .from("referrals")
    .select("id, kind, giver_id, receiver_id, prospect_name, stage, terms, connected_at, fee_paid_at, value_cents, value_visibility, created_at, closed_at, thanked_at")
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error) return { ok: false, error: /referrals/.test(error.message) ? "Run the referrals migration first (20261225000001)." : error.message };
  type Raw = { id: string; kind: "client" | "intro"; giver_id: string; receiver_id: string; prospect_name: string; stage: string; terms: string | null; connected_at: string | null; fee_paid_at: string | null; value_cents: number | null; value_visibility: string; created_at: string; closed_at: string | null; thanked_at: string | null };
  const raw = (data ?? []) as Raw[];

  const ids = [...new Set(raw.flatMap((r) => [r.giver_id, r.receiver_id]))];
  const { data: names } = ids.length ? await admin.from("members").select("id, first_name, last_name").in("id", ids) : { data: [] };
  const nameOf = new Map(((names ?? []) as { id: string; first_name: string; last_name: string }[]).map((m) => [m.id, [m.first_name, m.last_name].filter(Boolean).join(" ") || "A member"]));

  const counts = (r: Raw) => r.value_visibility === "totals" && r.value_cents != null;
  const counted = raw.filter((r) => r.stage === "closed" && counts(r) && r.value_cents);

  // The last six months, oldest first.
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const inMonth = (iso: string | null) => {
      if (!iso) return false;
      const x = new Date(iso);
      return `${x.getFullYear()}-${x.getMonth()}` === key;
    };
    return { label: d.toLocaleDateString("en-US", { month: "short" }), sent: raw.filter((r) => inMonth(r.created_at)).length, closed: raw.filter((r) => inMonth(r.closed_at)).length };
  });

  // Top connectors: only members who switched it on in their own settings.
  const { data: opted } = await admin.from("referral_settings").select("member_id").eq("leaderboard", true);
  const on = new Set(((opted ?? []) as { member_id: string }[]).map((x) => x.member_id));
  const by = new Map<string, { given: number; closed: number }>();
  for (const r of raw) {
    if (!on.has(r.giver_id)) continue;
    const t = by.get(r.giver_id) ?? { given: 0, closed: 0 };
    t.given++;
    if (r.stage === "closed") t.closed++;
    by.set(r.giver_id, t);
  }
  const top = [...by.entries()]
    .map(([id, t]) => ({ name: nameOf.get(id) ?? "A member", ...t }))
    .sort((a, b) => b.closed - a.closed || b.given - a.given)
    .slice(0, 10);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  return {
    ok: true,
    report: {
      made: raw.length,
      connected: raw.filter((r) => r.connected_at).length,
      talking: raw.filter((r) => r.stage === "talking").length,
      closed: raw.filter((r) => r.stage === "closed").length,
      notFit: raw.filter((r) => r.stage === "not_fit").length,
      open: raw.filter((r) => r.stage === "made" || r.stage === "connected" || r.stage === "talking").length,
      feesPaid: raw.filter((r) => r.fee_paid_at).length,
      valueCents: counted.reduce((a, r) => a + Number(r.value_cents ?? 0), 0),
      valueCount: counted.length,
      thisMonth: raw.filter((r) => r.created_at >= monthStart).length,
      months,
      top,
      rows: raw.map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        kind: r.kind,
        giver: nameOf.get(r.giver_id) ?? "A member",
        receiver: nameOf.get(r.receiver_id) ?? "A member",
        prospect: r.prospect_name,
        stage: r.stage,
        terms: r.terms,
        feePaidAt: r.fee_paid_at,
        valueCents: counts(r) ? Number(r.value_cents) : null,
        valuePrivate: r.value_cents != null && !counts(r),
        closedAt: r.closed_at,
        thanked: !!r.thanked_at,
      })),
    },
  };
}

export async function removeMember(id: string): Promise<MembersResult> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  // Deleting the login cascades to their profile, check-ins and RSVPs.
  const { error } = await membersAdmin().auth.admin.deleteUser(id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin/collective");
  return { ok: true };
}

// ── Invite links (Ed, 2026-12-21): George sends each person their own link himself ───────────

const LINK_DAYS = 14;

/**
 * The invite link for people on the list, for George to send from his own email instead of the
 * site's invite email. The same link comes back every time until it expires (14 days); then a new
 * one is made. Nothing is sent and no login is made here: that happens when the person opens the
 * link and presses the button (see lib/members/join-actions.ts).
 */
export async function inviteLinks(ids: string[]): Promise<{ ok: true; links: { id: string; name: string; email: string; link: string; expires: string }[] } | { ok: false; error: string }> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  if (!Array.isArray(ids) || !ids.length) return { ok: false, error: "Tick at least one person." };
  const admin = membersAdmin();
  const { data, error } = await admin
    .from("member_roster")
    .select("id, email, first_name, last_name, invited_at, invite_token, invite_expires_at")
    .in("id", ids.slice(0, 1000));
  if (error) return { ok: false, error: /invite_token|invite_expires_at/.test(error.message) ? "Run the invite link migration first (20261222000002)." : error.message };
  const base = await origin();
  const { randomBytes } = await import("node:crypto");
  const now = Date.now();
  const links = [];
  for (const r of data ?? []) {
    let token = r.invite_token as string | null;
    let expires = r.invite_expires_at as string | null;
    if (!token || !expires || new Date(expires).getTime() <= now) {
      token = randomBytes(24).toString("base64url");
      expires = new Date(now + LINK_DAYS * 86_400_000).toISOString();
      const up = await admin.from("member_roster").update({ invite_token: token, invite_expires_at: expires }).eq("id", r.id);
      if (up.error) return { ok: false, error: up.error.message };
    }
    links.push({ id: r.id as string, name: `${r.first_name} ${r.last_name}`.trim(), email: r.email as string, link: `${base}/members/join?t=${token}`, expires });
  }
  return { ok: true, links };
}
