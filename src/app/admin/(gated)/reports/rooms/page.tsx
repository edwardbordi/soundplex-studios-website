import Link from "next/link";
import { Card, PageHeader, StatusPill } from "@realiizlabs/admin/shell";
import { studio } from "@/lib/admin/studio";
import { SITE_TIMEZONE } from "@/lib/site-config";
import { getAllEvents } from "@/lib/events/events";
import { ROOM_NAMES } from "@/lib/events/constants";
import { getRoomBookings } from "@/lib/highlevel/room-calendar";
import { roomCheck } from "@/lib/events/room-check";

/**
 * Studio → Reports → Room check: double bookings, and HighLevel bookings that show on the site as
 * "Private booking" because no production has their name (src/lib/events/room-check.ts).
 * Read-only, from the rooms' HighLevel calendars, the next 120 days.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DAYS = 120;
const muted = { color: "var(--text-muted)" } as const;
const when = (d: Date) =>
  d.toLocaleString("en-US", { timeZone: SITE_TIMEZONE, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const until = (d: Date) => d.toLocaleString("en-US", { timeZone: SITE_TIMEZONE, hour: "numeric", minute: "2-digit" });
const room = (r: string) => ROOM_NAMES[r] ?? r;

export default async function RoomCheckPage() {
  await studio.requireAdmin();
  const now = new Date();
  const bookings = await getRoomBookings(now, new Date(now.getTime() + DAYS * 86_400_000));
  const { clashes, unmatched } = roomCheck(bookings, getAllEvents().map((e) => e.frontmatter), now);

  return (
    <>
      <PageHeader title="Room check" subtitle={`Double bookings, and bookings that show as Private on the site. Checked ${bookings.length} ${bookings.length === 1 ? "booking" : "bookings"} in the next ${DAYS} days on the rooms' HighLevel calendars.`} />

      <Card title="Double bookings" className="mt-2">
        {clashes.length === 0 ? (
          <p className="text-sm" style={muted}>
            No room is booked twice at the same time.
          </p>
        ) : (
          <>
            <p className="mb-3 text-sm" style={muted}>
              Two bookings in the same room at the same time. Move or cancel one: a production in Studio, anything else in HighLevel.
            </p>
            <div className="rz-table-wrap">
              <table className="rz-table">
                <thead>
                  <tr>
                    <th>Room</th>
                    <th>First booking</th>
                    <th>Clashes with</th>
                  </tr>
                </thead>
                <tbody>
                  {clashes.map((c) => (
                    <tr key={`${c.a.id}|${c.b.id}`}>
                      <td className="rz-fit">{room(c.room)}</td>
                      <td>
                        {c.a.title}
                        <br />
                        <span className="text-sm" style={muted}>
                          {when(c.a.start)} to {until(c.a.end)}
                        </span>
                      </td>
                      <td>
                        {c.b.title}
                        <br />
                        <span className="text-sm" style={muted}>
                          {when(c.b.start)} to {until(c.b.end)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <Card title="Showing as Private" className="mt-6">
        {unmatched.length === 0 ? (
          <p className="text-sm" style={muted}>
            Every upcoming booking in HighLevel matches a production.
          </p>
        ) : (
          <>
            <p className="mb-3 text-sm" style={muted}>
              These HighLevel bookings match no production by name, so the site shows them as a Private booking. That&apos;s right for a rental.
              For a public event, add a production with the same name, or add the name to an existing production&apos;s Other HighLevel titles.
            </p>
            <div className="rz-table-wrap">
              <table className="rz-table">
                <thead>
                  <tr>
                    <th>Name in HighLevel</th>
                    <th>Room</th>
                    <th>Next</th>
                    <th>Upcoming</th>
                  </tr>
                </thead>
                <tbody>
                  {unmatched.map((u) => (
                    <tr key={u.title}>
                      <td>{u.title}</td>
                      <td className="rz-fit">{u.rooms.map(room).join(", ")}</td>
                      <td className="rz-fit">{when(u.next)}</td>
                      <td className="rz-fit tabular-nums">{u.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm">
              <Link href="/admin/events/new">Add a production</Link>
            </p>
          </>
        )}
      </Card>
      {bookings.length === 0 ? (
        <p className="mt-4 text-sm" style={muted}>
          <StatusPill tone="warn">Heads up</StatusPill> No bookings came back from HighLevel. If the rooms do have bookings, HighLevel may not be connected here.
        </p>
      ) : null}
    </>
  );
}
