import Link from "next/link";
import Nav from "../../components/Nav";
import Footer from "../../components/Footer";
import JoinButton from "./JoinButton";
import { buildPageMetadata } from "../../../lib/seo";
import { SITE_NAME } from "../../../lib/site-config";
import { membersAdmin, membersAdminConfigured } from "../../../lib/members/server";

export const metadata = buildPageMetadata({
  title: `Your invitation — ${SITE_NAME}`,
  description: "Set up your Plex Collective member account.",
  path: "/members/join",
  focusKeyword: "soundplex member invitation",
  noindex: true,
});
export const dynamic = "force-dynamic";

/** The invited person's first name while the link is good; null when it's unknown or expired. */
async function invitedName(t: string): Promise<string | null> {
  if (!t || t.length > 100 || !membersAdminConfigured()) return null;
  const { data } = await membersAdmin().from("member_roster").select("first_name, invite_expires_at").eq("invite_token", t).maybeSingle();
  if (!data?.invite_expires_at || new Date(data.invite_expires_at).getTime() <= Date.now()) return null;
  return data.first_name || "there";
}

/**
 * Where George's invite links land (Ed, 2026-12-21): /members/join?t=… One button; nothing happens
 * until it's pressed (see lib/members/join-actions.ts). Only the first name is read here, to greet them.
 */
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = "" } = await searchParams;
  const first = await invitedName(t);
  return (
    <>
      <Nav />
      <main id="main" className="flex-1">
        <section className="page-head">
          <div className="mx-auto max-w-6xl px-6">
            <p className="page-head__eyebrow">The Plex Collective</p>
            {first ? (
              <>
                <h1 className="page-head__title">
                  Welcome, <em>{first}.</em>
                </h1>
                <p className="page-head__lede">You’re invited to the new SoundPlex members area. Set up your account: choose a password, then a short welcome walks you through your profile.</p>
                <JoinButton token={t} />
              </>
            ) : (
              <>
                <h1 className="page-head__title">
                  This invitation link <em>has expired.</em>
                </h1>
                <p className="page-head__lede">Invitation links last two weeks. Ask George or the SoundPlex team for a new one, or sign in if you’ve already set up your account.</p>
                <Link href="/members/sign-in" className="evp__btn group mt-8 inline-flex">
                  Go to sign in
                </Link>
              </>
            )}
          </div>
        </section>
      </main>
      <Footer hero={false} />
    </>
  );
}
