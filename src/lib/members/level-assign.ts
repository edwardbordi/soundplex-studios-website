/**
 * Giving members levels, server side (Ed, 2026-12-27). SERVER ONLY and deliberately not a
 * "use server" file: nothing here checks who is asking. Callers check first (Studio actions call
 * studio.requireAdmin(); the invite paths are already behind it).
 */
import "server-only";
import { askHighLevel, tag, untag, upsertContact } from "../highlevel/ask";
import { membersAdmin } from "./server";
import { levelTag, type Renewal } from "./levels";

/** When a renewing level next renews, counted from today; null for a permanent one. */
export function renewsFrom(renewal: Renewal, today = new Date()): string | null {
  if (renewal === "permanent") return null;
  const d = new Date(today);
  if (renewal === "monthly") d.setMonth(d.getMonth() + 1);
  else d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

/** Make `level` a member's one level (a member holds one: higher levels include everything below). */
async function setOne(memberId: string, level: { id: string; renewal: string }) {
  const admin = membersAdmin();
  await admin.from("member_level_assignments").delete().eq("member_id", memberId).neq("level_id", level.id);
  await admin
    .from("member_level_assignments")
    .upsert([{ member_id: memberId, level_id: level.id, renews_on: renewsFrom(level.renewal as Renewal) }], { onConflict: "member_id,level_id", ignoreDuplicates: true });
  await syncTags([memberId]);
}

/**
 * Give a new or existing member a level by NAME, as typed in an import ("Founding member", any
 * case). If the cell names several (separated by ; , or |), the highest one wins. Unknown names
 * are skipped. Returns the names it didn't recognise.
 */
export async function addLevelsByName(memberId: string, raw: string | null | undefined): Promise<string[]> {
  const names = String(raw ?? "")
    .split(/[;,|]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!names.length) return [];
  const { data: levels, error } = await membersAdmin().from("member_levels").select("id, name, renewal, position").order("position");
  if (error || !levels) return [];
  const find = (n: string) => levels.find((l) => String(l.name).toLowerCase() === n.toLowerCase());
  const top = levels.find((l) => names.some((n) => String(l.name).toLowerCase() === n.toLowerCase()));
  if (top) await setOne(memberId, { id: top.id as string, renewal: top.renewal as string });
  return names.filter((n) => !find(n));
}

/** When someone on the imported list becomes a member: give them the level their row named. */
export async function addRosterLevels(rosterId: string, memberId: string): Promise<void> {
  const { data, error } = await membersAdmin().from("member_roster").select("levels").eq("id", rosterId).maybeSingle();
  if (error || !data?.levels) return; // no levels column yet (migration not run), or none named
  await addLevelsByName(memberId, data.levels as string);
}

/** Give a member a level by id (Studio's invite form). */
export async function addLevelsById(memberId: string, levelIds: string[]): Promise<void> {
  if (!levelIds.length) return;
  const { data: levels } = await membersAdmin().from("member_levels").select("id, renewal, position").in("id", levelIds).order("position").limit(1);
  const top = levels?.[0];
  if (top) await setOne(memberId, { id: top.id as string, renewal: top.renewal as string });
}

/**
 * Bring each member's HighLevel tags in line with their levels: a member-level-<name> tag for
 * each level they hold, and none for the levels they don't (`extraOld`: tags of old level names
 * to take off too). Best effort: a HighLevel hiccup never blocks the change in Studio.
 */
export async function syncTags(memberIds: string[], extraOld: string[] = []): Promise<void> {
  if (!askHighLevel() || !memberIds.length) return;
  try {
    const admin = membersAdmin();
    const [{ data: members }, { data: levels }, { data: rows }] = await Promise.all([
      admin.from("members").select("id, email, first_name, last_name").in("id", memberIds),
      admin.from("member_levels").select("id, name"),
      admin.from("member_level_assignments").select("member_id, level_id").in("member_id", memberIds),
    ]);
    const nameOf = new Map((levels ?? []).map((l) => [l.id as string, l.name as string]));
    const all = [...new Set([...(levels ?? []).map((l) => levelTag(l.name as string)), ...extraOld])];
    await Promise.all(
      (members ?? []).map(async (m) => {
        if (!m.email) return;
        const contactId = await upsertContact({ firstName: (m.first_name as string) || "Member", lastName: (m.last_name as string) || undefined, email: m.email as string, source: "members-area" });
        if (!contactId) return;
        const mine = (rows ?? []).filter((r) => r.member_id === m.id).map((r) => levelTag(nameOf.get(r.level_id as string) ?? ""));
        const off = all.filter((t) => !mine.includes(t));
        if (mine.length) await tag(contactId, mine);
        if (off.length) await untag(contactId, off);
      }),
    );
  } catch (e) {
    console.error("[levels] HighLevel tag sync failed", e);
  }
}
