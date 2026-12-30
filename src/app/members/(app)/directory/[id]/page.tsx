import Link from "next/link";
import { notFound } from "next/navigation";
import { embedFor } from "../../../../../lib/members/embed";
import { linkPreview } from "../../../../../lib/members/link-preview";
import OutboundArrow from "../../../../components/OutboundArrow";
import { cleanServices, FULL_COLS, isMissingColumn, linkHref } from "../../../../../lib/members/full-profile";
import { membersServer } from "../../../../../lib/members/server";
import { isWebsite, parseSocial, socialHref, socialLabel } from "../../../../../lib/social";
import { EYEBROW, PANEL } from "../../shared";
import ProfileActions from "./ProfileActions";
import ProfileAsks from "./ProfileAsks";
import ProfilePhoto from "./ProfilePhoto";
import { LevelIcons } from "../../../LevelBadges";

/**
 * /members/directory/[id] — one member's full profile (Ed, 2026-12-22, borrowed from the Realiiz
 * partner area): who they are, their services, their featured work (played right here when it's a
 * YouTube, Vimeo, SoundCloud or Spotify link), about them, what they offer and look for, how to reach
 * them. Members only (RLS: an active member sees active members). Never the sign-in email.
 */
export const dynamic = "force-dynamic";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={`${PANEL} p-5 sm:p-7`}>
      <p className={EYEBROW}>{title}</p>
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

function Para({ text }: { text: string }) {
  return <p className="whitespace-pre-line text-[15.5px] leading-relaxed text-(--mx-soft)">{text}</p>;
}

const BASE = "id, first_name, last_name, role, business, bio, offers, looking, photo_url, socials, phone, contact_email, status";

export default async function MemberProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sb = await membersServer();
  if (!sb) notFound();

  let res = await sb.from("members").select(`${BASE}, ${FULL_COLS}`).eq("id", id).maybeSingle();
  if (isMissingColumn(res.error)) res = (await sb.from("members").select(BASE).eq("id", id).maybeSingle()) as typeof res;
  const r = res.data as Record<string, unknown> | null;
  if (!r || r.status !== "active") notFound();

  const [{ data: auth }, { data: ok }] = await Promise.all([sb.auth.getUser(), sb.rpc("messageable_ids")]);
  const me = auth.user?.id === id;
  const canMessage = !me && Array.isArray(ok) && (ok as string[]).includes(id);

  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const first = str(r.first_name);
  const name = [first, str(r.last_name)].filter(Boolean).join(" ") || "Member";
  const role = [str(r.role), str(r.business)].filter(Boolean).join(" · ");
  const socials = Array.isArray(r.socials) ? (r.socials as unknown[]).filter((s): s is string => typeof s === "string") : [];
  const site = str(r.website) ? undefined : socials.find((s) => isWebsite(s));
  const website = linkHref(str(r.website)) ?? (site ? socialHref(site) : null);
  const chips = socials.filter((s) => s !== site && !isWebsite(s));
  const services = cleanServices(r.services);
  const work = embedFor(str(r.featured_url));
  // A plain link with a share picture shows as a preview card (Ed, 2026-12-30); otherwise the link.
  const preview = work?.kind === "link" ? await linkPreview(work.href) : null;
  const photo = str(r.photo_url);
  const initials = (first[0] ?? "") + (str(r.last_name)[0] ?? "");

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/members/directory" className="text-[13.5px] text-(--mx-muted) hover:text-(--mx-text)">
        All members
      </Link>

      {/* On a phone the photo sits above the name, so the text gets the full width (Ed, 2026-12-27). */}
      <header className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
        <ProfilePhoto id={id} photo={photo || null} initials={initials.toUpperCase()} />
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2.5 font-[family-name:var(--font-poppins)] text-[28px] font-medium leading-tight tracking-tight sm:text-[32px]">
            {name}
            <LevelIcons memberId={id} size={19} tappable />
          </h1>
          {role && <p className="mt-1 text-[15.5px] text-(--mx-gold-text)">{role}</p>}
          {str(r.bio) && <p className="mt-2 text-[15px] text-(--mx-muted)">{str(r.bio)}</p>}
        </div>
      </header>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <ProfileActions id={id} name={first || name} phone={str(r.phone) || null} email={str(r.contact_email) || null} canMessage={canMessage} website={website} />
        {me && (
          <Link href="/members/settings?tab=profile" className="ml-auto text-[14px] text-(--mx-gold-text) hover:underline">
            Edit your profile
          </Link>
        )}
      </div>

      {services.length > 0 && (
        <ul className="mt-6 flex flex-wrap gap-2" aria-label="Services">
          {services.map((s) => (
            <li key={s} className="rounded-[4px] border border-[#d4a030]/40 bg-[#d4a030]/10 px-2.5 py-1 text-[13.5px] text-(--mx-text)">
              {s}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-7 space-y-5">
        {work && (
          <Section title="Featured work">
            {work.kind === "video" ? (
              <div className="relative overflow-hidden rounded-[6px] bg-black pt-[56.25%]">
                <iframe src={work.src} title={`${name}: featured work`} className="absolute inset-0 h-full w-full" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" loading="lazy" />
              </div>
            ) : work.kind === "audio" ? (
              <iframe src={work.src} title={`${name}: featured work`} className="w-full rounded-[6px]" style={{ height: work.height }} allow="encrypted-media" loading="lazy" />
            ) : preview ? (
              // Thumbnail size (Ed, 2026-12-30), dressed like the rest of the members area: a soft gold
              // wash, the picture framed with a hairline, and the round gold arrow the contact buttons use.
              <a
                href={work.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex w-full max-w-xl flex-col gap-4 rounded-[8px] border border-(--mx-line-strong) bg-gradient-to-b from-[#d4a030]/[0.08] to-transparent p-3 transition-colors duration-300 hover:border-[#d4a030]/55 sm:w-auto sm:flex-row sm:items-center sm:gap-5 sm:bg-gradient-to-r sm:pr-6"
              >
                <span className="relative block aspect-[1200/630] w-full shrink-0 overflow-hidden rounded-[5px] bg-black shadow-[0_10px_24px_-14px_rgba(0,0,0,0.9)] ring-1 ring-white/10 sm:w-44">
                  {/* A plain img: the picture lives on the member's own site, any host. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={preview.image}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                </span>
                <span className="min-w-0 px-1 pb-1 sm:p-0">
                  {preview.title && <span className="line-clamp-2 block text-[16px] font-semibold leading-snug text-(--mx-text)">{preview.title}</span>}
                  <span className="mt-1.5 flex items-center gap-1 text-[13.5px] text-(--mx-gold-text)">
                    <span className="truncate">{preview.host}</span>
                    <OutboundArrow />
                  </span>
                </span>
              </a>
            ) : (
              <a href={work.href} target="_blank" rel="noopener noreferrer" className="break-all text-[15px] text-(--mx-gold-text) hover:underline">
                {work.href.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "")}
              </a>
            )}
          </Section>
        )}
        {str(r.about) && (
          <Section title={str(r.business) ? `About ${first || "them"} and ${str(r.business)}` : `About ${first || "them"}`}>
            <Para text={str(r.about)} />
          </Section>
        )}
        {str(r.offers) && (
          <Section title="What they offer other members">
            <Para text={str(r.offers)} />
          </Section>
        )}
        {/* Their open asks from the Referrals board (Ed, 2026-12-25). */}
        <ProfileAsks id={id} first={first || name} isMe={me} />
        {str(r.looking) && (
          <Section title="What they're looking for">
            <Para text={str(r.looking)} />
          </Section>
        )}
        {chips.length > 0 && (
          <Section title="Where to find them">
            <ul className="flex flex-wrap gap-2">
              {chips.map((s) => {
                const info = parseSocial(s);
                const { platform, name: handle } = socialLabel(info);
                return (
                  <li key={s}>
                    {info.url && !info.problem ? (
                      <a href={info.url} target="_blank" rel="noopener noreferrer" className="inline-flex rounded-[4px] border border-(--mx-line-strong) px-3 py-1.5 text-[13.5px] text-(--mx-soft) hover:border-[#d4a030]/60 hover:text-(--mx-text)">
                        {platform ? `${platform} ${handle}` : handle}
                      </a>
                    ) : (
                      <span className="inline-flex rounded-[4px] border border-(--mx-line-strong) px-3 py-1.5 text-[13.5px] text-(--mx-muted)">{platform ?? handle}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </Section>
        )}
        {!work && !str(r.about) && !str(r.offers) && !str(r.looking) && (
          <p className="text-[14.5px] text-(--mx-muted)">{me ? "Add more about yourself in Settings, and it shows here." : `${first || "This member"} hasn't filled in their full profile yet.`}</p>
        )}
      </div>
    </div>
  );
}
