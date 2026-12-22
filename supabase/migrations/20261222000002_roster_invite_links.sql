-- Invite links (Ed, 2026-12-21): for the first round, George sends each person their own link from
-- an email address with a good sending history, instead of the site's invite email (which could
-- land in spam until its sending address is warmed up). Studio → Members → Not invited yet gets
-- "Copy link" per person and for everyone ticked; the site's "Send invite" email stays as it is.
--
--  • invite_token       the link's secret, made the first time someone copies the link, then the
--                       same link every time it's copied, until it expires. Server only: the table
--                       has RLS on and no policies, so no browser can read it.
--  • invite_expires_at  14 days after the link was made. Copying after that makes a new one.
--
-- Opening the link shows a page with one button; the account is made only when the person presses
-- it (so mail scanners that open links can't use it up). Until they've chosen a password, the same
-- link signs them in again; after that it just sends them to sign in.
-- Run once in Supabase → SQL Editor (soundplex-members). Safe to re-run.

alter table public.member_roster add column if not exists invite_token text;
alter table public.member_roster add column if not exists invite_expires_at timestamptz;
create unique index if not exists member_roster_invite_token_key on public.member_roster (invite_token);
