"use client";

import { Fragment, useState, useSyncExternalStore, type ReactNode } from "react";
import { HELP_ARTICLES, HELP_SECTIONS, searchHelp, type HelpArticle, type HelpSectionId } from "../../../../lib/members/help";
import { EYEBROW, Em, PANEL, PageHead } from "../shared";
import Figure from "./Figures";

/**
 * The Help center, modeled on Studio's (Ed, 2026-12-25): a search box, the sections down the left
 * (a sideways row on a phone), and a section's articles, search results, or one article. The open
 * article or section lives in the URL hash (#article-id or #s-section), so links can point at it.
 */
type View = { kind: "section"; id: HelpSectionId } | { kind: "article"; a: HelpArticle };

function fromHash(hash: string): View {
  const id = hash.replace(/^#/, "");
  if (id.startsWith("s-")) {
    const s = HELP_SECTIONS.find((x) => x.id === id.slice(2));
    if (s) return { kind: "section", id: s.id };
  }
  const a = HELP_ARTICLES.find((x) => x.id === id);
  return a ? { kind: "article", a } : { kind: "section", id: "start" };
}

const Arrow = ({ back = false }: { back?: boolean }) => (
  <svg viewBox="0 0 24 24" className={`h-4 w-4 ${back ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

const subHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

export default function MembersHelp() {
  const hash = useSyncExternalStore(subHash, () => window.location.hash, () => "");
  const view = fromHash(hash);
  const [q, setQ] = useState("");
  const go = (h: string) => {
    setQ("");
    window.history.pushState(null, "", `#${h}`);
    window.dispatchEvent(new Event("hashchange"));
    window.scrollTo({ top: 0 });
  };
  const hits = q.trim().length > 1 ? searchHelp(q) : null;
  const active = view.kind === "section" ? view.id : view.a.section;

  return (
    <>
      <PageHead
        eyebrow="Help"
        title={
          <>
            Help <Em>center.</Em>
          </>
        }
        sub="Everything about the members area, in plain English. Search, or browse by section."
      />
      <div className="relative mb-6 max-w-xl">
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-(--mx-faint)" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search help, for example “book a room”"
          aria-label="Search help"
          className="w-full rounded-[6px] border border-(--mx-line-strong) bg-(--mx-field) py-3 pl-10 pr-3 text-[15.5px] text-(--mx-text) outline-none placeholder:text-(--mx-faint) focus:border-[#d4a030]"
        />
      </div>

      <div className="grid gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Help sections" className="flex gap-1 overflow-x-auto [scrollbar-width:none] md:flex-col md:overflow-visible">
          {HELP_SECTIONS.map((s) => {
            const on = !hits && s.id === active;
            return (
              <a
                key={s.id}
                href={`#s-${s.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  go(`s-${s.id}`);
                }}
                aria-current={on ? "page" : undefined}
                className={`relative shrink-0 whitespace-nowrap rounded-[6px] px-3 py-2 text-[14.5px] transition-colors ${on ? "bg-(--mx-hover) font-medium text-(--mx-text)" : "text-(--mx-muted) hover:text-(--mx-text)"}`}
              >
                {on && <span className="absolute inset-y-2 left-0 hidden w-[3px] rounded-r bg-(--mx-gold) md:block" aria-hidden="true" />}
                {s.title}
              </a>
            );
          })}
        </nav>

        <div className="min-w-0">
          {hits ? (
            <section>
              <p className={EYEBROW}>{hits.length ? `${hits.length} result${hits.length === 1 ? "" : "s"}` : "No results"}</p>
              {hits.length === 0 ? (
                <div className={`${PANEL} mt-3 p-6`}>
                  <p className="text-[15.5px]">No articles match “{q}”.</p>
                  <p className="mt-1 text-[14px] text-(--mx-muted)">Try other words, or press the gold Ask button at the bottom right.</p>
                </div>
              ) : (
                <ul className="mt-3 space-y-3">
                  {hits.map(({ article, snippet }) => (
                    <ArticleLink key={article.id} a={article} onOpen={() => go(article.id)} meta={HELP_SECTIONS.find((s) => s.id === article.section)?.title}>
                      {snippet}
                    </ArticleLink>
                  ))}
                </ul>
              )}
            </section>
          ) : view.kind === "section" ? (
            <SectionView id={view.id} onOpen={(a) => go(a.id)} />
          ) : (
            <ArticleView a={view.a} onOpen={(a) => go(a.id)} onSection={(id) => go(`s-${id}`)} />
          )}
        </div>
      </div>
    </>
  );
}

function ArticleLink({ a, onOpen, meta, children }: { a: HelpArticle; onOpen: () => void; meta?: string; children: ReactNode }) {
  return (
    <li>
      <a
        href={`#${a.id}`}
        onClick={(e) => {
          e.preventDefault();
          onOpen();
        }}
        className={`${PANEL} group flex items-center gap-4 p-4 transition-colors hover:border-(--mx-gold)/50 sm:p-5`}
      >
        <span className="min-w-0 flex-1">
          {meta && <span className={`${EYEBROW} block`}>{meta}</span>}
          <span className="mt-0.5 block font-[family-name:var(--font-poppins)] text-[16.5px] font-medium">{a.title}</span>
          <span className="mt-1 block text-[14px] text-(--mx-muted)">{children}</span>
        </span>
        <span className="text-(--mx-faint) transition-colors group-hover:text-(--mx-gold-text)">
          <Arrow />
        </span>
      </a>
    </li>
  );
}

function SectionView({ id, onOpen }: { id: HelpSectionId; onOpen: (a: HelpArticle) => void }) {
  const s = HELP_SECTIONS.find((x) => x.id === id) ?? HELP_SECTIONS[0];
  const list = HELP_ARTICLES.filter((a) => a.section === s.id);
  return (
    <section>
      <h2 className="font-[family-name:var(--font-poppins)] text-[22px] font-medium">{s.title}</h2>
      <p className="mt-1 text-[15px] text-(--mx-muted)">{s.blurb}</p>
      <ul className="mt-5 space-y-3">
        {list.map((a) => (
          <ArticleLink key={a.id} a={a} onOpen={() => onOpen(a)}>
            {a.summary}
          </ArticleLink>
        ))}
      </ul>
    </section>
  );
}

function ArticleView({ a, onOpen, onSection }: { a: HelpArticle; onOpen: (a: HelpArticle) => void; onSection: (id: HelpSectionId) => void }) {
  const s = HELP_SECTIONS.find((x) => x.id === a.section) ?? HELP_SECTIONS[0];
  const siblings = HELP_ARTICLES.filter((x) => x.section === a.section);
  const i = siblings.findIndex((x) => x.id === a.id);
  const related = (a.related ?? []).map((id) => HELP_ARTICLES.find((x) => x.id === id)).filter((x): x is HelpArticle => !!x);
  const prev = siblings[i - 1];
  const next = siblings[i + 1];
  return (
    <article>
      <a
        href={`#s-${s.id}`}
        onClick={(e) => {
          e.preventDefault();
          onSection(s.id);
        }}
        className="inline-flex items-center gap-1.5 text-[13.5px] text-(--mx-muted) hover:text-(--mx-text)"
      >
        <Arrow back /> {s.title}
      </a>
      <h2 className="mt-3 font-[family-name:var(--font-poppins)] text-[28px] font-medium leading-tight">{a.title}</h2>
      <p className="mt-1.5 text-[16px] text-(--mx-muted)">{a.summary}</p>
      <p className="mt-2 text-[12.5px] text-(--mx-faint)">
        {s.title} · {Math.max(1, Math.round(a.body.split(/\s+/).length / 200))} min read
      </p>
      <div className={`${PANEL} mt-5 p-5 sm:p-8`}>
        <Md text={a.body} />
      </div>
      {related.length > 0 && (
        <section className="mt-6">
          <p className={EYEBROW}>Related</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {related.map((r) => (
              <a
                key={r.id}
                href={`#${r.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onOpen(r);
                }}
                className={`${PANEL} block p-4 transition-colors hover:border-(--mx-gold)/50`}
              >
                <span className="block text-[14.5px] font-medium">{r.title}</span>
                <span className="mt-1 block text-[13px] text-(--mx-muted)">{r.summary}</span>
              </a>
            ))}
          </div>
        </section>
      )}
      {(prev || next) && (
        <div className="mt-5 flex flex-wrap justify-between gap-3">
          {prev ? (
            <button type="button" onClick={() => onOpen(prev)} className="inline-flex items-center gap-2 rounded-[4px] border border-(--mx-line-strong) px-4 py-2 text-[14px] text-(--mx-soft) hover:border-(--mx-gold) hover:text-(--mx-text)">
              <Arrow back /> {prev.title}
            </button>
          ) : (
            <span />
          )}
          {next && (
            <button type="button" onClick={() => onOpen(next)} className="inline-flex items-center gap-2 rounded-[4px] border border-(--mx-line-strong) px-4 py-2 text-[14px] text-(--mx-soft) hover:border-(--mx-gold) hover:text-(--mx-text)">
              {next.title} <Arrow />
            </button>
          )}
        </div>
      )}
    </article>
  );
}

// ── A small Markdown renderer: ## headings, paragraphs, - and 1. lists, **bold**. No HTML passes through. ──
type Block = { t: "h2" | "p"; text: string } | { t: "ul" | "ol"; items: string[] } | { t: "callout"; kind: string; text: string } | { t: "figure"; id: string; caption: string };

function parse(md: string): Block[] {
  const lines = md.replace(/\r/g, "").split("\n");
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fig = /^::figure\s+(\S+)\s*(.*)$/.exec(line);
    if (fig) {
      out.push({ t: "figure", id: fig[1], caption: fig[2] });
      i++;
      continue;
    }
    if (line.startsWith(">")) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) buf.push(lines[i++].replace(/^>\s?/, ""));
      const text = buf.join(" ");
      const m = /^\*\*([^*:]+):\*\*\s*(.*)$/.exec(text);
      out.push({ t: "callout", kind: m ? m[1] : "Note", text: m ? m[2] : text });
      continue;
    }
    const h = /^##\s+(.*)$/.exec(line);
    if (h) {
      out.push({ t: "h2", text: h[1] });
      i++;
      continue;
    }
    if (/^\s*-\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*-\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*-\s+/, ""));
      out.push({ t: "ul", items });
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      out.push({ t: "ol", items });
      continue;
    }
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^##\s|^\s*-\s|^\s*\d+[.)]\s|^>|^::figure/.test(lines[i])) buf.push(lines[i++].trim());
    out.push({ t: "p", text: buf.join(" ") });
  }
  return out;
}

function inline(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i} className="font-medium text-(--mx-text)">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

const CALLOUT: Record<string, { icon: string; cls: string }> = {
  Tip: { icon: "M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z", cls: "border-(--mx-gold)/45 bg-(--mx-gold)/[0.07]" },
  Example: { icon: "M4 6h16M4 12h10M4 18h7", cls: "border-(--mx-line-strong) bg-(--mx-field)" },
  "Good to know": { icon: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01", cls: "border-(--mx-line-strong) bg-(--mx-field)" },
};
function Callout({ kind, text }: { kind: string; text: string }) {
  const c = CALLOUT[kind] ?? CALLOUT["Good to know"];
  return (
    <div className={`flex gap-3 rounded-[8px] border px-4 py-3.5 ${c.cls}`}>
      <svg viewBox="0 0 24 24" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-(--mx-gold-text)" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={c.icon} />
      </svg>
      <div className="min-w-0">
        <p className="text-[11.5px] font-medium uppercase tracking-[0.14em] text-(--mx-gold-text)">{kind}</p>
        <p className="mt-1 text-[15px] leading-relaxed text-(--mx-soft)">{inline(text)}</p>
      </div>
    </div>
  );
}

function Md({ text }: { text: string }) {
  const p = "text-[15.5px] leading-relaxed text-(--mx-soft)";
  return (
    <div className="space-y-4">
      {parse(text).map((b, i) =>
        b.t === "h2" ? (
          <h3 key={i} className="pt-2 font-[family-name:var(--font-poppins)] text-[18px] font-medium">
            {b.text}
          </h3>
        ) : b.t === "p" ? (
          <p key={i} className={p}>
            {inline(b.text)}
          </p>
        ) : b.t === "ul" ? (
          <ul key={i} className={`${p} space-y-2`}>
            {b.items.map((it, j) => (
              <li key={j} className="flex gap-3">
                {/* A good example gets a green check, a weak one a red cross (Ed, 2026-12-27): an
                    item that starts with "**Good:**" or "**Too …:**". Everything else, a gold dot. */}
                {/^\*\*Good:\*\*/.test(it) ? (
                  <svg viewBox="0 0 24 24" className="mt-[0.2em] h-[18px] w-[18px] shrink-0 text-[#4cc773]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-label="Good example" role="img">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : /^\*\*Too [^*]+:\*\*/.test(it) ? (
                  <svg viewBox="0 0 24 24" className="mt-[0.2em] h-[18px] w-[18px] shrink-0 text-[#e2735e]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-label="Weak example" role="img">
                    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
                  </svg>
                ) : /^\[x\]\s/.test(it) ? (
                  // A checklist item: "[x] text" (Ed, 2026-12-27), a gold check in a box.
                  <span className="mt-[0.15em] grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[4px] border border-(--mx-gold)/60 text-(--mx-gold-text)" aria-hidden="true">
                    <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                ) : (
                  <span className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-(--mx-gold)" aria-hidden="true" />
                )}
                <span>{inline(it.replace(/^\[x\]\s/, ""))}</span>
              </li>
            ))}
          </ul>
        ) : b.t === "figure" ? (
          <Figure key={i} id={b.id} caption={b.caption} />
        ) : b.t === "callout" ? (
          <Callout key={i} kind={b.kind} text={b.text} />
        ) : b.t === "ol" ? (
          <ol key={i} className={`${p} space-y-2.5`}>
            {b.items.map((it, j) => (
              <li key={j} className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-(--mx-gold)/15 text-[12.5px] font-semibold text-(--mx-gold-text)">{j + 1}</span>
                <span>{inline(it)}</span>
              </li>
            ))}
          </ol>
        ) : null,
      )}
    </div>
  );
}
