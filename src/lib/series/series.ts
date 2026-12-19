import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { seriesFrontmatterSchema, titleKey, type SeriesItem } from "./schema";

/** Server-only loader for content/series (recurring productions). Same shape as lib/events/events.ts. */
const DIR = path.join(process.cwd(), "content", "series");

function parseFile(fileName: string): SeriesItem {
  const raw = fs.readFileSync(path.join(DIR, fileName), "utf8");
  const { data } = matter(raw);
  const result = seriesFrontmatterSchema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  • ${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
    throw new Error(`Invalid frontmatter in content/series/${fileName}:\n${issues}`);
  }
  return result.data;
}

let cache: SeriesItem[] | null = null;

export function getAllSeries(): SeriesItem[] {
  if (cache && process.env.NODE_ENV === "production") return cache;
  if (!fs.existsSync(DIR)) return [];
  const all = fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".mdx") && !f.startsWith("_"))
    .map(parseFile);
  if (process.env.NODE_ENV === "production") cache = all;
  return all;
}

/** Title key → production, for matching HighLevel appointments. */
export function seriesByTitle(all: SeriesItem[] = getAllSeries()): Map<string, SeriesItem> {
  const map = new Map<string, SeriesItem>();
  for (const s of all) for (const t of [s.title, ...s.alsoMatches]) map.set(titleKey(t), s);
  return map;
}
