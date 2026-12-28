"use client";

import { useEffect, useRef, useState } from "react";
import ForwardArrow from "../../../components/ForwardArrow";
import SocialTags from "../../SocialTags";
import ServiceInput from "../../ServiceInput";
import { cleanServices, FULL_COLS, isMissingColumn, linkHref } from "../../../../lib/members/full-profile";
import { normalizeSocial } from "../../../../lib/social";
import { Avatar, Toggle } from "../../ProfileForm";
import { membersBrowser } from "../../../../lib/members/browser";
import { savePhoto, type PhotoKind } from "../../../../lib/members/photos";
import { profileProgress } from "../../../../lib/members/profile";
import { setSession } from "../../../../lib/venue/session";
import { formatPhone } from "../../../../lib/phone";
import CharCount, { PROFILE_LIMITS, tooLong } from "../../CharCount";

/**
 * /members/start — the new-member wizard (Ed, 2026-12-21). George adds just a name, email and
 * phone in Studio; the member chooses a password from the invite email and lands here. One short
 * step per screen, with a progress bar, Back and Skip. Each Next saves that step to their own row
 * (RLS: own row, profile columns only), so leaving halfway loses nothing. Finishing (or "Skip the
 * rest") stamps onboarded_at, and they never see this again; Settings has everything after that.
 * The public wall is a request: George approves it in Studio first.
 */
type Fields = {
  first_name: string;
  last_name: string;
  role: string;
  business: string;
  bio: string;
  offers: string;
  looking: string;
  phone: string;
  contact_email: string;
  socials: string[];
  show_me: boolean;
  on_wall: boolean;
  messages_from: "everyone" | "allowed" | "nobody";
  photo_url: string;
  portrait_url: string;
  /** Full profile (2026-12-22): services (step 3) and website (step 4); the rest is in Settings. */
  services: string[];
  website: string;
};
const EMPTY: Fields = { first_name: "", last_name: "", role: "", business: "", bio: "", offers: "", looking: "", phone: "", contact_email: "", socials: [], show_me: true, on_wall: false, messages_from: "everyone", photo_url: "", portrait_url: "", services: [], website: "" };

const STEPS = ["Welcome", "Your photos", "About you", "Offer & looking", "Contact", "Privacy", "A quick tour", "All set"] as const;
const LAST = STEPS.length - 1;

/** What each step saves on Next (photos save on their own as they're chosen). */
const SAVES: Partial<Record<number, (keyof Fields)[]>> = {
  2: ["first_name", "last_name", "role", "business", "bio"],
  3: ["offers", "looking", "services"],
  4: ["phone", "contact_email", "socials", "website"],
  5: ["show_me", "on_wall", "messages_from"],
};

const TOUR = [
  {
    title: "Now",
    body: "Your home screen. Check in when you arrive, see who’s in the building and in which room, and what’s on today.",
    d: "M3 12h4l3-8 4 16 3-8h4",
  },
  {
    title: "Calendar",
    body: "Everything coming up across the three rooms. Tap I’m going to save your seat; “Going” and “My bookings” keep your plans in one place.",
    d: "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 3v4M16 3v4",
  },
  {
    title: "Rooms",
    body: "Studio A, the SoundLounge and the WoodRoom. See what’s free and book a room at the member rate; George sends the invoice.",
    d: "M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M14 12h.01",
  },
  {
    title: "Members",
    body: "The Plex Collective directory. Find who offers what you need, and who’s looking for what you do.",
    d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  },
  {
    title: "Messages",
    body: "Private messages between members, right here in the app. You choose who can reach you in Settings.",
    d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  },
];

/**
 * George's welcome video on the first step (Ed, 2026-12-21): 26 seconds, vertical (9:16), 720x1280,
 * about 1.4 MB, in /public/members with a poster frame so the box isn't black before it plays.
 * Set this to null to show a quiet placeholder instead (e.g. while a new video is being made).
 */
const WELCOME_VIDEO: { src: string; poster?: string } | null = { src: "/members/welcome.mp4", poster: "/members/welcome-poster.jpg" };

function WelcomeVideo() {
  if (WELCOME_VIDEO) {
    return (
      <video
        className="mx-auto block aspect-[9/16] w-full max-w-[320px] rounded-[12px] border border-(--mx-line) bg-black object-cover"
        src={WELCOME_VIDEO.src}
        poster={WELCOME_VIDEO.poster}
        controls
        playsInline
        preload="metadata"
        // Back to the poster when it ends, instead of resting on the last (black) frame.
        onEnded={(e) => e.currentTarget.load()}
        aria-label="A welcome from George Koch"
      />
    );
  }
  return (
    <div className="mx-auto grid aspect-[9/16] w-full max-w-[320px] place-items-center rounded-[12px] border border-dashed border-(--mx-line) px-6 text-center">
      <div>
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-(--mx-line) text-(--mx-gold-text)" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg>
        </span>
        <p className="mt-3 text-[14px] text-(--mx-muted)">A welcome from George is coming here soon.</p>
      </div>
    </div>
  );
}

export default function StartWizard() {
  const sb = membersBrowser();
  const [userId, setUserId] = useState("");
  const [f, setF] = useState<Fields>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  /** The full-profile columns exist (their migration has run). */
  const [full, setFull] = useState(true);
  const [step, setStep] = useState(0);
  const [tour, setTour] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState<PhotoKind | null>(null);
  const [photoErr, setPhotoErr] = useState<{ kind: PhotoKind; text: string } | null>(null);
  const [socialDraft, setSocialDraft] = useState("");
  const avatarRef = useRef<HTMLInputElement>(null);
  const portraitRef = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sb) return;
    void (async () => {
      const { data } = await sb.auth.getUser();
      const u = data.user;
      if (!u) return window.location.replace("/members/sign-in?next=/members/start");
      setUserId(u.id);
      const COLS = "first_name, last_name, role, business, bio, offers, looking, phone, contact_email, socials, show_me, on_wall, messages_from, photo_url, portrait_url";
      let { data: row, error: rowErr } = await sb.from("members").select(`${COLS}, ${FULL_COLS}`).eq("id", u.id).maybeSingle();
      if (isMissingColumn(rowErr)) {
        setFull(false);
        ({ data: row, error: rowErr } = await sb.from("members").select(COLS).eq("id", u.id).maybeSingle());
      }
      if (row) {
        const r = row as Record<string, unknown>;
        const str = (v: unknown) => (typeof v === "string" ? v : "");
        setF({
          first_name: str(r.first_name),
          last_name: str(r.last_name),
          role: str(r.role),
          business: str(r.business),
          bio: str(r.bio),
          offers: str(r.offers),
          looking: str(r.looking),
          phone: formatPhone(str(r.phone)),
          contact_email: str(r.contact_email),
          socials: Array.isArray(r.socials) ? (r.socials as unknown[]).filter((s): s is string => typeof s === "string") : [],
          show_me: r.show_me !== false,
          on_wall: r.on_wall === true,
          messages_from: r.messages_from === "allowed" || r.messages_from === "nobody" ? r.messages_from : "everyone",
          photo_url: str(r.photo_url),
          portrait_url: str(r.portrait_url),
          services: cleanServices(r.services),
          website: str(r.website),
        });
      }
      setLoaded(true);
    })();
  }, [sb]);

  if (!sb) return <p className="text-(--mx-muted)">Member accounts aren’t switched on yet.</p>;
  if (!loaded) return <p className="text-(--mx-muted)">One moment…</p>;

  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => setF((x) => ({ ...x, [k]: v }));
  const go = (n: number) => {
    setErr(null);
    setStep(Math.max(0, Math.min(LAST, n)));
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /** Save this step's fields, then move on. */
  const next = async () => {
    const keys = SAVES[step];
    if (keys) {
      if (step === 2 && !f.first_name.trim()) return setErr("Add your first name.");
      const long = tooLong(f, keys);
      if (long) return setErr(long);
      if (step === 4 && f.phone.trim() && f.phone.replace(/\D/g, "").length !== 10) return setErr("Enter a 10-digit phone number, or leave it blank.");
      if (step === 4 && f.contact_email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.contact_email.trim())) return setErr("That email doesn’t look right.");
      if (step === 4 && f.website.trim() && !linkHref(f.website)) return setErr("That website doesn’t look like a web address.");
      const draft = socialDraft.replace(/,+$/, "").trim();
      const socials = (draft && !f.socials.includes(draft) ? [...f.socials, draft] : f.socials).slice(0, 8).map((s) => normalizeSocial(s).slice(0, 200));
      const clean: Record<string, unknown> = {
        first_name: f.first_name.trim().slice(0, 60),
        last_name: f.last_name.trim().slice(0, 60),
        role: f.role.trim().slice(0, 80),
        business: f.business.trim().slice(0, 120),
        bio: f.bio.trim().slice(0, 300),
        offers: f.offers.trim().slice(0, 400),
        looking: f.looking.trim().slice(0, 400),
        phone: f.phone.trim().slice(0, 32) || null,
        contact_email: f.contact_email.trim().slice(0, 254) || null,
        socials,
        show_me: f.show_me,
        on_wall: f.on_wall,
        messages_from: f.messages_from,
        services: cleanServices(f.services),
        website: f.website.trim().slice(0, 200) || null,
      };
      setBusy(true);
      const send = full ? keys : keys.filter((k) => k !== "services" && k !== "website");
      const { error } = await sb.from("members").update(Object.fromEntries(send.map((k) => [k, clean[k]]))).eq("id", userId);
      setBusy(false);
      if (error) return setErr("Couldn’t save that. Try again in a moment.");
      if (step === 4) {
        set("socials", socials);
        setSocialDraft("");
      }
      if (step === 2) setSession({ name: f.first_name.trim() });
      if (step === 5) setSession({ showMe: f.show_me });
    }
    go(step + 1);
  };

  /** Done (or "skip the rest"): mark the wizard finished and go to Now. */
  const finish = async () => {
    setBusy(true);
    await sb.from("members").update({ onboarded_at: new Date().toISOString() }).eq("id", userId);
    window.location.replace("/members");
  };

  const pickPhoto = async (kind: PhotoKind, file: File | undefined) => {
    if (!file) return;
    setPhotoErr(null);
    setPhotoBusy(kind);
    const res = await savePhoto(sb, userId, kind, file);
    setPhotoBusy(null);
    if (avatarRef.current) avatarRef.current.value = "";
    if (portraitRef.current) portraitRef.current.value = "";
    if (!res.ok) return setPhotoErr({ kind, text: res.error });
    set(kind === "avatar" ? "photo_url" : "portrait_url", res.url);
    if (kind === "avatar") setSession({ photo: res.url });
  };

  const field = "w-full rounded-[4px] border border-(--mx-line-strong) bg-(--mx-field) px-3.5 py-3 text-[16px] text-(--mx-text) outline-none transition-colors placeholder:text-(--mx-faint) focus:border-[#d4a030]";
  const label = "block text-[12px] uppercase tracking-[0.16em] text-(--mx-muted)";
  const input = `${field} mt-2 normal-case tracking-normal`;
  const progress = profileProgress(f);
  const first = f.first_name.trim() || "there";

  return (
    <div ref={topRef} className="mx-auto max-w-[40rem] scroll-mt-24">
      {/* Progress: the steps between Welcome and All set. */}
      <div className="mb-8">
        <div className="flex items-center justify-between text-[12.5px] text-(--mx-muted)">
          <span>
            {step > 0 && step < LAST ? `Step ${step} of ${LAST - 1} · ` : ""}
            <span className="text-(--mx-text)">{STEPS[step]}</span>
          </span>
          {step < LAST && (
            <button type="button" onClick={() => void finish()} disabled={busy} className="underline-offset-4 hover:text-(--mx-text) hover:underline">
              Skip the rest, I’ll do it later
            </button>
          )}
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-(--mx-line)" role="progressbar" aria-valuemin={0} aria-valuemax={LAST} aria-valuenow={step} aria-label="Setup progress">
          <div className="h-full rounded-full bg-(--mx-gold) transition-[width] duration-500" style={{ width: `${(step / LAST) * 100}%` }} />
        </div>
      </div>

      <div key={step} className="animate-[mxFadeUp_.35s_ease-out]">
        {step === 0 && (
          <Panel>
            {/* George's video is tall: video left, words right on wider screens; stacked on a phone. */}
            <div className="grid items-center gap-8 md:grid-cols-[minmax(0,300px)_1fr] md:gap-10">
              <div className="order-2 md:order-1">
                <WelcomeVideo />
              </div>
              <div className="order-1 md:order-2">
                <p className="text-[12px] uppercase tracking-[0.18em] text-(--mx-gold-text)">The Plex Collective</p>
                <h1 className="mt-2 font-[family-name:var(--font-poppins)] text-[30px] font-medium leading-tight tracking-tight sm:text-[36px]">
                  Welcome, <em className="font-[family-name:var(--font-lora)] font-normal text-(--mx-gold-text)">{first}.</em>
                </h1>
                <p className="mt-6 text-[16px] leading-relaxed text-(--mx-soft)">
                  I’m glad you’re here. SoundPlex works because of the people in it, so let’s help everyone get to know you. A few short steps: your photo, what you do, how to reach you, and a quick look around.
                </p>
                <p className="mt-3 font-[family-name:var(--font-lora)] text-[17px] italic text-(--mx-gold-text)">George Koch</p>
                <ul className="mt-6 grid gap-2 text-[14px] text-(--mx-muted)">
                  <li>About three minutes.</li>
                  <li>Skip anything; it’s all in Settings later.</li>
                  <li>Each step saves as you go.</li>
                </ul>
              </div>
            </div>
          </Panel>
        )}

        {step === 1 && (
          <Panel title="Your photos" note="A clear photo of your face for the members area, and a tall portrait for the Connection Wall. Each saves as soon as you choose it.">
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <PhotoPick
                title="Profile photo"
                note="Shows on your avatar and when you check in."
                round
                url={f.photo_url}
                name={f.first_name}
                busy={photoBusy === "avatar"}
                error={photoErr?.kind === "avatar" ? photoErr.text : null}
                onPick={() => avatarRef.current?.click()}
              />
              <PhotoPick
                title="Wall portrait"
                note="Waist up, plain background. Shown in black and white."
                url={f.portrait_url}
                name={f.first_name}
                busy={photoBusy === "portrait"}
                error={photoErr?.kind === "portrait" ? photoErr.text : null}
                onPick={() => portraitRef.current?.click()}
              />
            </div>
            <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={(e) => void pickPhoto("avatar", e.target.files?.[0])} />
            <input ref={portraitRef} type="file" accept="image/*" className="hidden" onChange={(e) => void pickPhoto("portrait", e.target.files?.[0])} />
          </Panel>
        )}

        {step === 2 && (
          <Panel title="About you" note="What other members see on your card.">
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <label className={label}>
                First name
                <input className={input} autoComplete="given-name" value={f.first_name} onChange={(e) => set("first_name", e.target.value)} />
              </label>
              <label className={label}>
                Last name
                <input className={input} autoComplete="family-name" value={f.last_name} onChange={(e) => set("last_name", e.target.value)} />
              </label>
              <label className={label}>
                What you do
                <input className={input} placeholder="Producer, vocalist, brand designer…" maxLength={PROFILE_LIMITS.role} value={f.role} onChange={(e) => set("role", e.target.value)} />
                <CharCount value={f.role} max={PROFILE_LIMITS.role} />
              </label>
              <label className={label}>
                Business
                <input className={input} autoComplete="organization" placeholder="Your company or brand" maxLength={PROFILE_LIMITS.business} value={f.business} onChange={(e) => set("business", e.target.value)} />
                <CharCount value={f.business} max={PROFILE_LIMITS.business} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                A line about you
                <textarea rows={2} className={`${input} resize-y`} placeholder="Interviews South Jersey business owners upstairs in Studio A, one long conversation at a time." maxLength={PROFILE_LIMITS.bio} value={f.bio} onChange={(e) => set("bio", e.target.value)} />
                <CharCount value={f.bio} max={PROFILE_LIMITS.bio} />
              </label>
            </div>
          </Panel>
        )}

        {step === 3 && (
          <Panel title="What you offer, what you’re looking for" note="This is how members find each other. One or two lines each is plenty.">
            <div className="mt-5 grid gap-5">
              <label className={label}>
                What you can offer other members
                <textarea rows={3} className={`${input} resize-y`} placeholder="Mixing, photography, a room full of gear…" maxLength={PROFILE_LIMITS.offers} value={f.offers} onChange={(e) => set("offers", e.target.value)} />
                <CharCount value={f.offers} max={PROFILE_LIMITS.offers} />
              </label>
              <label className={label}>
                What you’re looking for
                <textarea rows={3} className={`${input} resize-y`} placeholder="A drummer, a co-host, feedback on a pitch…" maxLength={PROFILE_LIMITS.looking} value={f.looking} onChange={(e) => set("looking", e.target.value)} />
                <CharCount value={f.looking} max={PROFILE_LIMITS.looking} />
              </label>
              {full && (
                <div className={label}>
                  <label htmlFor="start-services">Services you offer</label>
                  <p className="mt-1 text-[13px] normal-case tracking-normal text-(--mx-faint)">Optional. Members can filter by these.</p>
                  <div className="mt-2">
                    <ServiceInput id="start-services" value={f.services} onChange={(v) => set("services", v)} />
                  </div>
                </div>
              )}
            </div>
          </Panel>
        )}

        {step === 4 && (
          <Panel title="How members can reach you" note="Optional. Only signed-in members see these. Never on the public website.">
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <label className={label}>
                Phone
                <input className={input} type="tel" inputMode="tel" autoComplete="tel" placeholder="(609) 555-0123" value={f.phone} onChange={(e) => set("phone", formatPhone(e.target.value))} />
              </label>
              <label className={label}>
                Email for members
                <input className={input} type="email" autoComplete="email" placeholder="you@example.com" value={f.contact_email} onChange={(e) => set("contact_email", e.target.value)} />
              </label>
              {full && (
                <label className={`${label} sm:col-span-2`}>
                  Website
                  <input className={input} inputMode="url" autoComplete="url" placeholder="yourwebsite.com" value={f.website} onChange={(e) => set("website", e.target.value)} />
                </label>
              )}
              <div className="sm:col-span-2">
                <label htmlFor="start-socials" className={`${label} mb-2`}>
                  Instagram, TikTok, YouTube…
                </label>
                <SocialTags id="start-socials" tags={f.socials} onChange={(v) => set("socials", v)} pending={socialDraft} onPendingChange={setSocialDraft} />
              </div>
            </div>
          </Panel>
        )}

        {step === 5 && (
          <Panel title="Privacy" note="Who sees you, and where. Change any of these later in Settings.">
            <div className="mt-5 grid gap-3">
              <Toggle on={f.show_me} onChange={(v) => set("show_me", v)} title="Show me to other members" note="When you check in, other members see you’re in the building." />
              <Toggle
                on={f.on_wall}
                onChange={(v) => set("on_wall", v)}
                title="Ask to be on the public wall"
                note="Your portrait, role, line about you, offer and what you’re looking for, on the Connection Wall on the website. George approves it first. Never your contact details."
              />
            </div>
            <p className="mt-6 text-[15px] font-medium text-(--mx-text)">Who can message me</p>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-[6px] border border-(--mx-line) bg-(--mx-field) p-1 text-[13.5px]" role="radiogroup" aria-label="Who can message me">
              {(
                [
                  ["everyone", "Everyone"],
                  ["allowed", "People I allow"],
                  ["nobody", "No one"],
                ] as const
              ).map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={f.messages_from === id}
                  onClick={() => set("messages_from", id)}
                  className={`rounded-[4px] px-2 py-2 transition-colors ${f.messages_from === id ? "bg-(--mx-gold) font-medium text-[#141414]" : "text-(--mx-muted) hover:text-(--mx-text)"}`}
                >
                  {text}
                </button>
              ))}
            </div>
          </Panel>
        )}

        {step === 6 && (
          <Panel title="A quick look around" note={`${tour + 1} of ${TOUR.length}`}>
            <div key={tour} className="mt-6 flex animate-[mxFadeUp_.3s_ease-out] gap-5">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-[#d4a030]/60 text-(--mx-gold-text)">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={TOUR[tour].d} />
                </svg>
              </span>
              <div>
                <p className="font-[family-name:var(--font-poppins)] text-[20px] font-medium text-(--mx-text)">{TOUR[tour].title}</p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-(--mx-soft)">{TOUR[tour].body}</p>
              </div>
            </div>
            <div className="mt-6 flex items-center gap-2" aria-label="Tour cards">
              {TOUR.map((t, i) => (
                <button
                  key={t.title}
                  type="button"
                  aria-label={t.title}
                  aria-current={i === tour}
                  onClick={() => setTour(i)}
                  className={`h-2 rounded-full transition-all ${i === tour ? "w-6 bg-(--mx-gold)" : "w-2 bg-(--mx-line-strong) hover:bg-(--mx-muted)"}`}
                />
              ))}
            </div>
          </Panel>
        )}

        {step === LAST && (
          <Panel>
            <h2 className="font-[family-name:var(--font-poppins)] text-[28px] font-medium leading-tight tracking-tight">
              You’re all <em className="font-[family-name:var(--font-lora)] font-normal text-(--mx-gold-text)">set.</em>
            </h2>
            <p className="mt-3 text-[15.5px] text-(--mx-soft)">
              Your profile is {progress.percent}% complete.
              {f.on_wall && " George will look at your wall request; you’ll appear there once he approves."}
            </p>
            {progress.missing.length > 0 && (
              <div className="mt-5 rounded-[6px] border border-(--mx-line) p-4">
                <p className="text-[13.5px] text-(--mx-muted)">Still to add, any time in Settings:</p>
                <ul className="mt-2 grid gap-1 text-[14.5px] text-(--mx-text)">
                  {progress.missing.map((m) => (
                    <li key={m}>· {m}</li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>
        )}
      </div>

      {err && (
        <p role="alert" className="mt-4 text-[14px] text-(--mx-error)">
          {err}
        </p>
      )}

      {/* Back · Skip · Next */}
      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
        {step === LAST ? (
          <button type="button" onClick={() => void finish()} disabled={busy} className="evp__btn group">
            {busy ? "One moment…" : "Go to the members area"}
            {!busy && <ForwardArrow />}
          </button>
        ) : step === 6 && tour < TOUR.length - 1 ? (
          <button type="button" onClick={() => setTour(tour + 1)} className="evp__btn group">
            Next: {TOUR[tour + 1].title}
            <ForwardArrow />
          </button>
        ) : (
          <button type="button" onClick={() => void next()} disabled={busy || photoBusy !== null} className="evp__btn group">
            {busy ? "Saving…" : step === 0 ? "Let’s go" : "Next"}
            {!busy && <ForwardArrow />}
          </button>
        )}
        {step > 0 && step < LAST && (
          <button type="button" onClick={() => (step === 6 && tour > 0 ? setTour(tour - 1) : go(step - 1))} disabled={busy} className="text-[14.5px] text-(--mx-muted) hover:text-(--mx-text)">
            Back
          </button>
        )}
        {SAVES[step] && (
          <button type="button" onClick={() => go(step + 1)} disabled={busy} className="ml-auto text-[14.5px] text-(--mx-muted) underline-offset-4 hover:text-(--mx-text) hover:underline">
            Skip this step
          </button>
        )}
      </div>
    </div>
  );
}

function Panel({ title, note, children }: { title?: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[8px] rounded-bl-none border border-(--mx-line) bg-(--mx-panel) p-6 sm:p-8">
      {title && <h2 className="font-[family-name:var(--font-poppins)] text-[22px] font-medium text-(--mx-text)">{title}</h2>}
      {note && <p className="mt-1.5 text-[14.5px] text-(--mx-muted)">{note}</p>}
      {children}
    </div>
  );
}

function PhotoPick({ title, note, round, url, name, busy, error, onPick }: { title: string; note: string; round?: boolean; url: string; name: string; busy: boolean; error: string | null; onPick: () => void }) {
  return (
    <div className="flex flex-col items-center text-center">
      <button
        type="button"
        onClick={onPick}
        disabled={busy}
        aria-label={url ? `Change your ${title.toLowerCase()}` : `Add a ${title.toLowerCase()}`}
        className={`group relative overflow-hidden ${round ? "h-32 w-32 rounded-full ring-2 ring-[#d4a030] ring-offset-4 ring-offset-(--mx-panel)" : "h-40 w-32 rounded-[4px] ring-1 ring-[#d4a030]/50"}`}
      >
        {round ? (
          <Avatar url={url} name={name} size={128} />
        ) : url ? (
          // eslint-disable-next-line @next/next/no-img-element -- member portrait from Supabase storage
          <img src={url} alt="" className="h-full w-full object-cover grayscale" />
        ) : (
          <span className="grid h-full w-full place-items-center bg-[#2a2420] font-[family-name:var(--font-lora)] text-3xl italic text-white/50">{(name.trim()[0] ?? "?").toUpperCase()}</span>
        )}
        <span className="absolute inset-0 grid place-items-center bg-black/55 text-[12px] font-medium uppercase tracking-[0.14em] text-white opacity-0 transition-opacity group-hover:opacity-100">
          {busy ? "…" : url ? "Change" : "Add"}
        </span>
      </button>
      <p className="mt-4 text-[15px] font-medium text-(--mx-text)">{title}</p>
      <p className="mt-1 text-[13px] text-(--mx-muted)">{note}</p>
      <button type="button" onClick={onPick} disabled={busy} className="mt-2 text-[14px] font-medium text-(--mx-gold-text) disabled:opacity-50">
        {busy ? "Saving…" : url ? "Choose a new one" : "Choose a photo"}
      </button>
      {error && <p className="mt-1.5 text-[13px] text-(--mx-error)">{error}</p>}
    </div>
  );
}
