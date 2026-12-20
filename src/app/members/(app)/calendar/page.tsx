import { getCalendarItems } from "../../../../lib/events/public";
import { SHOW_SAMPLE_EVENTS } from "../../../../lib/site-config";
import CalendarView from "./CalendarView";

/** /members/calendar — every night ahead, members-only nights included, with RSVPs. */
export default async function MembersCalendarPage() {
  return <CalendarView items={await getCalendarItems()} showSamples={SHOW_SAMPLE_EVENTS} />;
}
