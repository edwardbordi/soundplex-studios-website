import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { memberFrontmatterSchema, type MemberItem } from "./schema";

/**
 * Server-only loader for the Connection Wall. Returns the wall's data in the shape the
 * widget consumes: members in wall order, and connections where BOTH sides have agreed.
 */
const DIR = path.join(process.cwd(), "content", "members");

export type WallMember = {
  id: string;
  name: string;
  role: string;
  story: string;
  offer: string;
  looking: string;
  portrait?: string;
};
export type WallConnection = { between: [string, string]; steps: [string, string, string]; permission: boolean };

function parseFile(fileName: string): MemberItem {
  const raw = fs.readFileSync(path.join(DIR, fileName), "utf8");
  const { data } = matter(raw);
  const result = memberFrontmatterSchema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  • ${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
    throw new Error(`Invalid frontmatter in content/members/${fileName}:\n${issues}`);
  }
  return result.data;
}

let cache: MemberItem[] | null = null;

export function getAllMembers(): MemberItem[] {
  if (cache && process.env.NODE_ENV === "production") return cache;
  if (!fs.existsSync(DIR)) return [];
  const all = fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".mdx") && !f.startsWith("_"))
    .map(parseFile)
    .sort((a, b) => a.order - b.order);
  if (process.env.NODE_ENV === "production") cache = all;
  return all;
}

/**
 * The public wall, LIVE (Ed, 2026-12-21): the Studio files (George's own entries, connection
 * stories, placeholders) plus every real member George approved in Studio → Members, straight
 * from their own profile. Rule: status active + on_wall (their consent) + wall_review 'approved'.
 * Only wall fields are read, never contact details. Fails soft to the files alone (members
 * project not connected, or the onboarding migration not run yet). Cached 60 s per server.
 */
let liveCache: { at: number; members: WallMember[] } | null = null;

/** Drop the cached wall so a change George just saved shows on the next visit. */
export function forgetWallCache() {
  liveCache = null;
}

async function approvedMembers(): Promise<WallMember[]> {
  if (liveCache && Date.now() - liveCache.at < 60_000) return liveCache.members;
  const { membersAdmin, membersAdminConfigured } = await import("./server");
  if (!membersAdminConfigured()) return [];
  // George's order first (Studio → Members → Wall order), then anyone not placed yet, oldest first.
  // Before the wall-order migration runs, falls back to oldest first.
  const query = (ordered: boolean) => {
    let q = membersAdmin()
      .from("members")
      .select("id, first_name, last_name, role, bio, offers, looking, portrait_url, photo_url, created_at")
      .eq("status", "active")
      .eq("on_wall", true)
      .eq("wall_review", "approved");
    if (ordered) q = q.order("wall_order", { ascending: true, nullsFirst: false });
    return q.order("created_at", { ascending: true });
  };
  let { data, error } = await query(true);
  if (error && /wall_order/.test(error.message)) ({ data, error } = await query(false));
  if (error) return liveCache?.members ?? [];
  const members: WallMember[] = (data ?? []).map((m) => ({
    id: `m-${m.id}`,
    name: `${m.first_name ?? ""} ${m.last_name ?? ""}`.trim(),
    role: m.role ?? "",
    story: m.bio ?? "",
    offer: m.offers ?? "",
    looking: m.looking ?? "",
    ...(m.portrait_url || m.photo_url ? { portrait: (m.portrait_url || m.photo_url) as string } : {}),
  }));
  liveCache = { at: Date.now(), members };
  return members;
}

export async function getWallLive(): Promise<{ members: WallMember[]; connections: WallConnection[] }> {
  const base = getWall();
  let live: WallMember[] = [];
  try {
    live = await approvedMembers();
  } catch {
    live = [];
  }
  // George may already have a Studio entry for the same person: that one wins.
  const named = new Set(base.members.map((m) => m.name.trim().toLowerCase()));
  const extra = live.filter((m) => m.name && !named.has(m.name.toLowerCase()));
  return { members: [...base.members, ...extra], connections: base.connections };
}

/** The public wall: members who've agreed, and connections both sides agreed to. */
export function getWall(): { members: WallMember[]; connections: WallConnection[] } {
  // Placeholder profiles are off now that real members are joining (Ed, 2026-12-22). They stay in
  // Studio, marked as placeholders, and never show on the public wall.
  const all = getAllMembers().filter((m) => m.permission && !m.placeholder);
  const ok = new Set(all.map((m) => m.slug));
  const members: WallMember[] = all.map((m) => ({
    id: m.slug,
    name: m.name,
    role: m.role,
    story: m.story,
    offer: m.offer,
    looking: m.looking,
    ...(m.portrait ? { portrait: m.portrait } : {}),
  }));
  const seen = new Set<string>();
  const connections: WallConnection[] = [];
  for (const m of all) {
    for (const c of m.connections) {
      if (!ok.has(c.with)) continue;
      const key = [m.slug, c.with].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      connections.push({ between: [m.slug, c.with], steps: c.steps, permission: true });
    }
  }
  return { members, connections };
}
