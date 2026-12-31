import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SITE_URL } from "../../../lib/site-config";
import { funnelPageBySlug, readFunnelPages } from "../../../lib/funnel-pages";

/**
 * /<path> → here, through the fallback rewrite in next.config.ts: a HighLevel funnel page shown
 * full-screen, framed from HighLevel (see lib/funnel-pages). The frame covers the whole window, above
 * the site's own floating pieces (Ask button, live feed), so the funnel looks exactly as in HighLevel.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return readFunnelPages().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = funnelPageBySlug(slug);
  if (!page) return {};
  return { title: { absolute: page.title }, alternates: { canonical: `${SITE_URL}${page.path}` } };
}

export default async function FunnelFrame({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = funnelPageBySlug(slug);
  if (!page) notFound();
  return (
    <main id="main" className="fixed inset-0 z-[2147483000] bg-white">
      <iframe
        src={page.url}
        title={page.title}
        className="h-full w-full border-0"
        allow="camera; microphone; autoplay; encrypted-media; fullscreen; payment; clipboard-write"
        allowFullScreen
      />
    </main>
  );
}
