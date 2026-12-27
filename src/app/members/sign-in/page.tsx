import Image from "next/image";
import Link from "next/link";
import Nav from "../../components/Nav";
import Footer from "../../components/Footer";
import SignInForm from "./SignInForm";
import { buildPageMetadata } from "../../../lib/seo";
import { SITE_NAME } from "../../../lib/site-config";
import { membersAdmin, membersAdminConfigured } from "../../../lib/members/server";

export const metadata = buildPageMetadata({
  title: `Member sign-in — ${SITE_NAME}`,
  description: "Sign in to the Plex Collective members’ side of SoundPlex Studios.",
  path: "/members/sign-in",
  focusKeyword: "soundplex member sign in",
  noindex: true,
});

/**
 * /members/sign-in?next=/somewhere (Ed, 2026-10-28). Left: the welcome, who's in, and what's
 * inside. Right: the sign-in card floating on the Wood Room, its edges fading into the black.
 * "In the building now" is the real count of members checked in right now (Ed, 2026-12-25: it was
 * sample faces). A number only: this page is public, and members agreed to be seen by members,
 * not by visitors, so no names or photos. Hidden when no one is in.
 */
async function hereNow(): Promise<number> {
  if (!membersAdminConfigured()) return 0;
  try {
    const { data } = await membersAdmin().from("check_ins").select("member_id, members!inner(status)").eq("kind", "here").eq("members.status", "active").gt("expires_at", new Date().toISOString());
    return new Set(((data ?? []) as { member_id: string }[]).map((r) => r.member_id)).size;
  } catch {
    return 0;
  }
}

const INSIDE: { title: string; note: string; d: string }[] = [
  { title: "Who’s here now", note: "See who’s in which room before you head over.", d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" },
  { title: "Members-only nights", note: "RSVP in one tap, and see who else is going.", d: "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4" },
  // Was "20% off every ticket", the demo's sample discount; real productions have one price (2026-12-25).
  { title: "Rooms at the member rate", note: "Book a room for your own sessions, right from the members area.", d: "M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M14 12h.01" },
];

export default async function MemberSignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const here = await hereNow();
  // Only ever send people back to a page on this site.
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/members";
  const bookTour = (
    <p className="text-[14px] text-white/50">
      Not a member yet? Membership starts with a tour.{" "}
      <Link href="/start?path=collective&from=member-sign-in" className="text-[#d4a030] hover:text-[#e2b34e]">
        Book one
      </Link>
    </p>
  );
  return (
    <>
      <Nav />
      <main id="main" className="flex-1">
        <section className="py-[clamp(28px,5vw,64px)]">
          {/* items-start + the left column's lg:pt-12 (= the lounge's py-12): the eyebrow lines up with the card's top edge. */}
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-8 px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-14">
            <div className="lg:pt-12">
              <p className="page-head__eyebrow">The Plex Collective</p>
              <h1 className="page-head__title">
                Members, <em>welcome back.</em>
              </h1>
              <p className="page-head__lede !mt-3">Your rooms, your people, your nights.</p>

              <ul className="mt-3 space-y-4 border-t border-white/[0.08] pt-4 max-lg:hidden">
                {INSIDE.map((x) => (
                  <li key={x.title} className="flex gap-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] rounded-bl-none border border-[#d4a030]/30 text-[#d4a030]">
                      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d={x.d} />
                      </svg>
                    </span>
                    <span>
                      <span className="block text-[15px] text-white">{x.title}</span>
                      <span className="mt-0.5 block text-[14px] text-white/50">{x.note}</span>
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-6 max-lg:hidden">{bookTour}</div>
            </div>

            {/* The lounge: the Wood Room, warm and visible, fading into the page on every side. */}
            <div className="relative flex min-h-[600px] flex-col items-center justify-center px-4 py-12 max-sm:-mx-6 max-sm:min-h-[560px]">
              <div className="absolute inset-0 [mask-image:radial-gradient(ellipse_65%_60%_at_50%_50%,#000_25%,transparent_100%)]" aria-hidden="true">
                <Image src="/rooms/wood-room-3.webp" alt="" fill priority sizes="(min-width: 1024px) 640px, 100vw" className="object-cover opacity-60" />
                <div className="absolute inset-0 bg-[#050505]/45" />
              </div>
              <div className="relative w-full max-w-[24rem] rounded-[8px] rounded-bl-none border border-[#d4a030]/35 bg-[#0a0a0a]/[0.9] p-7 shadow-[0_30px_80px_rgba(0,0,0,0.65)] backdrop-blur-md sm:p-8">
                <p className="font-[family-name:var(--font-poppins)] text-[24px] font-medium leading-none text-white">
                  Sign <em className="font-[family-name:var(--font-lora)] font-normal text-[#e2b34e]">in.</em>
                </p>
                <div className="mt-6">
                  <SignInForm next={safeNext} />
                </div>
              </div>

              {/* Who's in right now, just under the door: the real count, and only when someone is. */}
              {here > 0 && (
                <p className="relative mt-6 text-[14px] leading-snug text-white/75">
                  <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[#4cc773] align-middle shadow-[0_0_0_3px_rgba(76,199,115,0.18)]" aria-hidden="true" />
                  {here === 1 ? "1 member is in the building now" : `${here} members in the building now`}
                </p>
              )}
            </div>

            <div className="lg:hidden">{bookTour}</div>
          </div>
        </section>
      </main>
      <Footer hero={false} />
    </>
  );
}
