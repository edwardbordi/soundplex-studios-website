import { studio } from "@/lib/admin/studio";
import { SITE_TIMEZONE } from "@/lib/site-config";
import { customFrom, KINDS, onlyKind, productionsReport, RANGES, reportCsv, type Kind, type Range } from "@/lib/events/report";

/** Studio → Reports → Productions as a spreadsheet (CSV) for the chosen range. Admins only. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  await studio.requireAdmin();
  const params = new URL(request.url).searchParams;
  const asked = params.get("range") ?? "";
  const askedType = params.get("type") ?? "";
  const custom = asked === "custom" ? customFrom(params.get("from"), params.get("to")) : null;
  const range: Range = custom ? "custom" : RANGES.some(([k]) => k === asked) ? (asked as Range) : "upcoming";
  const kind: Kind = KINDS.some(([k]) => k === askedType) ? (askedType as Kind) : "all";
  const report = onlyKind(await productionsReport(range, undefined, custom), kind);
  const day = new Date(report.generatedAt).toLocaleDateString("en-CA", { timeZone: SITE_TIMEZONE });
  return new Response(reportCsv(report, SITE_TIMEZONE), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="soundplex-productions-${custom ? `${custom.from}-to-${custom.to}` : range}${kind === "all" ? "" : `-${kind}`}-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
