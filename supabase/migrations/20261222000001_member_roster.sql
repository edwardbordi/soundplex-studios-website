-- Members: a business name, and the "not invited yet" list (Ed, 2026-12-22).
-- Run once in Supabase → SQL Editor (soundplex-members). Safe to re-run.
-- RUN THIS BEFORE DEPLOYING the matching site change (the profile screens read `business`).
--
--  • members.business    the member's business ("Tap It Anywhere"), shown with their role on
--                        their member card. Pre-filled from the import; the member edits it.
--  • member_roster       people imported from a list (CSV) in Studio → Members, waiting to be
--                        invited. No login exists for them yet and no email has gone out. Sending
--                        the invite (one, some or all) creates the login and the members row the
--                        usual way, then stamps invited_at here. SERVER ONLY: RLS on, no policies,
--                        so no browser can read it (Studio uses the service-role key).

alter table public.members add column if not exists business text not null default '';
alter table public.members drop constraint if exists members_business_len;
alter table public.members add constraint members_business_len check (char_length(business) <= 120);
grant update (business) on public.members to authenticated;

create table if not exists public.member_roster (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique,
  first_name  text not null default '',
  last_name   text not null default '',
  phone       text,
  business    text not null default '',
  imported_by text,
  created_at  timestamptz not null default now(),
  invited_at  timestamptz,
  member_id   uuid references public.members (id) on delete set null,
  last_error  text
);

alter table public.member_roster enable row level security;
revoke all on public.member_roster from anon, authenticated;
grant all on public.member_roster to service_role;
