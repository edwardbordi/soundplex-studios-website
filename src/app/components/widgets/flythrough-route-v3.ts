/**
 * V3 = THE WORKING COPY of flythrough-route-v2.ts for home version C (the home page, /), 2026-10-29.
 * Change this one; flythrough-route-v2.ts is the untouched original.
 *
 * Hero v2 — "The room fills." See design-process/flythrough/HERO-V2.md.
 *
 * One room. The camera walks in (two existing legs), settles on the Wood Room wide, and
 * then — from that exact frame — the room fills, peaks and thins out, with George's three
 * phrases landing on the way. It's the homepage hero AND the live demo for Ed's talk:
 * he scrolls it on a phone, in this building, while he speaks (THE-DOOR-script.md).
 *
 * Leg 02 is re-rendered from a cleaned foyer photo (leg02-v2); leg 03 is the v1 render. `state-A.jpg` IS leg 03's last frame
 * (frames/leg03-final_last.png), so the film hands off to the first still with no cut.
 * B/C/D are independent Nano Banana Pro edits of that frame with people added — nobody
 * carries over between states on purpose: a frozen figure with a crowd appearing around
 * him looked fake; a montage of moments doesn't.
 *
 * Copy: George's "Leave with something started" as the D title; Ed's own lines everywhere
 * else. Every scene carries eyebrow + title + body.
 *
 * `dissolve` / `drift` / `focal` are the three per-section options added to the vendored
 * engine for this hero (opt-in; v1 doesn't use them). `focal` is where the people are, so
 * a phone's center crop lands on them — values from design-process/flythrough/hero-v2-phone-crops.jpg.
 */

import type { RouteLeg } from "./flythrough-route";

export type RouteState = Omit<RouteLeg, "clip"> & {
  clip?: string;
  clipMobile?: string;
  stillMobile?: string;
  dissolve?: number;
  drift?: number;
  focal?: number;
};

// The home page's two legs, re-encoded for the web on 2026-11-19 (Ed: "it needs to be fast"):
// the originals are 9 and 11 MB and the film can't move until a clip has fully downloaded.
// `web` is 1080p at about a third of the size; `m` is 720p for phones. The originals in vid/
// are untouched (the /rooms film and the v1/v2 routes still use them).
const webVid = (n: string) => `/flythrough/vid/web/leg${n}.mp4`;
const mVid = (n: string) => `/flythrough/vid/m/leg${n}.mp4`;
// WebP copies of the three stills the home page plays (2026-11-19): about half the bytes.
const posW = (n: string) => `/flythrough/poster/${n}.webp`;
const stateW = (k: string) => `/flythrough/states/state-${k}.webp`;
// And 720p copies for phones (2026-11-19), the same size as the phone clips: the first one is
// the page's largest paint, and at 52 KB (from 113) it arrives much sooner on a slow connection.
const posM = (n: string) => `/flythrough/poster/${n}-m.webp`;
const stateM = (k: string) => `/flythrough/states/state-${k}-m.webp`;
const state = (k: string) => `/flythrough/states/state-${k}.jpg`;

/** Slow push on every still — nothing is ever static, nothing visibly zooms. */
const DRIFT = 0.03;
/** Fraction of each state's band spent dissolving in from the one before. */
const DISSOLVE = 0.6;

// Every scene the film has. Version C plays only the first three (ROUTE_V2 below);
// the music night (not ready) still draws on all six.
const ALL_SCENES: RouteState[] = [
  // The door. Ed: "So — this is George's door." Then it opens. The copy is the talk's
  // (THE-DOOR-script.md): every line is a thing the visitor wants while they're here.
  // The WHAT lives in the first eyebrow + title ("third place"); the HOW in the last body.
  {
    id: "foyer",
    label: "The door",
    // leg02-v2: re-rendered from edits/foyer-v2.jpg (the cleaned, warmed foyer — sign and
    // conduit gone, light leaking round the doors) via START_OVERRIDE in chain.sh. v1's
    // leg02 is untouched. Leg 03 still lines up: both versions end on waypoint 04.
    still: posW("02-v2"),
    stillMobile: posM("02-v2"),
    clip: webVid("02-v2"),
    clipMobile: mVid("02-v2"),
    scroll: 1.2,
    // Frame 1 is built only from George's own words on soundplexstudios.com/membership
    // (Aug 2026): "Not just a creative venue. Not just a networking group… a true third
    // place… connection, conversations, collaboration, opportunity… momentum." He never
    // says "community" — neither do we. Founders and business professionals first.
    // "Perform" \u2192 "Produce" (George, 2026-11-23, zoning: no live performance on the site).
    eyebrow: "Create. Connect. Produce. \u00b7 Pennsauken, NJ",
    // George, 2026-11-01: his headline and the first sentence of his paragraph (same as the
    // version A hero). The full paragraph ran to six lines over the film (Ed: "no more than 3").
    title: "Find your people. *Put your story in motion.*",
    body: "SoundPlex is a creative third place for artists, entrepreneurs, and big thinkers ready to connect, collaborate, and get seen.",
    // No buttons here in v3 (Ed, 2026-10-29): the "I'm here to" chips above the title do
    // that job, and "Join the Collective" was showing twice.
  },
  // Walk in past the walls and settle on the wide. Its last frame is state A.
  {
    id: "walk-in",
    label: "The walk in",
    still: posW("03"),
    stillMobile: posM("03"),
    clip: webVid("03"),
    clipMobile: mVid("03"),
    scroll: 1.4,
    eyebrow: "The walk in",
    title: "You\u2019ll feel it *before you\u2019ve said a word.*",
    body: "Musicians, business owners, artists and creators, all under one roof. You\u2019ll know you\u2019re in the right place.",
  },
  {
    id: "early",
    label: "Ideas",
    still: stateW("A"),
    stillMobile: stateM("A"),
    scroll: 1.2,
    // No dissolve and no focal here: same pixels as the end of leg 03, and the same
    // object-position as the video, so the film → still hand-off is invisible.
    drift: DRIFT,
    eyebrow: "Ideas",
    title: "This is where *ideas are born.*",
    // v3 ends here, on the empty room: the line speaks to what's on screen, the walls and
    // their art (which has hotspots), not to people who aren't in this frame (Ed, 2026-10-29).
    body: "A song, a business, a podcast, a show. Ideas start here, and the people in this room help them grow.",
  },
  {
    id: "someone",
    label: "Someone worth meeting",
    // B-4: the middle man re-done, TV and cables off the floor (blazer over a tee, lit by the room) — the first B's
    // was the one AI-looking figure in the film. New filename so no cache holds the old.
    still: state("B-4"),
    scroll: 1.7,
    dissolve: DISSOLVE,
    drift: DRIFT,
    focal: 0.55,
    eyebrow: "Someone worth meeting",
    title: "The right person, *twenty feet away.*",
    body: "Founders, producers, people who\u2019ve done the thing you\u2019re about to. Say hello.",
  },
  {
    id: "full",
    label: "Full house",
    // C-2: cable off the rug (edit of C; the TV was already behind the foreground).
    still: state("C-2"),
    scroll: 1.9,
    dissolve: DISSOLVE,
    drift: DRIFT,
    focal: 0.55,
    eyebrow: "Full house",
    title: "Nobody\u2019s checking *the time.*",
    body: "Twenty conversations going at once, and every one worth joining.",
  },
  {
    id: "stayed",
    label: "The ones who stayed",
    // D-2: TV and cables removed. A full re-render, tone-matched in LAB to the original D
    // so the dissolve from C holds its grade.
    still: state("D-2"),
    // Long enough that the page below doesn't cover the CTA early — the
    // `.sw-mount + .sw-after` gap fix takes 1vh off the tail.
    scroll: 2.4,
    // Shorter dissolve than the others: the band is long and the copy comes up over its
    // first 40%, so the picture has to have resolved by then — not still fading in.
    dissolve: 0.28,
    drift: DRIFT,
    focal: 0.55,
    eyebrow: "The Plex Collective",
    title: "And you leave with *something started.*",
    // No price here (Ed): the body is the push into the button. "Complimentary tour" is
    // the site's own offer (soundplexstudios.com/membership).
    body: "The tour is on us. Come see who you\u2019ll meet.",
    cta: {
      primary: { label: "Book a tour", href: "/start?path=collective&from=hero" },
      secondary: { label: "Join the Collective", href: "/membership" },
    },
  },
];

/**
 * Version C ends on Ideas (Ed, 2026-10-29): the door → the walk in → "This is where ideas are
 * born." The room-filling scenes (someone, full, stayed) stay in ALL_SCENES, just not played;
 * to bring them back, change the slice to `ALL_SCENES` again. Ideas gets the old last scene's
 * longer scroll so the page below doesn't cover it early (the `.sw-after` pull-up takes 1vh).
 */
// drift 0 on Ideas: the still holds perfectly still, so the art hotspots stay on the paintings.
export const ROUTE_V2: RouteState[] = [...ALL_SCENES.slice(0, 2), { ...ALL_SCENES[2], scroll: 2.4, drift: 0 }];

/**
 * /home-a (Ed, 2026-12-25): the home page's three scenes, then it ends on the full room instead of
 * the empty one, closing on the same promise the door opens with. The home page (/) is untouched.
 */
const FULL = ALL_SCENES.find((x) => x.id === "full")!;
const STAYED = ALL_SCENES.find((x) => x.id === "stayed")!;
// The empty scenes talk about the place and the ideas; the people arrive with the full room
// (Ed, 2026-12-25). Copy here is /home-a's only; the home page keeps its own lines.
export const ROUTE_END_FULL: RouteState[] = [
  ALL_SCENES[0],
  { ...ALL_SCENES[1], body: "Recording studios, a stage, a lounge and art on every wall, all under one historic roof in Pennsauken." },
  { ...ALL_SCENES[2], drift: 0, body: "A song, a business, a podcast, a show. Every one of them starts as an idea, in a room like this." },
  {
    ...FULL,
    // The last scene: long enough that the page below doesn't cover the buttons early, and a
    // shorter dissolve so the room has filled before the copy comes up.
    scroll: 2.6,
    dissolve: 0.35,
    eyebrow: "The Plex Collective",
    title: "Your people are *already here.*",
    body: "Musicians, business owners, artists and creators. The tour is on us, so come see who you\u2019ll meet.",
    cta: STAYED.cta,
  },
];

/**
 * The nights. Each is a full route (same door and walk in, its own B/C/D states and copy).
 * A night is only offered in the chooser once `ready` — nothing is promised that isn't built.
 *
 * Switching is a plain link (`/?night=music`): the engine registers window listeners
 * with no teardown, so a fresh page is the honest way to mount a different route.
 */
export type Night = {
  id: string;
  label: string;
  route: RouteState[];
  ready: boolean;
};

const mstate = (k: string) => `/flythrough/states/music-${k}.jpg`;

/** Live Music — same door, same walk in, a band on the stage. States pending. */
const ROUTE_MUSIC: RouteState[] = [
  ALL_SCENES[0],
  ALL_SCENES[1],
  { ...ALL_SCENES[2] },
  {
    ...ALL_SCENES[3],
    still: mstate("B"),
    eyebrow: "Soundcheck",
    title: "The band\u2019s *setting up.*",
    body: "Get here early. The first few people in the room are the ones you\u2019ll end up talking to.",
  },
  {
    ...ALL_SCENES[4],
    still: mstate("C"),
    eyebrow: "Showtime",
    title: "Four feet from *the stage.*",
    body: "No barrier, no balcony, no bad seat. The band can see you too.",
  },
  {
    ...ALL_SCENES[5],
    still: mstate("D"),
    eyebrow: "After the set",
    title: "Stay for *the part after.*",
    body: "The band packs down, the room thins out, and the conversations start. This is the bit you came for.",
  },
];

// `ready` flips once the night's states are in public/flythrough/states/. (A letterboard
// over the door was tried and dropped — the chooser already says "tonight", and the
// photograph is better with nothing hung on it.)
export const NIGHTS: Night[] = [
  { id: "workshop", label: "Business workshop", route: ROUTE_V2, ready: true },
  // Labels only (George, 2026-11-23, zoning: no live music, weddings, comedy or dinners).
  { id: "music", label: "A music video", route: ROUTE_MUSIC, ready: false },
  { id: "wedding", label: "A photo shoot", route: ROUTE_V2, ready: false },
  { id: "comedy", label: "A livestream", route: ROUTE_V2, ready: false },
  { id: "podcast", label: "A podcast recording", route: ROUTE_V2, ready: false },
  { id: "screening", label: "A screening", route: ROUTE_V2, ready: false },
  { id: "launch", label: "A product launch", route: ROUTE_V2, ready: false },
  { id: "dinner", label: "Creative networking", route: ROUTE_V2, ready: false },
];

/** The last chip, always live: the night nobody listed. Goes to the contact page. */
export const OTHER_NIGHT = { label: "Other", href: "/start?path=room&from=chooser" };

export function nightById(id?: string | null): Night {
  return NIGHTS.find((n) => n.id === id && n.ready) ?? NIGHTS[0];
}

