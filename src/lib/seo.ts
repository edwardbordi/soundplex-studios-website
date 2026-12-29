import type { Metadata } from "next";
import { SITE_URL, SITE_NAME, OG_IMAGE_PATH } from "./site-config";

/**
 * The per-page SEO contract (the "standard" — a contract, not a template).
 *
 * Every non-blog page declares one PageSeo and passes it to buildPageMetadata(). The page's content
 * and layout stay 100% bespoke; only these SEO signals are standardized and consistent across the site.
 * This mirrors what the blog already gets from its frontmatter schema (see lib/blog/schema.ts).
 *
 * `focusKeyword` is editorial/SEO-QA only — the single primary intent a page targets. Like the blog's,
 * it must NEVER be rendered as a `<meta name="keywords">` tag (dead/ignored by search engines).
 */
export interface PageSeo {
  /** The page's own title, WITHOUT the site name: " | SoundPlex Studios" is added when it fits in
   *  60 characters (fitTitle). Unique per page. */
  title: string;
  /** Use `title` exactly as given (the home page writes its own, brand included). */
  exactTitle?: boolean;
  /** Meta description — unique, intent-matched (~155 chars). */
  description: string;
  /** Route path, e.g. "/about". Canonical = SITE_URL + path. */
  path: string;
  /** Single primary keyword/intent the page targets. QA-only, never emitted as a tag. */
  focusKeyword: string;
  /** Social image override (root-relative or absolute). Defaults to the site OG image. */
  ogImage?: string;
  /** OG type. Defaults to "website". */
  ogType?: "website" | "article" | "profile";
  /** Keep the page out of the index when true. */
  noindex?: boolean;
}

/** Site default social image (1200×630) — pages without their own OG image inherit this. */
export const DEFAULT_OG_IMAGE = OG_IMAGE_PATH;

/**
 * Turn a PageSeo into Next Metadata: title, description, canonical, and full OpenGraph + Twitter.
 * Always sets an OG image (default when the page doesn't override) so a per-page `openGraph` never
 * silently drops the inherited social image — the known Next Metadata gotcha.
 */
/** Search engines cut titles past about 60 characters and descriptions past about 160. */
export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 160;

/** Cut at the last whole word that fits, with no dangling punctuation. */
function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const at = cut.lastIndexOf(" ");
  return (at > max * 0.6 ? cut.slice(0, at) : text.slice(0, max)).replace(/[\s,;:–—|-]+$/, "");
}

/**
 * "Title | SoundPlex Studios" when that fits in 60 characters, else the title alone. A title still
 * too long is shortened at its last natural break ("Name – subtitle", "Topic: detail", "(…)") so it
 * reads whole, and only cut at a word as a last resort.
 */
export function fitTitle(title: string): string {
  const t = title.trim();
  const branded = (x: string) => (`${x} | ${SITE_NAME}`.length <= TITLE_MAX ? `${x} | ${SITE_NAME}` : x);
  if (t.length <= TITLE_MAX) return branded(t);
  let best = -1;
  for (const sep of [" (", " – ", " — ", " - ", ": ", " | "]) {
    let i = t.indexOf(sep);
    while (i !== -1) {
      if (i <= TITLE_MAX && i >= 20 && i > best) best = i;
      i = t.indexOf(sep, i + 1);
    }
  }
  if (best > 0) return branded(t.slice(0, best).trim());
  return cutAtWord(t, TITLE_MAX);
}

/** A description of at most 160 characters: whole sentences if they fit, else whole words and an ellipsis. */
export function fitDescription(text: string): string {
  const d = text.replace(/\s+/g, " ").trim();
  if (d.length <= DESCRIPTION_MAX) return d;
  const sentences = d.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [];
  let out = "";
  for (const s of sentences) {
    if ((out + s).trim().length > DESCRIPTION_MAX) break;
    out += s;
  }
  if (out.trim().length >= 70) return out.trim();
  return `${cutAtWord(d, DESCRIPTION_MAX - 1)}…`;
}

export function buildPageMetadata(input: PageSeo): Metadata {
  const seo = { ...input, title: input.exactTitle ? input.title : fitTitle(input.title), description: fitDescription(input.description) };
  const image = seo.ogImage ?? DEFAULT_OG_IMAGE;
  const meta: Metadata = {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: seo.path },
    openGraph: {
      title: seo.title,
      description: seo.description,
      url: `${SITE_URL}${seo.path}`,
      type: seo.ogType ?? "website",
      siteName: SITE_NAME,
      images: [{ url: image, width: 1200, height: 630, alt: seo.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      images: [image],
    },
  };
  if (seo.noindex) meta.robots = { index: false, follow: false };
  return meta;
}

// ---------------------------------------------------------------------------
// JSON-LD builders (per page kind). Feed the returned object into <JsonLd data={…} />.
// Additive — pages opt in; nothing renders until a page uses one.
// ---------------------------------------------------------------------------

export function serviceJsonLd(input: { name: string; description: string; path: string; areaServed?: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: input.name,
    description: input.description,
    url: `${SITE_URL}${input.path}`,
    provider: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    ...(input.areaServed ? { areaServed: input.areaServed } : {}),
  };
}

export function webSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
  };
}

export function faqJsonLd(qas: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: qas.map((qa) => ({
      "@type": "Question",
      name: qa.question,
      acceptedAnswer: { "@type": "Answer", text: qa.answer },
    })),
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: `${SITE_URL}${it.path}`,
    })),
  };
}
