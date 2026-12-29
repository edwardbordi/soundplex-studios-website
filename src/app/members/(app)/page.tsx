import { redirect } from "next/navigation";
import { getCalendarItems } from "../../../lib/events/public";
import { SHOW_SAMPLE_EVENTS } from "../../../lib/site-config";
import { currentMember } from "../../../lib/members/server";
import NowView from "./NowView";
import Announcements from "./Announcements";
import { getActiveAnnouncements } from "../../../lib/announcements/announcements";

/** /members — "Now": check in, who's here, what's on. */
export default async function MembersNowPage() {
  // A new member who hasn't been through the welcome wizard yet goes there first (Ed, 2026-12-21).
  // Strictly null: undefined means the onboarding migration hasn't run, so nobody is sent there.
  const me = await currentMember();
  if (me && me.onboarded_at === null) redirect("/members/start");
  return (
    <>
      <Announcements items={getActiveAnnouncements()} />
      <NowView items={await getCalendarItems()} showSamples={SHOW_SAMPLE_EVENTS} />
    </>
  );
}
