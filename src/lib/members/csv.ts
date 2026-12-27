/**
 * Reading a member list (CSV) for Studio → Members → Import list (Ed, 2026-12-22). Pure, so it
 * runs in the browser for the preview. Copes with what a HighLevel export looks like: a title
 * line before the header ("Export_Contacts_All_…"), quoted fields, a BOM, Windows line endings,
 * and phones with a leading 1. Columns are found by their header words, in any order.
 */
export type ParsedMember = { first_name: string; last_name: string; email: string; phone: string; business: string; levels: string };
export type ParseResult = { rows: ParsedMember[]; missing: string[] };

/** Split CSV text into rows of cells (handles "quoted, fields" and "" escapes). */
export function csvRows(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      out.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    out.push(row);
  }
  return out.filter((r) => r.some((x) => x.trim()));
}

const norm = (h: string) => h.toLowerCase().replace(/[^a-z]/g, "");
const FIND: Record<keyof ParsedMember, (h: string) => boolean> = {
  first_name: (h) => h === "firstname" || h === "first" || h === "givenname",
  last_name: (h) => h === "lastname" || h === "last" || h === "surname" || h === "familyname",
  email: (h) => h === "email" || h === "emailaddress",
  phone: (h) => h === "phone" || h === "phonenumber" || h === "mobile" || h === "cell" || h === "mobilephone",
  business: (h) => h === "businessname" || h === "business" || h === "company" || h === "companyname" || h === "organization",
  // Member levels (Ed, 2026-12-27): "Founding member; Plex Collective" in one cell.
  levels: (h) => ["level", "levels", "memberlevel", "memberlevels", "membershiplevel", "membershiplevels", "membership", "membershiptype", "membertype", "tier"].includes(h),
};

export function parseMemberCsv(text: string): ParseResult {
  const rows = csvRows(text);
  // The header is the first row that names an email column (skips a title line above it).
  const at = rows.findIndex((r) => r.some((c) => FIND.email(norm(c))));
  if (at < 0) return { rows: [], missing: ["Email"] };
  const header = rows[at].map(norm);
  const col = Object.fromEntries(
    (Object.keys(FIND) as (keyof ParsedMember)[]).map((k) => [k, header.findIndex((h) => FIND[k](h))]),
  ) as Record<keyof ParsedMember, number>;
  // A single "Name" column instead of first/last: split it.
  const nameCol = col.first_name < 0 ? header.findIndex((h) => h === "name" || h === "fullname") : -1;
  const missing = [col.email < 0 && "Email", col.first_name < 0 && nameCol < 0 && "First name"].filter(Boolean) as string[];
  if (missing.length) return { rows: [], missing };

  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
  const parsed = rows.slice(at + 1).map((r) => {
    let first = get(r, col.first_name);
    let last = get(r, col.last_name);
    if (nameCol >= 0) {
      const [a, ...b] = get(r, nameCol).split(/\s+/);
      first = a ?? "";
      last = b.join(" ");
    }
    return { first_name: first, last_name: last, email: get(r, col.email).toLowerCase(), phone: get(r, col.phone), business: get(r, col.business), levels: get(r, col.levels) };
  });
  return { rows: parsed.filter((p) => p.email || p.first_name), missing: [] };
}
