import { PageHeader } from "@realiizlabs/admin/shell";
import { studio } from "@/lib/admin/studio";
import { listMembers, listRoster, referralReport } from "@/lib/members/admin-actions";
import CollectiveTabs, { type CollectiveView } from "./CollectiveTabs";
import MembersManager from "./MembersManager";
import ReferralReport from "./ReferralReport";
import LevelsTab from "./LevelsTab";
import { listLevels } from "@/lib/members/level-actions";
import WallOrderTab from "./WallOrderTab";

/**
 * Studio → Members (Ed, 2026-10-28): invite a Plex Collective member (after checking their
 * membership is paid), pause a lapsed one, remove someone. Invitation only: no self-signup.
 * 2026-12-22: import a whole list first (no emails), then invite one, some or all.
 * 2026-12-25: three tabs under the header: Members · Wall order · Referrals (?view=).
 */
const HEADER = {
  eyebrow: "People/members",
  title: "Members",
  subtitle: "The Plex Collective. Invite someone once their membership is paid; they get an email to set up their account. Pause a membership that lapses; they keep their profile but see nothing.",
};

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await studio.requireAdmin();
  const { view: raw } = await searchParams;
  const view: CollectiveView = raw === "wall" || raw === "referrals" || raw === "levels" ? raw : "members";

  if (view === "levels") {
    const res = await listLevels();
    return (
      <>
        <PageHeader {...HEADER} />
        <CollectiveTabs view={view} />
        <LevelsTab initial={res.ok ? res.levels : []} error={res.ok ? null : res.error === "not-configured" ? "The members database isn’t connected yet." : res.error} />
      </>
    );
  }

  if (view === "referrals") {
    const res = await referralReport();
    return (
      <>
        <PageHeader {...HEADER} />
        <CollectiveTabs view={view} />
        <ReferralReport report={res.ok ? res.report : null} error={res.ok ? null : res.error} />
      </>
    );
  }

  if (view === "wall") {
    const res = await listMembers();
    return (
      <>
        <PageHeader {...HEADER} />
        <CollectiveTabs view={view} />
        {res.ok ? <WallOrderTab initial={res.members} /> : <p className="text-sm" style={{ color: "var(--text-muted)" }}>{res.error === "not-configured" ? "The members database isn’t connected yet." : `Couldn’t load the list: ${res.error}`}</p>}
      </>
    );
  }

  const [res, roster, lv] = await Promise.all([listMembers(), listRoster(), listLevels()]);
  return (
    <MembersManager
      initial={res.ok ? res.members : []}
      configured={res.ok || res.error !== "not-configured"}
      loadError={res.ok || res.error === "not-configured" ? null : res.error}
      roster={roster.ok ? roster.rows : []}
      rosterError={roster.ok ? null : roster.error}
      levels={lv.ok ? lv.levels : []}
      assignments={lv.ok ? lv.assignments : []}
      tabs
    />
  );
}
