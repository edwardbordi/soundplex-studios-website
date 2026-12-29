"use client";

import Link from "next/link";
import { linkHref } from "../../lib/members/full-profile";
import { isWebsite, parseSocial, socialHref, socialLabel } from "../../lib/social";
import ContactIcons from "./ContactIcons";
import PresenceAvatar from "./(app)/PresenceAvatar";
import { LevelIcons } from "./LevelBadges";
import ClampText from "./ClampText";
import StarButton from "./StarButton";

/**
 * A member's card, the ONE design used by both the Members directory and the "How members see
 * you" preview in Settings (Ed, 2026-10-31: "the member cards do not match the preview").
 * Thin gold border · avatar (gold ring, check-in dot) · name · role · offers / looking for ·
 * message, call, email icons · social links · a note at the foot.
 */
export type CardMember = {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
  /** Their business, shown after the role ("Marketing · Tap It Anywhere"). */
  business?: string | null;
  offers: string;
  looking: string;
  photo_url: string | null;
  phone: string | null;
  contact_email: string | null;
  socials: string[];
  /** The full profile (Ed, 2026-12-22): service tags on the card, their own website field. */
  services?: string[];
  website?: string | null;
};

export default function MemberCard({
  m,
  you = false,
  canMessage = false,
  onMessage,
  busy = false,
  error,
  editHref,
  note,
  className = "",
  topBar = false,
  profileHref,
  star,
}: {
  m: CardMember;
  /** Your own card: a "You" tag, and Edit profile instead of a message button. */
  you?: boolean;
  canMessage?: boolean;
  /** Without it (the preview), the message icon shows but does nothing. */
  onMessage?: () => void;
  busy?: boolean;
  error?: string;
  editHref?: string;
  /** The line at the foot (e.g. "Members see you when you're in the building"). */
  note?: React.ReactNode;
  className?: string;
  /** A gold bar across the top. Off by default since 2026-12-22 (Ed: the thin gold border is enough). */
  topBar?: boolean;
  /** Their full profile page: adds "View full profile" at the foot. */
  profileHref?: string;
  /** The My people star (directory only): only you see who you starred. */
  star?: { on: boolean; onToggle: () => void };
}) {
  const name = [m.first_name.trim(), m.last_name.trim()].filter(Boolean).join(" ") || "Member";
  const role = [m.role.trim(), (m.business ?? "").trim()].filter(Boolean).join(" · ");
  const offers = m.offers.trim();
  const looking = m.looking.trim();
  // A website goes with the contact icons (a globe); only social accounts stay as chips (Ed, 2026-12-22).
  // Their own Website field wins; otherwise the first plain link among their socials.
  const site = m.website ? undefined : m.socials.find((s) => isWebsite(s));
  const website = linkHref(m.website) ?? (site ? socialHref(site) : null);
  const socials = m.socials.filter((s) => s !== site && !(m.website && isWebsite(s) && linkHref(s) === website));
  const services = (m.services ?? []).slice(0, 6);
  const more = (m.services?.length ?? 0) - services.length;
  const showIcons = !!(m.phone?.trim() || m.contact_email?.trim() || canMessage || website);

  // No overflow-hidden without the top bar: the level badge's popover may reach past a short card.
  return (
    <div className={`flex flex-col ${topBar ? "overflow-hidden" : ""} rounded-[8px] rounded-bl-none border border-[#d4a030]/30 bg-(--mx-raised) transition-colors hover:border-[#d4a030]/60 ${className}`}>
      {topBar && <div className="h-1 bg-[#d4a030]" />}
      {/* Everything left-aligned (Ed, 2026-12-22): the photo beside the name, every section on one edge. */}
      <div className="flex items-center gap-4 p-6">
        <span className="inline-flex shrink-0">
          <PresenceAvatar id={m.id} photo={m.photo_url} name={m.first_name} size={64} bg="var(--mx-raised)" />
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[19px] font-medium leading-tight text-(--mx-text)">
            {name}
            <LevelIcons memberId={m.id} size={15} tappable />
            {you && <span className="rounded-[3px] bg-(--mx-hover) px-1.5 py-px text-[11px] uppercase tracking-wider text-(--mx-muted)">You</span>}
          </p>
          {role && <p className="mt-1 text-[14px] leading-snug text-(--mx-gold-text)">{role}</p>}
        </div>
        {star && !you && <StarButton on={star.on} name={m.first_name || name} onToggle={star.onToggle} className="-mr-2 -mt-1 ml-auto self-start" />}
      </div>

      {services.length > 0 && (
        <ul className="-mt-2 flex flex-wrap gap-1.5 px-6 pb-5" aria-label="Services">
          {services.map((s) => (
            <li key={s} className="rounded-[4px] border border-[#d4a030]/35 bg-[#d4a030]/[0.08] px-2 py-0.5 text-[12.5px] text-(--mx-soft)">
              {s}
            </li>
          ))}
          {more > 0 && <li className="px-1 py-0.5 text-[12.5px] text-(--mx-faint)">+{more} more</li>}
        </ul>
      )}

      {(offers || looking) && (
        <dl className="space-y-3 border-t border-(--mx-line) px-6 py-5 text-[14px]">
          {offers && (
            <div>
              <dt className="text-[11px] uppercase tracking-[0.16em] text-(--mx-faint)">Offers</dt>
              <dd className="mt-1 text-(--mx-soft)"><ClampText text={offers} /></dd>
            </div>
          )}
          {looking && (
            <div>
              <dt className="text-[11px] uppercase tracking-[0.16em] text-(--mx-faint)">Looking for</dt>
              <dd className="mt-1 text-(--mx-soft)"><ClampText text={looking} /></dd>
            </div>
          )}
        </dl>
      )}

      {showIcons && (
        <div className="border-t border-(--mx-line) px-6 py-4">
          <div className="flex">
            <ContactIcons name={m.first_name || name} phone={m.phone} email={m.contact_email} canMessage={canMessage} onMessage={onMessage} busy={busy} website={website} />
          </div>
          {error && <p className="mt-2 text-[13px] text-[#e2735e]">{error}</p>}
        </div>
      )}

      {socials.length > 0 && (
        <ul className="flex flex-wrap gap-2 border-t border-(--mx-line) px-6 py-5">
          {socials.map((s) => {
            const info = parseSocial(s);
            const { platform, name: handle } = socialLabel(info);
            const text = platform ?? handle;
            return (
              <li key={s}>
                {info.url && !info.problem ? (
                  <a href={info.url} target="_blank" rel="noopener noreferrer" title={handle} className="inline-flex rounded-[4px] border border-(--mx-line-strong) px-2.5 py-1 text-[12.5px] text-(--mx-soft) transition-colors hover:border-[#d4a030]/60 hover:text-(--mx-text)">
                    {text}
                  </a>
                ) : (
                  <span className="inline-flex rounded-[4px] border border-(--mx-line-strong) px-2.5 py-1 text-[12.5px] text-(--mx-muted)">{text}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {(note || editHref || profileHref) && (
        <div className="mt-auto flex items-center gap-2 border-t border-(--mx-line) px-6 py-4 text-[12.5px] leading-none text-(--mx-faint)">
          <span className="flex min-w-0 items-center gap-2">{note}</span>
          {/* Your own card links to both (Ed, 2026-12-27: there was no way to see your own full profile). */}
          {(profileHref || editHref) && (
            <span className="ml-auto flex shrink-0 items-center gap-4">
              {profileHref && (
                <Link href={profileHref} className="text-[13px] text-(--mx-gold-text) hover:underline">
                  {editHref ? "View my profile" : "View full profile"}
                </Link>
              )}
              {editHref && (
                <Link href={editHref} className="text-[13px] text-(--mx-gold-text) hover:underline">
                  Edit profile
                </Link>
              )}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
