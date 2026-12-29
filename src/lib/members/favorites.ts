"use client";

import { membersBrowser } from "./browser";

/**
 * Favorites (Ed, 2026-12-28): a member stars people in the directory and filters to "My people".
 * Private to the member (RLS, see supabase/migrations/…_member_favorites.sql). Answers null until
 * that migration has run, so the star stays hidden rather than failing to save.
 */
export async function loadFavorites(): Promise<Set<string> | null> {
  const sb = membersBrowser();
  if (!sb) return null;
  const { data, error } = await sb.from("member_favorites").select("fav_id");
  if (error) return null;
  return new Set(((data ?? []) as { fav_id: string }[]).map((r) => r.fav_id));
}

/** Star (on) or un-star someone. True when saved. */
export async function setFavorite(id: string, on: boolean): Promise<boolean> {
  const sb = membersBrowser();
  if (!sb) return false;
  const { error } = on ? await sb.from("member_favorites").upsert({ fav_id: id }, { onConflict: "member_id,fav_id", ignoreDuplicates: true }) : await sb.from("member_favorites").delete().eq("fav_id", id);
  return !error;
}
