import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * HighLevel funnel pages at a path on this site (Ed, 2026-12-31): the job George's old
 * LeadConnector WordPress plugin did. content/funnel-pages.json lists { path, url, title }.
 * next.config.ts turns each path into a FALLBACK rewrite to /funnel-frame/<slug> (so a real page
 * always wins), and that page shows the funnel full-screen in a frame from HighLevel. Framed, not
 * proxied: HighLevel's forms carry a Cloudflare robot check that only passes on HighLevel's own
 * domain, and a funnel's next step is another HighLevel address, so both keep working in the frame.
 * Same rules as next.config.ts: a simple /path and an https address, or the entry is skipped.
 */
export type FunnelPage = { path: string; slug: string; url: string; title: string };

export function readFunnelPages(): FunnelPage[] {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(join(process.cwd(), "content", "funnel-pages.json"), "utf8"));
  } catch {
    return [];
  }
  const list = (raw as { pages?: unknown })?.pages;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: FunnelPage[] = [];
  for (const p of list) {
    const path = typeof p?.path === "string" ? p.path.trim().replace(/\/+$/, "").toLowerCase() : "";
    const url = typeof p?.url === "string" ? p.url.trim() : "";
    const title = typeof p?.title === "string" && p.title.trim() ? p.title.trim().slice(0, 120) : "SoundPlex Studios";
    let ok = /^\/[a-z0-9][a-z0-9-]{0,60}$/.test(path) && !seen.has(path);
    try {
      ok = ok && new URL(url).protocol === "https:";
    } catch {
      ok = false;
    }
    if (!ok) continue;
    seen.add(path);
    out.push({ path, slug: path.slice(1), url, title });
  }
  return out;
}

export function funnelPageBySlug(slug: string): FunnelPage | undefined {
  return readFunnelPages().find((p) => p.slug === slug.toLowerCase());
}
