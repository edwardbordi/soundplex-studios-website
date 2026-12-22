import { HELP_ARTICLES, type HelpArticle } from "@realiizlabs/admin/studio-ui";

/**
 * SoundPlex's own Help center articles (Ed, 2026-12-22: "make it very clear for George" what goes in
 * Studio and what goes in HighLevel). Studio's help is shared by every site and has no place for a
 * site's own pages yet, so these are added to its list when this module loads (StudioProvider imports
 * it). They show first under Events, and search and the Ask assistant find them like any other.
 * When the package grows a proper hook for site articles, move these there.
 */
const SOUNDPLEX: HelpArticle[] = [
  {
    id: "soundplex-what-goes-where",
    section: "events",
    title: "SoundPlex: what goes in Studio, what goes in HighLevel",
    summary: "Public productions are made in Studio. Private bookings (members, rentals, your own sessions) stay in HighLevel.",
    keywords: ["highlevel", "calendar", "where", "book a room", "rental", "private", "member booking", "production", "event"],
    body: `
Two places hold the SoundPlex calendar. Each has its own job.

| You want to | Do it in |
|---|---|
| Add a public event, one time or repeating | **Studio**, Studio Productions |
| Change a production's date, time, room or how often it repeats | **Studio** |
| Change a description, picture, price, or how people get in | **Studio** |
| Cancel or remove a production | **Studio** |
| Change the dates of an older production whose status says **HighLevel** | **HighLevel** |
| A member wants to book a room | The member books it in the **members area** on the site |
| Book a room for a rental, your own session, or to block time | **HighLevel**, on that room's calendar |

## Public productions: Studio

Anything the public can see, sign up for or buy a ticket to is a **Studio Production**. Make it in Studio and the website does the rest: it gets its own page, it shows on the calendar, and the room is booked in HighLevel for you within a minute of publishing. Don't also book it in HighLevel, or the room is booked twice.

## Private bookings: HighLevel

Member room bookings, rentals and your own sessions are not productions. They never go in Studio.

- **Members** book rooms themselves in the members area. The booking lands on the room's calendar in HighLevel and you get a notification so you can invoice them.
- **You** book rentals and your own time straight on the room's calendar in HighLevel.

On the website these show as **Private booking**: the room is taken, with no name or details.
`,
  },
  {
    id: "soundplex-new-production",
    section: "events",
    title: "SoundPlex: adding a production",
    summary: "New production, pick the date, time and room, choose how people get in, publish. The room books itself.",
    keywords: ["new production", "add event", "repeat", "weekly", "monthly", "rsvp", "ticket", "price", "capacity", "room"],
    body: `
1. In the sidebar, open **Studio Productions** and press **New production**.
2. Fill in the **Title**, a short **Summary**, and **What kind of event**.
3. **Visibility**: **Public** for everyone, **Members** for the members area only, **Private** to keep it off the site.
4. **Dates are set**: choose **Here**.
5. Set the **Date**, **Start** and **End** time, and the **Venue** (the room). **The whole building** books all three rooms.
6. **Repeats**: **None** for a one-time event, or **Weekly**, **Every 2 weeks** or **Monthly**. Monthly keeps the same week of the month as the first date, like every 2nd Tuesday. You can add **Repeats until** and **Skip these dates** if you need them.
7. Under **How people get in**, choose one:
   - **RSVP**: free. People sign up on the site and land on the room's RSVP calendar in HighLevel.
   - **Ticket**: paid by card on the site. Enter the **Ticket price ($)** as a number, like 15.
   - **None**: no sign-up. The site says "No RSVP needed. Just come."
8. **Capacity** (optional) stops sign-ups or ticket sales at that many. Empty means the room's own size.
9. Add a **Picture** if you have one, then save, check and **Publish**.

About a minute after it publishes, the room shows as booked on its HighLevel calendar. The booking's description starts "Booked from Studio". Leave that booking alone in HighLevel: change it in Studio and the site updates HighLevel for you.

## Changing or canceling

Open the production in Studio, change it, and publish. A new date or time moves the HighLevel booking. Ticking **Canceled**, or removing the production, cancels the booking.
`,
  },
  {
    id: "soundplex-tickets",
    section: "events",
    title: "SoundPlex: tickets, who's coming, and refunds",
    summary: "Where RSVPs and ticket buyers show up in HighLevel, and how refunds work.",
    keywords: ["ticket", "stripe", "refund", "who is coming", "rsvp list", "attendees", "paid", "receipt"],
    body: `
## Who's coming

Everyone who RSVPs or buys a ticket gets a booking on that room's **RSVPs** calendar in HighLevel, at the production's time. HighLevel shows the count for each date, like 14/80, and sends the reminders. Each person's contact gets the tag rsvp- followed by the production's web address. Ticket buyers also get the tags **paid-ticket** and **ticket-** followed by the web address.

## Tickets

People pay by card on a secure Stripe page. Nobody is added to HighLevel until the payment goes through. Stripe emails them the receipt, and the money goes to the SoundPlex Stripe account. Each ticket buyer's booking says "Paid ticket" with the amount.

## Refunds

Refunds are done by hand. Find the payment in Stripe under **Payments** and press **Refund**. Then delete or cancel that person's booking on the RSVPs calendar in HighLevel. The website never cancels a paid ticket on its own.

## The older productions

Productions whose Studio status starts with **HighLevel** (Kind Kamera, Gourmet Mama and the others from before) keep their dates in HighLevel. Their details, price and how people get in are still edited in Studio. To move one fully into Studio, switch **Dates are set** to **Here**, enter its date, time, room and repeat, publish, then delete its old repeating booking in HighLevel.
`,
  },
];

for (const a of [...SOUNDPLEX].reverse()) {
  if (!HELP_ARTICLES.some((x) => x.id === a.id)) {
    const first = HELP_ARTICLES.findIndex((x) => x.section === "events");
    HELP_ARTICLES.splice(first < 0 ? HELP_ARTICLES.length : first, 0, a);
  }
}
