/**
 * The one way a member's login and profile get made (Ed, 2026-12-21), shared by Studio's invite
 * actions and the invite-link page. SERVER ONLY and deliberately not a "use server" file: nothing
 * here checks who is asking, so it must never be callable from a browser. Callers check first
 * (Studio: studio.requireAdmin(); the link page: a valid, unexpired invite token).
 */
import "server-only";
import { headers } from "next/headers";
import { membersAdmin } from "./server";
import { AUTH_LANDING } from "./env";

/** This site's address as the request saw it (the vercel.app address before the domain switch). */
export async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * What the invite email can say (its template reads .Data.first_name and .Data.opening_note).
 * While invites go out from the vercel.app address (members onboard before the domain switches),
 * the email adds one line so the unfamiliar address doesn't look suspicious (Ed, 2026-12-22).
 */
export async function inviteData(first: string) {
  const host = (await origin()).replace(/^https?:\/\//, "");
  const opening_note = /\.vercel\.app$/i.test(host) ? "You’re among the first on our new members area, opening on soundplexstudios.com this week." : "";
  return { first_name: first, opening_note };
}

export type InviteInput = { email: string; first: string; last: string; role: string; phone: string | null; business: string };

/**
 * The one invite path (Ed, 2026-12-22), shared by "Invite member" and the imported list: an
 * existing member is re-activated (and filled in where blank) instead of invited twice; otherwise
 * Supabase creates the login and sends the invite email, then the members row is saved.
 */
export async function sendInvite(p: InviteInput, invitedBy: string, mode: "email" | "link" = "email"): Promise<{ ok: true; message: string; memberId: string } | { ok: false; error: string }> {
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

  // "link" (an invite link George sends himself): the login is made with no email at all, already
  // confirmed, so the link can sign them in. "email": Supabase makes the login and sends the invite.
  const { data, error } =
    mode === "link"
      ? await admin.auth.admin.createUser({ email: p.email, email_confirm: true, user_metadata: { first_name: p.first } })
      : await admin.auth.admin.inviteUserByEmail(p.email, {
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
  if (rowError) return { ok: false, error: `${mode === "link" ? "Account made" : "Invite sent"}, but saving the profile failed: ${rowError.message}` };
  return { ok: true, message: mode === "link" ? `${p.first} is set up.` : `Invite sent to ${p.email}.`, memberId: data.user.id };
}

