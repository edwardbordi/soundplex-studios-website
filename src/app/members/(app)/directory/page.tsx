import { cleanServices, FULL_COLS, isMissingColumn } from "../../../../lib/members/full-profile";
import { membersServer } from "../../../../lib/members/server";
import Directory, { type DirMember } from "./Directory";

/**
 * /members/directory — every active member, as profile cards (real, from the members database;
 * RLS lets an active member see active members). Never selects the sign-in email; shows the
 * member's own optional phone and contact email (members-only, never on the public wall).
 * The message icon shows only for people you can message (their privacy settings and blocks,
 * checked by the database: messageable_ids).
 */
export default async function MembersDirectoryPage() {
  const sb = await membersServer();
  let list: DirMember[] = [];
  let meId = "";
  if (sb) {
    const BASE = "id, first_name, last_name, role, business, offers, looking, photo_url, socials, phone, contact_email";
    const members = async () => {
      // The full-profile columns (services, website…) once their migration has run; the older set until then.
      const full = await sb.from("members").select(`${BASE}, ${FULL_COLS}`).eq("status", "active").order("first_name");
      return isMissingColumn(full.error) ? sb.from("members").select(BASE).eq("status", "active").order("first_name") : full;
    };
    const [{ data: auth }, { data }, { data: ok }] = await Promise.all([sb.auth.getUser(), members(), sb.rpc("messageable_ids")]);
    meId = auth.user?.id ?? "";
    const canMsg = new Set(Array.isArray(ok) ? (ok as string[]) : []);
    list = ((data ?? []) as unknown as (Omit<DirMember, "can_message" | "services"> & { services?: unknown })[]).map((m) => ({
      ...m,
      socials: Array.isArray(m.socials) ? m.socials : [],
      services: cleanServices(m.services),
      website: typeof m.website === "string" ? m.website : null,
      can_message: canMsg.has(m.id),
    }));
  }
  return <Directory list={list} meId={meId} />;
}
