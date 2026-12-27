"use server";

import { membersAdmin, membersAdminConfigured } from "./server";
import { AUTH_LANDING } from "./env";
import { origin, sendInvite } from "./invite-core";
import { addRosterLevels } from "./level-assign";

/**
 * The invite link's button (Ed, 2026-12-21). Anyone holding a valid, unexpired link from George
 * can do exactly one thing with it: set up (or get back into) the account of the person it was
 * made for. The account is made here, on the press, never on opening the page, so mail scanners
 * that open links can't use it up. Then they go through the normal sign-in landing, which sees no
 * password yet and asks them to choose one, then the welcome wizard.
 *
 * Until they've chosen a password, the same link signs them in again (closed the tab halfway).
 * After that, it only sends them to sign in.
 */
export async function claimInvite(token: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const t = String(token ?? "").trim();
  if (!t || t.length > 100 || !membersAdminConfigured()) return { ok: false, error: "expired" };
  const admin = membersAdmin();
  const { data: r } = await admin
    .from("member_roster")
    .select("id, email, first_name, last_name, phone, business, invited_at, member_id, invite_expires_at")
    .eq("invite_token", t)
    .maybeSingle();
  if (!r || !r.invite_expires_at || new Date(r.invite_expires_at).getTime() <= Date.now()) return { ok: false, error: "expired" };

  const base = await origin();
  let memberId = r.member_id as string | null;
  if (!r.invited_at || !memberId) {
    const made = await sendInvite(
      { email: r.email, first: r.first_name, last: r.last_name, role: "", phone: r.phone, business: r.business ?? "" },
      "invite link",
      "link",
    );
    if (!made.ok) {
      await admin.from("member_roster").update({ last_error: made.error }).eq("id", r.id);
      return { ok: false, error: "setup" };
    }
    memberId = made.memberId;
    await admin.from("member_roster").update({ invited_at: new Date().toISOString(), member_id: memberId, last_error: null }).eq("id", r.id);
    await addRosterLevels(r.id as string, memberId);
  }

  // Already chose a password: the link has done its job, so just send them to sign in.
  const { data: u } = await admin.auth.admin.getUserById(memberId);
  if (u.user?.user_metadata?.password_set) return { ok: true, url: `${base}/members/sign-in?next=${encodeURIComponent("/members")}` };

  // A one-time sign-in code for this person, made now and used at once by the landing page.
  const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: r.email });
  const hashed = link?.properties?.hashed_token;
  if (error || !hashed) return { ok: false, error: "setup" };
  return { ok: true, url: `${base}${AUTH_LANDING}?token_hash=${encodeURIComponent(hashed)}&type=magiclink&next=${encodeURIComponent("/members")}` };
}
