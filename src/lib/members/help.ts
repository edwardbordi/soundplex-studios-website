/**
 * The members' Help center (Ed, 2026-12-25: "modeled after the Studio dashboard"): sections and
 * articles, searched in the browser. Keep it in step with the members area (src/app/members) and
 * with MEMBERS_FACTS in src/app/api/ask/route.ts, which the Ask button answers from.
 * Article bodies are a small Markdown subset: ## headings, paragraphs, - and 1. lists, **bold**,
 * callouts ("> **Tip:** …", "> **Example:** …", "> **Good to know:** …") and drawn screens ("::figure id caption").
 */
import { HOURS_SUNDAY, HOURS_TEXT } from "../site-config";

export type HelpSectionId = "start" | "here" | "calendar" | "people" | "referrals" | "profile" | "trouble";
export type HelpArticle = { id: string; section: HelpSectionId; title: string; summary: string; keywords?: string[]; related?: string[]; body: string };

export const HELP_SECTIONS: { id: HelpSectionId; title: string; blurb: string }[] = [
  { id: "start", title: "Getting started", blurb: "Your account, the screens, and the app on your phone." },
  { id: "here", title: "At the Plex", blurb: "Checking in, rooms, and booking a room." },
  { id: "calendar", title: "Calendar and RSVPs", blurb: "What’s coming up, and saving your seat." },
  { id: "people", title: "Members and messages", blurb: "The directory, profiles and private messages." },
  { id: "referrals", title: "Referrals", blurb: "Sending business to members, terms, fees and asks." },
  { id: "profile", title: "Your profile and privacy", blurb: "What others see, and who can reach you." },
  { id: "trouble", title: "Signing in and help", blurb: "Passwords, and who to ask." },
];

export const HELP_ARTICLES: HelpArticle[] = [
  // ── Getting started ──
  {
    id: "welcome",
    section: "start",
    title: "Welcome to the members area",
    summary: "What each screen is for, and where to start.",
    keywords: ["start", "screens", "menu", "now", "home", "tour"],
    related: ["first-steps", "check-in", "referrals"],
    body: `
The members area is the Plex Collective’s own app. It’s where you see who’s in the building right now, what’s coming up, who else is in the Collective, and where you send each other business. Everything here is for members only. Nothing in it is shown on the public website unless you choose it, like asking to be on the Connection Wall.

::figure menu The menu down the side. On a phone it runs along the bottom.

## The screens

- **Now** is the home screen. Check in when you arrive, see who’s in each room right now, and what’s coming up today.
- **Calendar** shows everything coming up, what you’re going to, and rooms you’ve booked.
- **Members** is the directory of everyone in the Collective, searchable by what people do and what they’re looking for.
- **Rooms** shows each room, what’s on in it, and lets you check in or book it.
- **Referrals** is where you send business to other members and track what comes back.
- **Messages** holds your private conversations with other members.
- **Help** is this page. **Settings** has your profile, password, privacy and notifications.

The avatar menu at the top right has your settings, light or dark theme, back to the website, and sign out.

## A good first week

1. Finish your profile, so members know what you do and what you’re looking for.
2. Check in the next time you’re at the Plex, so people know you’re there.
3. Browse **Members** and message one person you’d like to meet.
4. Set your referral terms, even if it’s "no fee", so members know the deal.

> **Tip:** Put SoundPlex on your phone’s home screen. It then opens like an app, straight into the members area.
`,
  },
  {
    id: "first-steps",
    section: "start",
    title: "Setting up your account",
    summary: "The invite email, your password, and the welcome steps.",
    keywords: ["invite", "set up", "password", "welcome", "profile", "account"],
    related: ["profile", "privacy", "password"],
    body: `
Membership is by invitation. Once George adds you, you get an email from SoundPlex with a button to set up your account. There’s no sign-up form, so the members area only ever has real members in it.

## The steps

1. Open the invite email and press **Set up my account**.
2. Choose a password. The rules light up as you meet them.
3. A short welcome walks you through your photos, a line about you, what you offer and what you’re looking for, how members can reach you, and your privacy choices. It ends with a quick tour.

Every step can be skipped and finished later in **Settings**. Until your profile is complete, **Now** shows a **Finish your profile** card with a percentage and what’s still missing. **Not now** hides it for a week.

## Signing in after that

Go to **soundplexstudios.com/members/sign-in** and use your email and password.

> **Good to know:** The invite link works once and for a limited time. If it’s expired, ask George to send another. Nothing is lost.
`,
  },
  {
    id: "phone-app",
    section: "start",
    title: "Put SoundPlex on your phone’s home screen",
    summary: "Open the members area like an app, in one tap.",
    keywords: ["phone", "app", "install", "home screen", "iphone", "android"],
    related: ["welcome", "check-in"],
    body: `
There’s nothing to download from an app store. Your phone can save the members area to its home screen, and it then opens full screen like any other app, straight into **Now**. It’s the quickest way to check in when you walk in the door.

## iPhone

1. Open the members area in **Safari**.
2. Press the **Share** button.
3. Choose **Add to Home Screen**, then **Add**.

## Android

1. Open the members area in Chrome.
2. Press **Install** on the card at the top of the screen.

> **Tip:** Turn on notifications in **Settings**, **Notifications** on your phone too, so a new message pops up with a chime.
`,
  },
  // ── At the Plex ──
  {
    id: "check-in",
    section: "here",
    title: "Checking in and out",
    summary: "Let members know you’re here, or on your way.",
    keywords: ["check in", "check out", "on my way", "here", "room", "who's here"],
    related: ["book-room", "privacy", "phone-app"],
    body: `
Checking in tells other members you’re at the Plex and which room you’re in. It’s how people find each other in the building: someone sees you’re in the SoundLounge and comes to say hello.

::figure checkin The Check in button at the top of every screen.

## How to check in

1. Press **Check in** at the top of any screen.
2. Pick the room you’re in, or choose that you’re **on your way**.
3. When you leave, press **Check out** in the top bar.

A check-in ends by itself after 4 hours, and "on my way" after 1 hour, so you’re never shown as here when you’ve gone home.

## Who sees it

**Now** shows who’s in each room, live. If you’ve chosen to stay hidden in **Settings**, **Privacy**, you still count in the room’s number but your name and photo don’t show.

> **Example:** You check in to the WoodRoom at 7 PM. Members opening **Now** see your photo under WoodRoom. At 11 PM your check-in ends by itself.

> **Good to know:** Using a room isn’t reserving it. If the room you’re checked into is booked now or later today, you’ll see a heads-up. To have a room to yourself, book it.
`,
  },
  {
    id: "book-room",
    section: "here",
    title: "Booking a room",
    summary: "How to book, the house rules, and changing a booking.",
    keywords: ["book", "booking", "room", "reserve", "rules", "invoice", "cancel", "hours"],
    related: ["check-in", "calendar"],
    body: `
Members can book the WoodRoom, Studio A and the SoundLounge for their own sessions, shoots, meetings and recordings, at the member rate.

## How to book

1. Open **Rooms** and press **Book** on the room you want. You can also press the gold **Ask** button and say "book the SoundLounge Thursday at 6".
2. Choose a day and a start time. Only open times are offered, so you can’t double book.
3. Confirm. George sends the invoice at the member rate.

Your booking then shows under **Calendar**, **My bookings**.

## House rules

- Two hours minimum. You can add extra hours.
- Cleanup is included.
- Food or drink adds a $50 cleaning fee.

## Members’ hours

${HOURS_TEXT}. ${HOURS_SUNDAY}

## Changing or cancelling

Text George. He’ll move or cancel it for you.

> **Example:** You book Studio A on Saturday from 2 PM to 4 PM for a podcast. It shows in **My bookings**, and George sends the invoice. On the day, check in to Studio A when you arrive.
`,
  },
  // ── Calendar ──
  {
    id: "calendar",
    section: "calendar",
    title: "The calendar",
    summary: "Everything coming up, with filters.",
    keywords: ["calendar", "events", "filter", "going", "my bookings", "gatherings", "productions"],
    related: ["rsvp", "book-room"],
    body: `
**Calendar** is everything happening at the Plex: public productions, members-only gatherings like networking nights and workshops, and your own room bookings.

## Finding what you want

- Filter by **type** (for example, workshops or screenings), by **room**, and by **when**.
- **Going** shows only what you’ve said you’re going to.
- **My bookings** shows only rooms you’ve booked.

A production that uses two rooms shows once, not twice.

> **Tip:** Members-only gatherings are only shown here, not on the public website. Check the calendar each week so you don’t miss them.
`,
  },
  {
    id: "rsvp",
    section: "calendar",
    title: "RSVPs",
    summary: "Save your seat, or cancel.",
    keywords: ["rsvp", "going", "seat", "cancel"],
    related: ["calendar", "check-in"],
    body: `
An RSVP saves your seat and lets George know how many people to expect.

## How it works

1. Press **I’m going** on anything that takes RSVPs, on **Now** or **Calendar**.
2. It’s added to **Going**. It’s one seat per member.
3. Changed your mind? Press it again to cancel, so the seat goes to someone else.

When you check in during the event, you’re marked as there.

> **Good to know:** Some public productions sell tickets on the website instead. Those show a ticket button rather than I’m going.
`,
  },
  // ── People ──
  {
    id: "directory",
    section: "people",
    title: "The member directory",
    summary: "Find members by what they do, offer or need.",
    keywords: ["members", "directory", "search", "profile", "services", "find"],
    related: ["messages", "referrals", "profile"],
    body: `
**Members** is the Collective, all in one place. It’s built for finding the right person: a photographer for your next shoot, someone who’s done the thing you’re about to do, or a member who needs exactly what you offer.

## Searching

Search by name, what people do, their business, their services, what they offer, or what they’re looking for. Filter by **Services** to narrow it down. Switch between cards and a list.

> **Example:** Type "video" to see every member who films, edits or offers video in their services.

## A member’s profile

Each card has message, call, email and website buttons, as the member allows. **View full profile** opens their page, with:

- A longer about them and a featured piece of work
- What they offer and what they’re looking for
- Their open asks, under **Looking for right now**
- Their referral terms, and a button to send them a referral

## Membership badges

The small mark after a member's name on their card and profile shows their membership level, like Founding member or Plex Collective. Tap it to see the level's name. Elsewhere in the app, the color of the ring around a member's photo shows their level too. George sets each member's level, so you can't change your own.
`,
  },
  {
    id: "messages",
    section: "people",
    title: "Messages",
    summary: "Private conversations with other members.",
    keywords: ["message", "chat", "block", "like", "love", "reaction"],
    related: ["directory", "privacy"],
    body: `
Messages are private, between two members, and only in the app. They’re never sent by text or email, so your phone number stays yours unless you choose to share it.

## Messaging someone

1. Open a member’s card or profile and press the message button.
2. Write your message and send it. New messages show live, without refreshing.

## Reactions

Like or love a message instead of replying. Hover over it on a computer, or tap it on a phone, then pick one. Tap your reaction again to take it off.

## If you need to

Block someone from the conversation and they can’t message you again. Choose who can message you at all in **Settings**, **Privacy**: everyone, only people you allow, or no one.

> **Tip:** Turn on a pop-up and a chime for new messages in **Settings**, **Notifications**.
`,
  },
  // ── Referrals ──
  {
    id: "referrals",
    section: "referrals",
    title: "How referrals work",
    summary: "Send business to members and see what happens next.",
    keywords: ["referral", "refer", "send", "pipeline", "stage", "closed"],
    related: ["referral-terms", "asks", "referral-privacy"],
    body: `
Referrals are how members send each other business. When you know someone who needs what another member does, you send that member a referral. You then see every step until it closes, so you always know what came of it.

## The three steps

1. **Send a referral.** Press **Make a referral**. Say who you’re referring, how to reach them, and what they need. Then choose the member to send it to. You’ll see that member’s referral terms before you send it.
2. **They move it along.** The member who receives it sets the **Stage**: Sent, Connected, Talking, then Closed or Not a fit. You get an update at every step.
3. **When it closes,** you’re both reminded of the terms. The member who received it can mark the fee paid, record what the deal was worth, and send you a thank-you.

::figure stages The stage, changed from the dropdown on each referral.

> **Example:** Maria knows a bakery that needs a new website. She sends Ed a referral: "Bloom Bakery, needs a new website, call Sam on 555-0123." Ed reaches out and sets the stage to Connected. Maria gets an update. A week later Ed marks it Closed, and they’re both reminded of Ed’s $500 referral fee.

## Two kinds

- **Sending a client** is for a person or business who needs what another member does. Tick the box to confirm they asked you to connect them, or said it’s fine to pass on their details.
- **You two should meet** is an introduction, when two people should know each other.

## Finding your referrals

Everything you receive is under **Received**, and everything you send is under **Sent**. Use **List** or **Pipeline** to switch views.

::figure pipeline The Pipeline view. A gold dot means a card needs you.

In the pipeline, drag a card to another column to move it. Click any card to open it in full.

> **Tip:** **Overview** tells you what needs you at a glance: referrals waiting for you to reach out, and fees to mark paid.
`,
  },
  {
    id: "referral-terms",
    section: "referrals",
    title: "Referral terms and fees",
    summary: "Set your own terms. Fees are agreed between members.",
    keywords: ["terms", "fee", "flat", "percentage", "paid", "money"],
    related: ["referrals", "referral-privacy"],
    body: `
Your referral terms tell members what you offer in return for business they send you. Setting them up front means nobody has to have an awkward conversation later. Everyone knows the deal before they send anything.

## Your options

In **Referrals**, **Settings**:

- **No fee**: referrals are goodwill.
- **Flat fee**: the same amount for every referral that closes, for example $500.
- **Percentage**: a share of the job, for example 10%.
- **Own words**: anything else, for example "a free session for every referral that books".

You can add a note to any of them, like "paid within 30 days of the job starting".

::figure terms What members see when they choose you.

## Where members see your terms

- On your member profile, under the **Send a referral** button.
- In the referral form, the moment they choose you.
- On every referral, saved as they were when it was sent. If you change your terms later, referrals already in progress keep the old ones.

## When a referral closes

You’re both reminded of the terms. The member who received it presses **Mark fee paid** once they’ve paid, and the member who sent it is told.

> **Good to know:** Fees are agreed between members. SoundPlex keeps the record and sends the reminder, and never handles the money.
`,
  },
  {
    id: "asks",
    section: "referrals",
    title: "Asks",
    summary: "Ask the Collective for someone you’re looking for.",
    keywords: ["ask", "asks", "looking for", "board", "help"],
    related: ["referrals", "directory"],
    body: `
An ask is the other side of a referral. Instead of waiting for someone to think of you, you tell the Collective who you’re looking for, and members who know someone send them your way.

::figure ask An ask on the board, with the two ways to answer.

## Posting an ask

1. Open **Referrals**, **Asks**.
2. Write who you’re looking for, in one line, and press **Post**.

> **Example:** "Looking for a videographer for a short promo shoot in January." Or "Looking for local business owners who need a new website. My referral fee is $500 when it closes."

## Answering an ask

- **Refer someone** opens the referral form, already answering that ask.
- **I can help** opens a message to the person who asked, when you’re the right person yourself.

## How long asks last

Your open asks show on the board and on your profile, with how many referrals each has had. Each stays up for 30 days, then closes by itself. Use the menu on your ask to edit it, or choose **Close ask** when you’ve found someone or no longer need it. It moves to your past asks, and **Ask again** puts it back up.

> **Tip:** Be specific. "A videographer for a 2-minute promo in January" gets more answers than "a videographer".
`,
  },
  {
    id: "referral-privacy",
    section: "referrals",
    title: "Referral privacy and your choices",
    summary: "Who sees what, and how to take part.",
    keywords: ["privacy", "private", "value", "top connectors", "off"],
    related: ["referral-terms", "privacy"],
    body: `
Referrals involve business details and sometimes other people’s contact information, so they’re private by design. You choose how much you take part, and how much you share.

## How you take part

- **Give and receive**: send referrals and get them.
- **Receive only**: members can send to you.
- **Give only**: you send to others.
- **Off**: no one can send you one. Your history stays.

## Deal values

When a referral closes, the member who received it can record what it was worth. They choose who sees it:

- **Just me**
- **Me and the member who sent it**
- **Count in totals**: also counted in the Collective’s anonymous totals, with no names

## Top connectors

A members-only list of who sends the most referrals that close. You’re only on it if you turn it on.

## Who sees a referral

- Among members, only the two of you on it.
- Details about the person you refer are seen only by the two of you.
- Nothing about referrals is ever on the public website.
- SoundPlex can see referral records in its admin dashboard: who referred whom, the stage and the terms. A value shows there only if you chose to count it, and contact details for the person referred are never shown.
`,
  },
  // ── Profile ──
  {
    id: "profile",
    section: "profile",
    title: "Your profile",
    summary: "What other members see about you.",
    keywords: ["profile", "photo", "portrait", "about", "services", "website"],
    related: ["great-profile", "privacy", "directory"],
    body: `
Your profile is how members find you and decide to reach out. A complete one, with a photo, what you offer and what you’re looking for, gets far more messages and referrals than an empty one.

## What you can add

In **Settings**, **Profile**:

- A profile photo, and a tall portrait for the public Connection Wall
- Your name, what you do, and your business
- A line about you
- What you offer other members, and what you’re looking for
- Services you offer, which members can filter by
- A longer about you, and one featured piece of work for your profile page
- Your website, socials, and how members can reach you

A live preview shows your card as you edit, so you see exactly what members will see.

> **Example:** "What I offer: websites for local businesses, from first idea to launch. What I’m looking for: introductions to business owners planning a new site this year."

For tips and examples, see **How to make a great profile**.
`,
  },
  {
    id: "great-profile",
    section: "profile",
    title: "How to make a great profile",
    summary: "Simple tips that get you found, messaged and referred.",
    keywords: ["profile", "tips", "best practices", "photo", "offers", "looking for", "services", "what you do", "great profile", "examples"],
    related: ["profile", "directory", "referrals"],
    body: `
Your card in **Members** is the first thing other members see about you. A clear, complete card gets you more messages and more referrals. It takes about ten minutes. Open **Settings**, then **Profile**, and keep an eye on the live preview of your card as you go.

## 1. Add a real photo

Cards with a face get far more attention than cards with a letter. Use a clear, friendly photo of you, from the shoulders up, in good light. A phone photo is fine. Skip logos and group shots: members want to know who they're meeting at the Plex.

## 2. Keep "What you do" short

This is your title, not a sentence. Two to five words works best.

- **Good:** "Wedding photographer", "Podcast producer", "Insurance agent"
- **Too long:** "I help small businesses with marketing, branding, social media and events"

Put your company in the **Business** box, and save the longer story for **About you**.

## 3. Say what you offer, in one or two sentences

Tell members what you can do for them, and be specific. The card shows only the first few lines, so put the most useful part first.

- **Good:** "Headshots and brand photos for small businesses, done in an hour at the Plex."
- **Too vague:** "Helping people grow."

If you have a members-only deal, say so here. It's one of the most read lines on your card.

## 4. Say exactly what you're looking for

This is how other members send you business. Name the person or the thing you want, so members can picture someone they know.

- **Good:** "Introductions to restaurant owners opening a second location this year."
- **Too vague:** "New clients."

## 5. Pick a few clear services

Services are the small tags on your card, and members filter by them. Add three to six, each one a single service in a few words, with each word capitalized. Leave off dashes, symbols and long phrases.

- **Good:** "Video Editing", "Headshots", "Drone Footage"
- **Good:** "Bookkeeping", "Payroll", "Tax Prep"
- **Good:** "Life Coaching", "Public Speaking", "Drum Lessons"
- **Too many in one:** "Photo / Video / Editing / Drone"
- **Too long:** "Full service bookkeeping and payroll for growing small businesses"

## 6. Tell your story on your profile page

**About you** and your **featured work** show on your full profile page, which members open when they want to know more. This is the place for the longer version. Three short paragraphs is plenty:

1. **Who you help and how.** The kind of people or businesses you work with, and what you do for them.
2. **How you got here.** How you got started, or why you love this work. One or two sentences make you memorable.
3. **What working with you looks like.** How a project usually goes, and a result you're proud of.

Write it the way you'd introduce yourself at a Plex event: friendly and in your own words. Short paragraphs are easier to read than one long block.

- **Good:** "I help local restaurants and shops get great photos for their menus, websites and social media. I started shooting food for my family's bakery ten years ago and never stopped. Most shoots take one afternoon, and you get edited photos within a week. Last spring, a cafe in Collingswood doubled its online orders after we refreshed its menu photos."
- **Too vague:** "Passionate creative with years of experience. Contact me for more info."
- **Too long:** One big paragraph listing every job you've had since school. Members skim, so pick the parts that matter to them.

For **featured work**, paste a link to the one piece that best shows what you do. A YouTube or Vimeo video, or a SoundCloud or Spotify track, plays right on your profile page. Any other link, like a portfolio page or a project, shows as a preview card with the page's own picture and title, or as a plain link if the page has no share picture.

- **Good:** A two-minute highlight reel on YouTube.
- **Good:** Your latest single on Spotify or SoundCloud.
- **Good:** A portfolio page that shows your best work.
- **Too vague:** Your home page, when it doesn't show any work.

## 7. Make it easy to reach you

Add the ways you're happy to be contacted: messages, phone, email and your website. Add the social accounts you actually use. Members can only reach you the ways you turn on.

## 8. Keep it plain

Type normal text. Your card shows exactly what you type, so stars around a word for bold, or hashtags and other symbols, show up on your card as stars and symbols. Use capital letters for names and normal punctuation, and read your card in the preview once before you save.

- **Good:** "Wedding photographer" at "Maple Lane Studio"
- **Good:** "Headshots and brand photos for small businesses. Members get 20% off."
- **Too fancy:** "*Photographer* | #weddings #headshots #NJ"
- **Too loud:** "BEST PHOTOGRAPHER IN SOUTH JERSEY!!!"
- **Too casual:** "wedding pics, headshots, whatever u need"

## Quick checklist

- [x] A clear photo of you
- [x] A short title in "What you do"
- [x] Your business name
- [x] One or two sentences on what you offer
- [x] A specific "Looking for"
- [x] Three to six services
- [x] Your story and one featured piece of work
- [x] The ways members can reach you

> **Example of a strong card:** Photo of you smiling. "Brand photographer" at "Maple Lane Studio". **Offers:** "Headshots and brand photos for small businesses, done in an hour at the Plex. Members get 20% off." **Looking for:** "Introductions to business owners refreshing their website or launching a product."

Update your profile any time your work changes. A fresh card tells members you're active and open to new connections.
`,
  },
  {
    id: "privacy",
    section: "profile",
    title: "Privacy and the Connection Wall",
    summary: "Who sees you, who can message you, and the public wall.",
    keywords: ["privacy", "hidden", "wall", "connection wall", "message", "block"],
    related: ["profile", "messages", "check-in"],
    body: `
You decide how visible you are, inside the members area and on the public website.

## In Settings, Privacy

- **Show me to other members when I check in.** Turn it off to stay hidden. You still count in the room’s number.
- **The public Connection Wall.** Ask to be on the wall on the SoundPlex website. George approves it first, and it only ever shows your portrait, name and what you do, never your contact details.
- **Who can message you:** everyone, only people you allow, or no one, with your allowed and blocked lists.

## Notifications

In **Settings**, **Notifications**, turn on a pop-up and a chime for new messages. It’s saved per device, so you can have it on your phone and off on your laptop.
`,
  },
  // ── Trouble ──
  {
    id: "password",
    section: "trouble",
    title: "Forgot your password",
    summary: "Reset it yourself, or ask George.",
    keywords: ["password", "forgot", "reset", "sign in", "locked"],
    related: ["get-help", "first-steps"],
    body: `
1. On the sign-in page, press **Forgot your password?**
2. Enter your email. You’ll get an email with a link.
3. Open it and choose a new password.

George can also send you a reset link. To change your password while you’re signed in, go to **Settings**, **Password**.

> **Good to know:** If the email doesn’t arrive in a few minutes, check your spam or junk folder.
`,
  },
  {
    id: "get-help",
    section: "trouble",
    title: "Getting more help",
    summary: "The Ask button, and George.",
    keywords: ["help", "ask", "contact", "george", "question"],
    related: ["welcome", "book-room"],
    body: `
## The Ask button

Press the gold **Ask** button at the bottom right of any screen. It knows the members area, can answer questions about it, and can book a room for you.

> **Example:** "How do I set my referral fee?" or "Is the SoundLounge free Friday night?"

## George

For anything else, call or text George at (609) 697-2077.
`,
  },
];

const strip = (md: string) => md.replace(/^::figure.*$/gm, "").replace(/[*#>`_|-]/g, " ").replace(/\s+/g, " ").trim();

export function searchHelp(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  const hits: { article: HelpArticle; score: number; snippet: string }[] = [];
  for (const a of HELP_ARTICLES) {
    const title = a.title.toLowerCase();
    const summary = a.summary.toLowerCase();
    const keys = (a.keywords ?? []).join(" ").toLowerCase();
    const plain = strip(a.body);
    const body = plain.toLowerCase();
    let score = 0;
    let ok = true;
    for (const w of words) {
      const t = title.includes(w), s = summary.includes(w), k = keys.includes(w), b = body.includes(w);
      if (!t && !s && !k && !b) {
        ok = false;
        break;
      }
      score += (t ? 10 : 0) + (s ? 5 : 0) + (k ? 5 : 0) + (b ? 1 : 0);
    }
    if (!ok) continue;
    const at = body.indexOf(words[0]);
    hits.push({ article: a, score, snippet: at < 0 ? a.summary : `${at > 40 ? "…" : ""}${plain.slice(Math.max(0, at - 40), at + 120).trim()}…` });
  }
  return hits.sort((x, y) => y.score - x.score);
}
