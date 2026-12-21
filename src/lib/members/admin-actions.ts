"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { studio } from "../admin/studio";
import { membersAdmin, membersAdminConfigured } from "./server";
import { AUTH_LANDING, type MemberRow } from "./env";
import { formatPhone } from "../phone";

/**
 * Studio's Members screen (Ed, 2026-10-28). Invitation only: George (or his team) invites a member
 * after checking the membership is paid; the member gets an email, clicks it, and is signed in.
 *
 * EVERY action re-checks Studio's admin session FIRST (studio.requireAdmin(); it throws when the
 * person isn't signed in to Studio for this site), and only then uses the service-role key.
 */
export type MembersResult = { ok: true; message?: string } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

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

/**
 * What the invite email can say (its template reads .Data.first_name and .Data.opening_note).
 * While invites go out from the vercel.app address (members onboard before the domain switches),
 * the email adds one line so the unfamiliar address doesn't look suspicious (Ed, 2026-12-22).
 */
async function inviteData(first: string) {
  const host = (await origin()).replace(/^https?:\/\//, "");
  const opening_note = /\.vercel\.app$/i.test(host) ? "You’re among the first on our new members area, opening on soundplexstudios.com this week." : "";
  return { first_name: first, opening_note };
}

type InviteInput = { email: string; first: string; last: string; role: string; phone: string | null; business: string };

/**
 * The one invite path (Ed, 2026-12-22), shared by "Invite member" and the imported list: an
 * existing member is re-activated (and filled in where blank) instead of invited twice; otherwise
 * Supabase creates the login and sends the invite email, then the members row is saved.
 */
async function sendInvite(p: InviteInput, invitedBy: string): Promise<{ ok: true; message: string; memberId: string } | { ok: false; error: string }> {
  const admin = membersAdmin();
  const { data: existing } = await admin.from("members").select("id, phone, business").eq("email", p.email).maybeSingle();
  if (existing) {
    await admin
      .from("members")
      .update({
        status: "active",
        first_name: p.first,
        last_name: p.last,
        ...(p.role ? { role: p.role } : {}),
        ...(p.phone && !existing.phone ? { phone: p.phone } : {}),
        ...(p.business && !existing.business ? { business: p.business } : {}),
      })
      .eq("id", existing.id);
    return { ok: true, message: `${p.first} was already a member. Their membership is active.`, memberId: existing.id };
  }

  const { data, error } = await admin.auth.admin.inviteUserByEmail(p.email, {
    redirectTo: `${await origin()}${AUTH_LANDING}?next=${encodeURIComponent("/members")}`,
    data: await inviteData(p.first),
  });
  if (error || !data.user) {
    return {
      ok: false,
      error: /already|registered|exists/i.test(error?.message ?? "")
        ? "That email already has an account. Ask Ed to link it."
        : /rate|too many/i.test(error?.message ?? "")
          ? "Email limit reached for this hour. Try the rest later."
          : `Couldn’t send the invite: ${error?.message ?? "unknown error"}`,
    };
  }

  const row: Record<string, unknown> = {
    id: data.user.id,
    email: p.email,
    first_name: p.first,
    last_name: p.last,
    role: p.role,
    phone: p.phone,
    status: "active",
    invited_by: invitedBy,
  };
  if (p.business) row.business = p.business;
  const { error: rowError } = await admin.from("members").insert(row);
  if (rowError) return { ok: false, error: `Invite sent, but saving the profile failed: ${rowError.message}` };
  return { ok: true, message: `Invite sent to ${p.email}.`, memberId: data.user.id };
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
  revalidatePath("/admin/collective");
  return res.ok ? { ok: true, message: res.message } : res;
}

// ── The imported list: people waiting to be invited (Ed, 2026-12-22) ─────────────────────────

/** One person on the "not invited yet" list. */
export type RosterRow = { id: string; email: string; first_name: string; last_name: string; phone: string | null; business: string; created_at: string; last_error: string | null };
/** One row from a CSV, as Studio's import sends it. */
export type RosterInput = { first_name: string; last_name: string; email: string; phone: string; business: string };

/** Everyone imported and not invited yet. `missing` = the roster migration hasn't run. */
export async function listRoster(): Promise<{ ok: true; rows: RosterRow[] } | { ok: false; error: string }> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "not-configured" };
  const { data, error } = await membersAdmin()
    .from("member_roster")
    .select("id, email, first_name, last_name, phone, business, created_at, last_error")
    .is("invited_at", null)
    .order("first_name");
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
    const { error } = await admin
      .from("member_roster")
      .upsert(upserts.map((r) => ({ ...r, imported_by: session.user.email ?? "Studio", last_error: null })), { onConflict: "email" });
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

export async function removeMember(id: string): Promise<MembersResult> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "The members database isn’t connected yet." };
  // Deleting the login cascades to their profile, check-ins and RSVPs.
  const { error } = await membersAdmin().auth.admin.deleteUser(id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin/collective");
  return { ok: true };
}
