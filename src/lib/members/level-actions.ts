"use server";

import { revalidatePath } from "next/cache";
import { studio } from "../admin/studio";
import { membersAdmin, membersAdminConfigured } from "./server";
import { renewsFrom, syncTags } from "./level-assign";
import { isColor, isIcon, levelTag, type Level, type LevelAssignment, type Renewal } from "./levels";

/**
 * Studio → Members → Levels (Ed, 2026-12-27). George adds, edits, reorders and removes membership
 * levels and their fees, and gives members one or more levels. Every action re-checks Studio's
 * admin session first, then uses the service-role key. Each change to a member's levels also
 * updates their HighLevel contact's tags (member-level-<name>), so George can build workflows on them.
 */
type Result = { ok: true; message?: string } | { ok: false; error: string };
const NOT_SET_UP = "The members database isn’t connected yet.";
const MISSING = "Member levels aren’t set up in the database yet. Run the member levels migration in Supabase first.";
const missingTable = (msg: string) => /member_level|does not exist|schema cache/i.test(msg);

const LEVEL_COLS = "id, name, color, icon, renewal, membership_fee, booking_discount, ticket_discount, fee_notes, position";

export async function listLevels(): Promise<{ ok: true; levels: Level[]; assignments: LevelAssignment[] } | { ok: false; error: string }> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: "not-configured" };
  const admin = membersAdmin();
  const [lv, as] = await Promise.all([
    admin.from("member_levels").select(LEVEL_COLS).order("position").order("created_at"),
    admin.from("member_level_assignments").select("member_id, level_id, since, renews_on"),
  ]);
  if (lv.error) return { ok: false, error: missingTable(lv.error.message) ? MISSING : lv.error.message };
  const assignments = (as.data ?? []) as LevelAssignment[];
  const count = new Map<string, number>();
  for (const a of assignments) count.set(a.level_id, (count.get(a.level_id) ?? 0) + 1);
  const levels = ((lv.data ?? []) as Level[]).map((l) => ({
    ...l,
    membership_fee: l.membership_fee === null ? null : Number(l.membership_fee),
    booking_discount: l.booking_discount === null ? null : Number(l.booking_discount),
    ticket_discount: l.ticket_discount === null ? null : Number(l.ticket_discount),
    members: count.get(l.id) ?? 0,
  }));
  return { ok: true, levels, assignments };
}

const money = (v: unknown, max: number): number | null | "bad" => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/[$,%\s]/g, ""));
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 100) / 100 : "bad";
};

/** Add a level (no id) or save changes to one. */
export async function saveLevel(input: {
  id?: string;
  name: string;
  color: string;
  icon: string;
  renewal: string;
  membership_fee: string | number | null;
  booking_discount: string | number | null;
  ticket_discount: string | number | null;
  fee_notes: string;
}): Promise<Result & { id?: string }> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: NOT_SET_UP };
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (!name) return { ok: false, error: "Give the level a name." };
  if (!isColor(input.color)) return { ok: false, error: "Pick a badge color." };
  if (!isIcon(input.icon)) return { ok: false, error: "Pick a badge icon." };
  if (!["permanent", "monthly", "yearly"].includes(input.renewal)) return { ok: false, error: "Pick how it renews." };
  const fee = money(input.membership_fee, 100000);
  const rate = money(input.booking_discount, 100);
  const disc = money(input.ticket_discount, 100);
  if (fee === "bad") return { ok: false, error: "The membership fee should be a dollar amount, like 49 or 49.99." };
  if (rate === "bad") return { ok: false, error: "The room booking discount should be a percent from 0 to 100." };
  if (disc === "bad") return { ok: false, error: "The ticket discount should be a percent from 0 to 100." };
  const row = { name, color: input.color, icon: input.icon, renewal: input.renewal as Renewal, membership_fee: fee, booking_discount: rate, ticket_discount: disc, fee_notes: String(input.fee_notes ?? "").trim().slice(0, 500) };
  const admin = membersAdmin();

  const { data: same } = await admin.from("member_levels").select("id").ilike("name", name);
  if ((same ?? []).some((r) => r.id !== input.id)) return { ok: false, error: `There’s already a level called “${name}”.` };

  let id = input.id;
  let renamedFrom: string | null = null;
  if (id) {
    const { data: before } = await admin.from("member_levels").select("name").eq("id", id).maybeSingle();
    if (!before) return { ok: false, error: "That level no longer exists. Refresh the page." };
    if (before.name !== name) renamedFrom = before.name as string;
    const { error } = await admin.from("member_levels").update(row).eq("id", id);
    if (error) return { ok: false, error: missingTable(error.message) ? MISSING : error.message };
  } else {
    const { data: last } = await admin.from("member_levels").select("position").order("position", { ascending: false }).limit(1);
    const position = ((last?.[0]?.position as number | undefined) ?? -1) + 1;
    const { data, error } = await admin.from("member_levels").insert({ ...row, position }).select("id").single();
    if (error) return { ok: false, error: missingTable(error.message) ? MISSING : error.message };
    id = data.id as string;
  }
  // A renamed level renames its HighLevel tag on everyone who holds it.
  if (renamedFrom && id) {
    const { data: holders } = await admin.from("member_level_assignments").select("member_id").eq("level_id", id);
    await syncTags((holders ?? []).map((h) => h.member_id as string), [levelTag(renamedFrom)]);
  }
  revalidate();
  return { ok: true, id, message: input.id ? `${name} saved.` : `${name} added.` };
}

/** Remove a level. Only when nobody holds it: move those members to another level first. */
export async function deleteLevel(id: string): Promise<Result> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: NOT_SET_UP };
  const admin = membersAdmin();
  const { count } = await admin.from("member_level_assignments").select("member_id", { count: "exact", head: true }).eq("level_id", id);
  if (count) return { ok: false, error: `${count} ${count === 1 ? "member holds" : "members hold"} this level. Give them another level or take it off them first, then remove it.` };
  const { error } = await admin.from("member_levels").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidate();
  return { ok: true, message: "Level removed." };
}

/** The levels in their new order (first = the badge shown first). */
export async function orderLevels(ids: string[]): Promise<Result> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: NOT_SET_UP };
  const admin = membersAdmin();
  const results = await Promise.all(ids.map((id, position) => admin.from("member_levels").update({ position }).eq("id", id)));
  const bad = results.find((r) => r.error);
  if (bad?.error) return { ok: false, error: bad.error.message };
  revalidate();
  return { ok: true };
}

/**
 * Set a member's ONE level (Ed, 2026-12-27: levels are a ladder; a higher level includes
 * everything below it, so a member holds one). null = no level. For a renewing level, renewsOn
 * sets the renewal date; empty keeps the current date, or starts a month or a year from today.
 * since: "member since" (George can backdate it); empty keeps the current date, or today.
 */
export async function setMemberLevel(memberId: string, levelId: string | null, renewsOn?: string | null, since?: string | null): Promise<Result> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: NOT_SET_UP };
  const admin = membersAdmin();
  const { data: have, error: haveErr } = await admin.from("member_level_assignments").select("level_id").eq("member_id", memberId);
  if (haveErr) return { ok: false, error: missingTable(haveErr.message) ? MISSING : haveErr.message };
  const had = new Set((have ?? []).map((h) => h.level_id as string));

  if (!levelId) {
    const { error } = await admin.from("member_level_assignments").delete().eq("member_id", memberId);
    if (error) return { ok: false, error: error.message };
  } else {
    const { data: level } = await admin.from("member_levels").select("id, renewal").eq("id", levelId).maybeSingle();
    if (!level) return { ok: false, error: "That level no longer exists. Refresh the page." };
    const renewal = level.renewal as Renewal;
    const typed = renewsOn && /^\d{4}-\d{2}-\d{2}$/.test(renewsOn) ? renewsOn : null;
    const sinceOk = since && /^\d{4}-\d{2}-\d{2}$/.test(since) ? since : null;
    if (sinceOk && sinceOk > new Date().toISOString().slice(0, 10)) return { ok: false, error: "Member since can’t be in the future." };
    // Any other level goes: one level per member.
    const { error: delErr } = await admin.from("member_level_assignments").delete().eq("member_id", memberId).neq("level_id", levelId);
    if (delErr) return { ok: false, error: delErr.message };
    if (had.has(levelId)) {
      const patch: Record<string, string | null> = {};
      if (renewal === "permanent") patch.renews_on = null;
      else if (typed) patch.renews_on = typed;
      if (sinceOk) patch.since = sinceOk;
      if (Object.keys(patch).length) {
        const { error } = await admin.from("member_level_assignments").update(patch).eq("member_id", memberId).eq("level_id", levelId);
        if (error) return { ok: false, error: error.message };
      }
    } else {
      const { error } = await admin
        .from("member_level_assignments")
        .insert({ member_id: memberId, level_id: levelId, renews_on: renewal === "permanent" ? null : (typed ?? renewsFrom(renewal)), ...(sinceOk ? { since: sinceOk } : {}) });
      if (error) return { ok: false, error: error.message };
    }
  }
  await syncTags([memberId]);
  revalidate();
  return { ok: true, message: levelId ? "Level saved." : "Level taken off." };
}

/** Give one level to several members at once (it replaces whatever level they had), or take it off them. */
export async function bulkLevel(memberIds: string[], levelId: string, action: "add" | "remove"): Promise<Result> {
  await studio.requireAdmin();
  if (!membersAdminConfigured()) return { ok: false, error: NOT_SET_UP };
  if (!memberIds.length) return { ok: false, error: "Tick at least one member first." };
  const admin = membersAdmin();
  const { data: level } = await admin.from("member_levels").select("id, name, renewal").eq("id", levelId).maybeSingle();
  if (!level) return { ok: false, error: "That level no longer exists. Refresh the page." };
  if (action === "remove") {
    const { error } = await admin.from("member_level_assignments").delete().eq("level_id", levelId).in("member_id", memberIds);
    if (error) return { ok: false, error: error.message };
  } else {
    const renews_on = renewsFrom(level.renewal as Renewal);
    const { error } = await admin
      .from("member_level_assignments")
      .upsert(memberIds.map((member_id) => ({ member_id, level_id: levelId, renews_on })), { onConflict: "member_id,level_id", ignoreDuplicates: true });
    if (error) return { ok: false, error: error.message };
    // One level per member: giving this level replaces any other they held.
    const { error: delErr } = await admin.from("member_level_assignments").delete().in("member_id", memberIds).neq("level_id", levelId);
    if (delErr) return { ok: false, error: delErr.message };
  }
  await syncTags(memberIds);
  revalidate();
  const n = memberIds.length;
  return { ok: true, message: `${level.name} ${action === "add" ? "given to" : "taken off"} ${n} ${n === 1 ? "member" : "members"}.` };
}

function revalidate() {
  revalidatePath("/admin/collective");
  revalidatePath("/members", "layout");
}
