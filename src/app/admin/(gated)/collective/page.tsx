import { studio } from "@/lib/admin/studio";
import { listMembers, listRoster } from "@/lib/members/admin-actions";
import MembersManager from "./MembersManager";

/**
 * Studio → Members (Ed, 2026-10-28): invite a Plex Collective member (after checking their
 * membership is paid), pause a lapsed one, remove someone. Invitation only: no self-signup.
 * 2026-12-22: import a whole list first (no emails), then invite one, some or all.
 */
export default async function MembersPage() {
  await studio.requireAdmin();
  const [res, roster] = await Promise.all([listMembers(), listRoster()]);
  return (
    <MembersManager
      initial={res.ok ? res.members : []}
      configured={res.ok || res.error !== "not-configured"}
      loadError={res.ok || res.error === "not-configured" ? null : res.error}
      roster={roster.ok ? roster.rows : []}
      rosterError={roster.ok ? null : roster.error}
    />
  );
}
