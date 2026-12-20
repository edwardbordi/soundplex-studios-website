import { getCalendarItems } from "../../../../lib/events/public";
import { SHOW_SAMPLE_EVENTS } from "../../../../lib/site-config";
import RoomsView from "./RoomsView";

/** /members/rooms — each room: what's on now, the rest of today, check in, book it. */
export default async function MembersRoomsPage() {
  return <RoomsView items={await getCalendarItems()} showSamples={SHOW_SAMPLE_EVENTS} />;
}
