import type { Metadata } from "next";
import { currentMember } from "../../../../lib/members/server";
import Referrals, { type RefTab } from "./Referrals";

export const metadata: Metadata = { title: "Referrals", robots: { index: false } };

/**
 * /members/referrals?tab=overview|received|sent|asks|settings (Ed, 2026-12-25): send and receive
 * referrals, move them along, see what happened, and set your own terms and privacy. Private to
 * the two members on each referral; never on the public site.
 * ?to=<member id> opens "Make a referral" with that member chosen (from their profile).
 */
const TABS: RefTab[] = ["overview", "received", "sent", "asks", "settings"];

export default async function ReferralsPage({ searchParams }: { searchParams: Promise<{ tab?: string; to?: string; ask?: string }> }) {
  const { tab: raw, to, ask } = await searchParams;
  const tab = TABS.includes(raw as RefTab) ? (raw as RefTab) : "overview";
  const m = await currentMember();
  const me = { first: m?.first_name ?? "", last: m?.last_name ?? "", photo: m?.photo_url ?? "", role: m?.role ?? "", business: m?.business ?? "" };
  return <Referrals meId={m?.id ?? ""} tab={tab} to={to ?? null} ask={ask ?? null} me={me} />;
}
