/**
 * The Studio list's Status pill for a production (Ed, 2026-12-22: "a column for How people get
 * in"): when it's on, then how people get in. "Live" told nobody anything here: every published
 * production is live. Runs on raw, unvalidated frontmatter (the package calls it on the server
 * for every row, broken ones too), so it reads defensively.
 */
export type Pill = { label: string; tone: "up" | "warn" | "down" | "neutral"; title?: string };

const REPEAT_WORD: Record<string, string> = { weekly: "Weekly", "every-2-weeks": "Every 2 weeks", monthly: "Monthly" };

export function productionStatus(fm: Record<string, unknown>, today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })): Pill | null {
  if (fm.cancelled === true) return { label: "Canceled", tone: "down" };
  const price = typeof fm.ticketPrice === "number" ? ` $${Number.isInteger(fm.ticketPrice) ? fm.ticketPrice : fm.ticketPrice.toFixed(2)}` : "";
  const how = fm.admission === "ticket" ? `Ticket${price}` : fm.admission === "none" ? "Just come" : "RSVP";
  if (fm.visibility === "private") return { label: "Private", tone: "neutral", title: "Not shown on the site: the room just shows as taken." };
  const date = typeof fm.date === "string" ? fm.date : "";
  if (fm.dates === "highlevel") return { label: `HighLevel · ${how}`, tone: "up", title: "Dates come from its bookings in HighLevel." };
  const repeat = typeof fm.repeat === "string" ? REPEAT_WORD[fm.repeat] : undefined;
  if (repeat) {
    const until = typeof fm.repeatUntil === "string" ? fm.repeatUntil : "";
    if (until && until < today) return { label: "Ended", tone: "neutral" };
    return { label: `${repeat} · ${how}`, tone: "up" };
  }
  if (!date) return null;
  if (date < today) return { label: "Past", tone: "neutral" };
  const day = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
  return { label: `${day} · ${how}`, tone: "up" };
}
