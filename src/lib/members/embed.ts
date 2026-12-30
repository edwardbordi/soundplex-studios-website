/**
 * A member's featured work (Ed, 2026-12-22): a link turned into something playable on their profile
 * page where the site knows how (YouTube, Vimeo, SoundCloud, Spotify); anything else shows as a link (with a preview card when the page has a share picture: link-preview.ts).
 * Pure: the iframe src is built only from ids we parsed, never the raw link.
 */
export type Embed =
  | { kind: "video"; src: string; title: string }
  | { kind: "audio"; src: string; title: string; height: number }
  | { kind: "link"; href: string };

export function embedFor(raw: string | null | undefined): Embed | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, "");
  const parts = u.pathname.split("/").filter(Boolean);

  if (host === "youtube.com" || host === "youtu.be" || host === "youtube-nocookie.com") {
    const id = host === "youtu.be" ? parts[0] : parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live" ? parts[1] : u.searchParams.get("v");
    if (id && /^[\w-]{6,20}$/.test(id)) return { kind: "video", src: `https://www.youtube-nocookie.com/embed/${id}`, title: "Video" };
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = parts.find((p) => /^\d{5,12}$/.test(p));
    if (id) return { kind: "video", src: `https://player.vimeo.com/video/${id}`, title: "Video" };
  }
  if (host === "soundcloud.com" && parts.length >= 1) {
    const clean = `https://soundcloud.com/${parts.map(encodeURIComponent).join("/")}`;
    const list = parts[1] === "sets";
    return {
      kind: "audio",
      src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(clean)}&color=%23d4a030&auto_play=false&visual=false&show_comments=false`,
      title: "Audio",
      height: list ? 350 : 166,
    };
  }
  if (host === "open.spotify.com") {
    const i = parts.findIndex((p) => ["track", "album", "playlist", "episode", "show", "artist"].includes(p));
    const type = i >= 0 ? parts[i] : null;
    const id = i >= 0 ? parts[i + 1] : null;
    if (type && id && /^[A-Za-z0-9]{10,40}$/.test(id)) {
      return { kind: "audio", src: `https://open.spotify.com/embed/${type}/${id}`, title: "Audio", height: type === "track" || type === "episode" ? 152 : 352 };
    }
  }
  if (!/\.[a-z]{2,}$/i.test(u.hostname)) return null;
  return { kind: "link", href: u.href };
}
