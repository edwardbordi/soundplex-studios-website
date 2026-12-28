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
    keywords: ["new production", "add event", "repeat", "weekly", "monthly", "rsvp", "ticket", "price", "capacity", "room", "partner", "promoter", "eventbrite", "outside", "another site", "double booked"],
    body: `
1. In the sidebar, open **Studio Productions** and press **New production**.
2. Fill in the **Name of the production**, a **Short description**, and **What kind of event**. The **Web address** fills in from the name.
3. **Visibility**: **Public** for everyone, **Members only** for the members area, **Private** to keep it off the site.
4. **Dates are set**: choose **Here in Studio**. Not sure? Read [Dates set here or in HighLevel](#soundplex-dates).
5. Set the **Date**, when it **Starts** and **Ends**, and the **Room**. **The whole building** books all three rooms.
6. **Repeats**: **Doesn't repeat** for a one-time event, or **Weekly**, **Every 2 weeks** or **Monthly**. Monthly keeps the same week of the month as the first date, like every 2nd Tuesday. **Repeats until** and **Skip these dates** appear once it repeats.
7. Under **How people get in**, choose one. Each choice shows only the boxes it needs:
   - **RSVP on our site (free)**: people sign up on the site and land on the room's RSVP calendar in HighLevel.
   - **Tickets on our site (paid)**: enter the **Ticket price** as a number, like 15. A **Ticket description** is optional.
   - **Tickets or sign-up on another site**: for a partner or promoter who takes the sign-ups on their own page, like Eventbrite or their website. Paste that page in **Page where people sign up**. **Button text** (like RSVP on 5 Degrees) and **Price to show** (like Free or $25) are optional. Nobody signs up on SoundPlex, so you won't see these people in HighLevel.
   - **Just come (no sign-up)**: the site says "No RSVP needed. Just come." **Price to show** is optional, like $10 at the door.
8. **Capacity** (optional, for RSVP and tickets on our site) stops sign-ups or ticket sales at that many.
9. Add a **Picture** if you have one, then save, check and **Publish**.

Whichever choice you pick, the room is booked in HighLevel for that time. If you switch the choice later, the boxes that no longer apply are cleared when you save.

The sections below the picture start closed: **More details**, **Canceled or moved** and **Internal**. Open them only when you need them.

About a minute after it publishes, the room shows as booked on its HighLevel calendar. The booking's description starts "Booked from Studio". Leave that booking alone in HighLevel: change it in Studio and the site updates HighLevel for you.

## Changing or canceling

Open the production in Studio, change it, and publish. A new date or time moves the HighLevel booking. Ticking **Canceled**, or removing the production, cancels the booking.

## Checking for double bookings

The site always books a production's room, even if something else is already there. Open **Reports**, then **Room check**, to see any room booked twice at the same time. The same page lists HighLevel bookings that show on the site as **Private booking** because no production has their name.
`,
  },
  {
    id: "soundplex-dates",
    section: "events",
    title: "SoundPlex: dates set here or in HighLevel",
    summary: "Every production gets its dates from one place: Studio or HighLevel. When to use each, and how to work with either one.",
    keywords: ["dates are set", "here in studio", "in highlevel", "highlevel", "calendar", "recurring", "repeat", "booking", "appointment", "other highlevel titles", "series"],
    body: `
Every production has one setting that decides where its dates come from: **Dates are set**. It has two choices, and each production uses exactly one of them.

| | **Here in Studio** | **In HighLevel** |
|---|---|---|
| Where you set the date, time and room | In the production, in Studio | On the room's calendar in HighLevel |
| Who books the room | The website, for you, after you publish | You, in HighLevel |
| Repeats | Set in Studio: weekly, every 2 weeks or monthly | Whatever pattern the HighLevel bookings follow |
| What the Date in Studio means | The day it happens (or first happens) | Only when the series started |
| Best for | Anything new | Older series already set up in HighLevel |

## Here in Studio (the usual choice)

Pick this for **every new production**. You set everything in one place and the website does the rest.

**Why you'd choose it**

- You enter the date, time and room once. The site books the room on the HighLevel calendar about a minute after you publish, so it's never typed twice.
- Repeats are simple: weekly, every 2 weeks or monthly, with an end date and days to skip.
- Changes follow through. Move the date or time in Studio and the HighLevel booking moves too. Cancel or remove the production and the booking is canceled.

**How to set it up**

1. Set **Dates are set** to **Here in Studio**.
2. Fill in the **Date**, when it **Starts** and **Ends**, and the **Room**. All four are needed to book the room.
3. If it repeats, pick how often under **Repeats**. **Repeats until** and **Skip these dates** appear for repeating productions.
4. Publish.

**Afterward**

- In HighLevel, its booking says "Booked from Studio" at the start of the description. **Leave that booking alone.** If you change or delete it in HighLevel, the site puts it back the next time it checks (after any publish, and once a day), because Studio is in charge of it.
- To change anything, change it in Studio and publish.

## In HighLevel (for older series)

Pick this only for a production whose dates **already live in HighLevel**, usually a long-running series that was set up there before Studio, with its own pattern of bookings.

**Why you'd choose it**

- The bookings already exist in HighLevel and you don't want to set them up again.
- The pattern doesn't fit weekly, every 2 weeks or monthly, so it's easier to keep booking each date by hand in HighLevel.

**How it works**

The site looks at the room calendars in HighLevel and finds every booking whose title matches the production's **Name**. Each one shows on the site with this production's description, picture and sign-up details. Studio supplies the details; HighLevel supplies the dates.

**How to set it up**

1. Set **Dates are set** to **In HighLevel**.
2. Make sure the production's **Name** matches the HighLevel booking title exactly (capital letters don't matter).
3. If some bookings use a different title, add each one under **More details**, in **Other HighLevel titles**. That field only appears for productions dated in HighLevel.
4. The **Date** in Studio is only when the series started. It doesn't create or move any booking.
5. Publish.

**Afterward**

- Add, move or cancel dates **in HighLevel**, on the room's calendar, using the same title.
- Change the description, picture, price or how people get in **in Studio**.
- The site never books, moves or cancels anything for these productions. HighLevel is in charge of their dates.

## Switching from HighLevel to Studio

You can move an older series over to **Here in Studio** whenever you like:

1. Open the production and set **Dates are set** to **Here in Studio**.
2. Fill in the next date, the start and end time, the room and how often it repeats.
3. Publish. The site books the room in HighLevel from now on.
4. In HighLevel, **delete the old future bookings** for that series, so the room isn't booked twice.

## How to tell which one a production uses

In the **Studio Productions** list, the status of a HighLevel-dated production starts with **HighLevel**, like "HighLevel · RSVP". Productions dated in Studio show their date or how often they repeat instead.
`,
  },
  {
    id: "soundplex-tickets",
    section: "events",
    title: "SoundPlex: tickets, who's coming, coupon codes and refunds",
    summary: "Where RSVPs and ticket buyers show up in HighLevel, what the Availability line says, and how coupon codes and refunds work.",
    keywords: ["ticket", "stripe", "refund", "who is coming", "rsvp list", "attendees", "paid", "receipt", "coupon", "promo code", "discount", "party", "group", "availability", "sold out", "spots left", "going"],
    body: `
## Who's coming

Everyone who RSVPs or buys a ticket gets a booking on that room's **RSVPs** calendar in HighLevel, at the production's time. HighLevel shows the count for each date, like 14/80, and sends the reminders. Each person's contact gets the tag rsvp- followed by the production's web address. Ticket buyers also get the tags **paid-ticket** and **ticket-** followed by the web address.

## Tickets

People pay by card on a secure Stripe page. Nobody is added to HighLevel until the payment goes through. Stripe emails them the receipt, and the money goes to the SoundPlex Stripe account.

A buyer can get up to 10 tickets in one purchase, as long as there are seats left. It's one payment and one booking under the buyer's name, marked as a party, like "Kind Kamera (party of 4)". Take the other guests' names at the door. If the same person buys again later, the seats are added to their booking. The booking's description lists each purchase with its amount.

HighLevel's own count for the date (like 14/80) counts bookings, not seats, so a party of 4 shows as 1 there. The website counts every seat: the sold-out check, the Availability line and the Productions report all use the real number.

On the website, visitors choose how many tickets they want first, then press **Buy**. The price updates as they change the number. Under the share link it says "Buying for a group? Pick how many tickets below." so a group knows one person can pay for everyone.

## What the Availability line says

On the calendar and on each production's page, an **Availability** line sits under the price. It changes with the number of people going:

- **Tickets available** (or **Spots available** for a free RSVP) while fewer than 10 people are going. No number shows yet, so a new date doesn't look empty.
- **24 going** once 10 or more people are going.
- **Only 6 spots left**, highlighted, when 10 or fewer seats are left.
- **Sold out** (or **Full** for a free RSVP) when every seat is taken. The Buy button goes away.

The number refreshes about once a minute, so a purchase or a cancellation can take a minute to show.

## "You have a ticket"

After buying, a visitor's browser shows **You have a ticket** for that date. If you cancel their booking in HighLevel, or refund them in full in Stripe, that line clears the next time they open the page, and they can buy again.

## Coupon codes

The payment page has an **Add promotion code** box. Make codes in your Stripe dashboard under **Product catalog**, then **Coupons**: create a coupon (percent or dollar amount off), then add a promotion code to it (the word people type, like MEMBER20). You can set an end date and how many times it can be used. Coupons made in HighLevel don't work here, because they don't reach Stripe. A code works on any ticket, not just one show. The buyer's booking note shows which code they used.

## Refunds

Refund in Stripe: find the payment under **Payments** and press **Refund**. The seats free up on their own. A full refund cancels the booking. A partial refund gives back seats by the ticket: refunding 2 of 4 tickets makes it a party of 2. A note is added to the buyer's contact in HighLevel either way. You don't need to touch the RSVPs calendar.

## The older productions

Productions whose Studio status starts with **HighLevel** (Kind Kamera, Gourmet Mama and the others from before) keep their dates in HighLevel. Their details, price and how people get in are still edited in Studio. To move one fully into Studio, switch **Dates are set** to **Here**, enter its date, time, room and repeat, publish, then delete its old repeating booking in HighLevel.
`,
  },
  {
    id: "soundplex-member-levels",
    section: "start",
    title: "SoundPlex: member levels and badges",
    summary: "Set up levels like Founding member and Plex Collective, set their fees, and give each member a level.",
    keywords: ["level", "levels", "badge", "founding", "collective", "referral member", "tier", "membership type", "fee", "rate", "discount", "member since", "backdate", "upgrade"],
    body: `
Each member has one membership level, like **Founding member**, **Plex Collective** or **Referral member**. The levels are ranked: a higher level gets everything the levels below it get, plus more, and its fees are the ones that apply. You set up the levels and give each member theirs. Members can't change their own.

## What members see

- A small round mark in the level's color right after the member's name, on their member card and their full profile. Everywhere else (lists, messages, Who's here), the ring around their photo takes the level's color instead.
- Tapping the mark shows the level's name and the year, like "Founding member · since 2019".
- Members never see fees, and the marks don't show on the public website.

## Set up your levels

Go to **Members**, then the **Levels** tab. It starts with Founding member, Plex Collective and Referral member.

- **Add level** creates a new one. Give it a name, a badge color and icon, and how it renews: permanent, monthly or yearly.
- Fill in its fees: the membership fee, the percent off room bookings (taken off each room's own rate), the percent off tickets, and any other notes. Leave a box empty when it doesn't apply.
- Use the arrows to put the levels in order, highest at the top. The order is the ranking.
- To change a level, open its **⋯** menu and choose **Edit**. Renaming a level updates everyone who has it.
- To remove a level, first move its members to another level. A level can't be removed while members still have it.

Fees are saved with each level for now. Charging them automatically at checkout and booking comes next.

## Give a member their level

On the **Members** tab, the **Level** column shows each member's level, the year they've had it since, and when it renews.

- **One member:** open their **⋯** menu and choose **Change level**, pick a level (or **No level**) and press **Save level**. Upgrading or downgrading is just picking another one.
- **Renewal date:** for a monthly or yearly level, set the date it renews. Leave it empty and it keeps the current date, or starts a month or a year from today.
- **Member since:** set this to backdate someone who was a member before the site. It's the date members see on the badge. It can't be in the future.
- **Several at once:** tick the members on the left, pick a level in the bar that appears, then press **Give level** or **Take it off**. Giving a level replaces the one each of them had.
- **New members:** pick their level on the **Invite member** form. Press **Send invite** and choose **Send invite email** (the site emails them) or **Create invite link** (no email: you get their link to text or send yourself, and they wait on the **Waiting to join** list until they open it). An imported list can carry a **Level** column too, like "Founding member". The level is given when the person is invited. If a row names more than one, the highest is used.
- **Finding members:** the **All levels** menu above the list shows just the members with one level, or those with **No level**.

## HighLevel

Each member's HighLevel contact gets a tag for their level, like **member-level-founding-member**, so you can build workflows on it, such as a welcome text for new Founding members. The tag changes when their level changes and comes off when you take the level away.
`,
  },
  {
    id: "soundplex-referrals",
    section: "start",
    title: "SoundPlex: member referrals and the Referrals report",
    summary: "How members send each other referrals, and what you see in Studio under Members, Referrals.",
    keywords: ["referral", "referrals", "refer", "fee", "terms", "asks", "top connectors", "pipeline", "report", "members"],
    body: `
Members can send each other business from **Referrals** in the members area. Their guide is in the members' Help center, under **Referrals** (/members/help#referrals).

## How it works for members

1. A member presses **Make a referral**, says who they're referring and what they need, and chooses the member to send it to. They see that member's referral terms first.
2. The member who receives it moves it along: **Sent, Connected, Talking**, then **Closed** or **Not a fit**. The sender is told at each step.
3. When it closes, both are reminded of the terms. The receiver can mark the fee paid, record the deal value and send a thank-you.

Members can also post **Asks** ("Looking for a videographer for a March shoot"). Others answer with a referral, or press **I can help** to message them. Asks last 30 days.

## Terms and fees

Each member can set their own terms: no fee, a flat fee, a percentage or their own words. Fees are agreed between members. SoundPlex keeps the record and sends the reminder, and never handles the money.

## What you see in Studio

**Members, Referrals** shows:

- The four headline numbers: sent, connected, closed and business counted.
- How referrals move from sent to closed, and the last six months.
- **Top connectors**, only for members who switched it on.
- **Every referral**: who referred whom, who was referred, the stage, the terms and the fee status.

A deal value shows only if the member chose to count it. Contact details for the people referred never show.

## Privacy

Among members, only the two people on a referral see it. Nothing about referrals is on the public website. Members are told that SoundPlex can see referral records in its dashboard.
`,
  },
];

for (const a of [...SOUNDPLEX].reverse()) {
  if (!HELP_ARTICLES.some((x) => x.id === a.id)) {
    const first = HELP_ARTICLES.findIndex((x) => x.section === "events");
    HELP_ARTICLES.splice(first < 0 ? HELP_ARTICLES.length : first, 0, a);
  }
}
