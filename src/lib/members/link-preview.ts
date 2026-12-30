import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * A member's featured-work link, turned into a preview card (Ed, 2026-12-30): if the page has a
 * share picture (og:image), the profile shows it with the page's title and line, like a link
 * posted on social media. Anything that fails, times out or has no picture falls back to the
 * plain link, so a bad page can never break a profile.
 *
 * Safety: the link is a member's own text, so this only ever fetches public https pages. It
 * refuses IP addresses, localhost and private network addresses (checked again after every
 * redirect), stops after 3 redirects, 4 seconds and 512 KB, and reads only the page's <head>
 * tags. The picture must be https too. Results are cached for a day.
 */
export type LinkPreview = { href: string; host: string; image: string; title: string; description: string };

const TIMEOUT_MS = 4000;
const MAX_BYTES = 512 * 1024;
const MAX_REDIRECTS = 3;

function privateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const m = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return m ? privateAddress(m[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function publicHttps(raw: string): Promise<URL | null> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
  const host = u.hostname.toLowerCase();
  if (isIP(host) || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".")) return null;
  try {
    const addrs = await lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => privateAddress(a.address))) return null;
  } catch {
    return null;
  }
  return u;
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

/** The content of the first <meta> whose property or name is one of `keys`. */
function meta(head: string, keys: string[]): string {
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    if (key && keys.includes(key)) {
      const content = tag.match(/\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i);
      const v = content?.[1] ?? content?.[2];
      if (v && v.trim()) return decode(v);
    }
  }
  return "";
}

async function readHead(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const dec = new TextDecoder();
  let text = "";
  let bytes = 0;
  while (bytes < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    text += dec.decode(value, { stream: true });
    if (/<\/head>/i.test(text)) break;
  }
  await reader.cancel().catch(() => {});
  const end = text.search(/<\/head>/i);
  return end >= 0 ? text.slice(0, end) : text;
}

export async function linkPreview(href: string): Promise<LinkPreview | null> {
  let url = await publicHttps(href);
  if (!url) return null;
  try {
    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      res = await fetch(url, {
        redirect: "manual",
        headers: { "user-agent": "SoundPlexMembers/1.0 (link preview)", accept: "text/html" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        next: { revalidate: 86400 },
      });
      const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (!loc) break;
      const nextUrl = await publicHttps(new URL(loc, url).href);
      if (!nextUrl) return null;
      url = nextUrl;
      res = null;
    }
    if (!res || !res.ok || !(res.headers.get("content-type") ?? "").includes("text/html")) return null;
    const head = await readHead(res);
    const rawImage = meta(head, ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"]);
    if (!rawImage) return null;
    let image: URL;
    try {
      image = new URL(rawImage, url);
    } catch {
      return null;
    }
    if (image.protocol !== "https:") return null;
    const title = meta(head, ["og:title", "twitter:title"]) || decode(head.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "");
    const description = meta(head, ["og:description", "twitter:description", "description"]);
    return {
      href,
      host: url.hostname.replace(/^www\./, ""),
      image: image.href,
      title: title.slice(0, 140),
      description: description.slice(0, 220),
    };
  } catch {
    return null;
  }
}
