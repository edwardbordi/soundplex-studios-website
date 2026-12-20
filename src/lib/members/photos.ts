import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * A member's two photos, in the browser (Ed, 2026-12-21: shared by Settings → Profile and the
 * new-member wizard). Each is cropped and shrunk here, saved to the "avatars" bucket in the
 * member's own folder, then its URL is written to their row (RLS: their own row only).
 *   avatar   the round profile photo → members.photo_url (512 square)
 *   portrait the tall wall portrait  → members.portrait_url (4:5, 900×1125)
 */
export type PhotoKind = "avatar" | "portrait";
export const PHOTO_SIZE: Record<PhotoKind, { w: number; h: number }> = { avatar: { w: 512, h: 512 }, portrait: { w: 900, h: 1125 } };
export const PHOTO_COLUMN: Record<PhotoKind, "photo_url" | "portrait_url"> = { avatar: "photo_url", portrait: "portrait_url" };

/** Center-crop to the target shape, shrink to fit, encode as WebP. Throws if the browser can't read it. */
export async function cropWebp(file: File, out: { w: number; h: number }): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("unreadable"));
      i.src = url;
    });
    // The largest box of the target shape that fits the photo, centered (portraits: a touch high,
    // so heads aren't cropped).
    const ratio = out.w / out.h;
    let sw = img.naturalWidth;
    let sh = sw / ratio;
    if (sh > img.naturalHeight) {
      sh = img.naturalHeight;
      sw = sh * ratio;
    }
    const sx = (img.naturalWidth - sw) / 2;
    const sy = out.h > out.w ? (img.naturalHeight - sh) * 0.3 : (img.naturalHeight - sh) / 2;
    const scale = Math.min(1, out.w / sw);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(sw * scale);
    canvas.height = Math.round(sh * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
    if (!blob) throw new Error("encode");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const isKind = (name: string, kind: PhotoKind) => (kind === "portrait" ? name.startsWith("portrait-") : !name.startsWith("portrait-"));

/** Remove this member's older files of one kind (keeps `keep`). */
async function tidy(sb: SupabaseClient, userId: string, kind: PhotoKind, keep?: string) {
  const { data: files } = await sb.storage.from("avatars").list(userId);
  const old = (files ?? []).filter((x) => isKind(x.name, kind)).map((x) => `${userId}/${x.name}`).filter((p) => p !== keep);
  if (old.length) await sb.storage.from("avatars").remove(old);
}

/** Crop, upload and save one photo. Returns its public URL, or a plain-words error. */
export async function savePhoto(sb: SupabaseClient, userId: string, kind: PhotoKind, file: File): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (!file.type.startsWith("image/")) return { ok: false, error: "That isn’t an image. Try a JPG or PNG." };
  if (file.size > 20 * 1024 * 1024) return { ok: false, error: "That photo is over 20 MB. Try a smaller one." };
  let blob: Blob;
  try {
    blob = await cropWebp(file, PHOTO_SIZE[kind]);
  } catch {
    return { ok: false, error: "Couldn’t read that image. Try a JPG or PNG." };
  }
  // Safari can't encode WebP and hands back a PNG: name and label the file by what it really is.
  const type = blob.type === "image/webp" || blob.type === "image/png" || blob.type === "image/jpeg" ? blob.type : "image/png";
  const path = `${userId}/${kind}-${Date.now()}.${type.split("/")[1]}`;
  const { error: upErr } = await sb.storage.from("avatars").upload(path, blob, { contentType: type, cacheControl: "31536000" });
  if (upErr) {
    console.error(`[${kind}] upload failed:`, upErr);
    return { ok: false, error: /row-level security|policy|unauthorized/i.test(upErr.message) ? "Photo upload isn’t allowed for this account yet." : "Couldn’t save your photo. Try again in a moment." };
  }
  const url = sb.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  const { error: dbErr } = await sb.from("members").update({ [PHOTO_COLUMN[kind]]: url }).eq("id", userId);
  if (dbErr) return { ok: false, error: "The photo uploaded but couldn’t be saved to your profile." };
  await tidy(sb, userId, kind, path);
  return { ok: true, url };
}
