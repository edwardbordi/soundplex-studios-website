/**
 * Book the rooms in HighLevel for productions whose dates are set in Studio, from the files in
 * this folder (lib/highlevel/production-sync.ts). Shows what it would do first.
 *
 *   Preview (changes nothing):
 *     npx -y tsx --conditions=react-server --env-file=.env.local scripts/sync-productions.ts
 *   Do it:
 *     npx -y tsx --conditions=react-server --env-file=.env.local scripts/sync-productions.ts --go
 *
 * ⚠ .env.local points at SoundPlex's real HighLevel: --go books real rooms on George's calendars.
 * Prints no secrets.
 */
import { getAllEvents } from "../src/lib/events/events";
import { syncProductions } from "../src/lib/highlevel/production-sync";

async function main() {
  const go = process.argv.includes("--go");
  console.log(go ? "BOOKING in HighLevel.\n" : "PREVIEW only. Run again with --go to do it.\n");
  const r = await syncProductions(
    getAllEvents().map((e) => e.frontmatter),
    { dryRun: !go },
  );
  if (!r.ran) return console.log(r.why);
  const show = (head: string, list: string[]) => list.length && console.log(`${head} (${list.length})\n${list.map((l) => `  ${l}`).join("\n")}\n`);
  show(go ? "Booked" : "Would book", r.booked);
  show(go ? "Replaced (changed in Studio)" : "Would replace (changed in Studio)", r.replaced);
  show(go ? "Cancelled" : "Would cancel", r.cancelled);
  show("Already booked by hand in HighLevel (left alone)", r.alreadyInHighLevel);
  show("Already booked, unchanged", r.kept);
  show("FAILED", r.failed);
  if (!r.booked.length && !r.replaced.length && !r.cancelled.length && !r.failed.length) console.log("Nothing to do: HighLevel matches Studio.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
