/**
 * The full member profile (Ed, 2026-12-22, borrowed from the Realiiz partner area): services as
 * tags, a longer "about", a website of its own, and one featured piece of work. Pure helpers, safe
 * in client and server code.
 *
 * These columns arrive with supabase/migrations/20261223000001_member_full_profile.sql. Until it has
 * run, reads fall back to the older columns (isMissingColumn) and saves leave them out, so nothing
 * breaks in between.
 */
export const FULL_COLS = "services, about, website, featured_url";
export const MAX_SERVICES = 12;
export const MAX_ABOUT = 2000;

/** Postgres "column does not exist" (the migration hasn't run yet). */
export function isMissingColumn(err: { code?: string; message?: string } | null | undefined): boolean {
  return !!err && (err.code === "42703" || /column .* does not exist/i.test(err.message ?? ""));
}

export function cleanServices(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const s of v) {
    if (typeof s !== "string") continue;
    const t = s.trim().slice(0, 40);
    if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
  }
  return out.slice(0, MAX_SERVICES);
}

/** A typed link as a clickable one ("mysite.com" → "https://mysite.com"), or null if it isn't a link. */
export function linkHref(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (!/\.[a-z]{2,}$/i.test(u.hostname)) return null;
    return u.href;
  } catch {
    return null;
  }
}

/** "https://www.mysite.com/" → "mysite.com", for showing. */
export const shortLink = (href: string) => href.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "");
