/**
 * The members' Supabase project (soundplex-members), read lazily so the build needs none of it.
 * Not configured (no keys yet) → the site keeps the demo "preview" login, and Studio's Members
 * screen says what's missing. See .env.example → "Members (SoundPlex)".
 */
export const membersUrl = () => process.env.NEXT_PUBLIC_MEMBERS_SUPABASE_URL ?? "";
export const membersAnonKey = () => process.env.NEXT_PUBLIC_MEMBERS_SUPABASE_ANON_KEY ?? "";

/** True when the browser + server can talk to the members project. */
export const membersConfigured = () => !!(membersUrl() && membersAnonKey());

/** The profile row (public.members), as the app uses it. */
export type MemberRow = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  /** Their business ("Tap It Anywhere"); shown with the role on their member card. */
  business?: string;
  bio: string;
  offers: string;
  looking: string;
  photo_url: string | null;
  portrait_url: string | null;
  /** Members-only contact details (never on the public wall). */
  phone: string | null;
  contact_email: string | null;
  /** Who can message them in the app (Settings → Privacy). */
  messages_from: "everyone" | "allowed" | "nobody";
  socials: string[];
  show_me: boolean;
  /** The member's own request/consent to be on the public wall. */
  on_wall: boolean;
  /** George's decision on that request (server only): null = waiting. On the wall = on_wall + 'approved'. */
  wall_review?: "approved" | "declined" | null;
  /** George's place for them on the public wall (server only): 1 = first, null = not placed yet. */
  wall_order?: number | null;
  /** When they finished the welcome wizard (/members/start); null = not yet. */
  onboarded_at?: string | null;
  status: "active" | "paused";
  invited_by: string | null;
  created_at: string;
  updated_at: string;
};

/** Where the emailed sign-in / invite link lands (it finishes the sign-in, then moves on). */
export const AUTH_LANDING = "/members/welcome";
