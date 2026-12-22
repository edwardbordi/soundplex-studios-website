import "server-only";
import { eventFrontmatterSchema, type EventItem } from "../events/schema";
import { syncProductions, type SyncReport } from "../highlevel/production-sync";
import { studio } from "./studio";

/**
 * After a Publish in Studio: book the rooms from the productions as they are on `main` now
 * (via the GitHub API, the same reader Studio uses), so a new or changed production reaches
 * HighLevel at once instead of at the next deploy. Items that don't validate are skipped.
 */
export async function syncProductionsFromMain(): Promise<SyncReport> {
  const slugs = await studio.readers.listSlugs("events");
  const all: EventItem[] = [];
  for (let i = 0; i < slugs.length; i += 6) {
    const batch = await Promise.all(slugs.slice(i, i + 6).map((s) => studio.readers.readItem("events", s).catch(() => null)));
    for (const item of batch) {
      const parsed = item ? eventFrontmatterSchema.safeParse(item.frontmatter) : null;
      if (parsed?.success) all.push(parsed.data as EventItem);
    }
  }
  return syncProductions(all);
}
