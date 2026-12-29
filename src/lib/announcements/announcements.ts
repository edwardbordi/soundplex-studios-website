import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { announcementFrontmatterSchema, type Announcement } from "./schema";

/** Server-only loader, same shape as lib/rooms/rooms.ts. A bad file is skipped, never breaks the members home. */
const DIR = path.join(process.cwd(), "content", "announcements");

function all(): Announcement[] {
  if (!fs.existsSync(DIR)) return [];
  const out: Announcement[] = [];
  for (const f of fs.readdirSync(DIR)) {
    if (!f.endsWith(".mdx") || f.startsWith("_")) continue;
    const r = announcementFrontmatterSchema.safeParse(matter(fs.readFileSync(path.join(DIR, f), "utf8")).data);
    if (r.success) out.push(r.data);
    else console.error(`[announcements] skipped content/announcements/${f}: ${r.error.issues.map((i) => i.message).join("; ")}`);
  }
  return out;
}

/** Today's date at SoundPlex (New Jersey), YYYY-MM-DD. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

/** The announcements showing today, newest first. */
export function getActiveAnnouncements(): Announcement[] {
  const d = today();
  return all()
    .filter((a) => a.showFrom <= d && d <= a.showUntil)
    .sort((a, b) => b.showFrom.localeCompare(a.showFrom));
}
