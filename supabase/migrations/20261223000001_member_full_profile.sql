-- Members: a full profile (Ed, 2026-12-22, borrowed from the Realiiz partner area).
-- Run once in Supabase → SQL Editor (soundplex-members). Safe to re-run.
--
--  • members.services      up to 12 short tags ("Mixing", "Podcast editing"): on the card, and the
--                          Members filter's "Services" group. Each tag 1–40 characters.
--  • members.about         a longer write-up about them / their business, on their profile page.
--  • members.website       their website (its own field; the card shows it as a globe icon).
--  • members.featured_url  one piece of their work (a YouTube or Vimeo video, a SoundCloud track,
--                          a reel, a portfolio): played on their profile page where possible.
-- Members only, like phone and contact email: never on the public Connection Wall (the wall
-- selects its columns one by one and leaves these out).

alter table public.members add column if not exists services text[] not null default '{}';
alter table public.members add column if not exists about text;
alter table public.members add column if not exists website text;
alter table public.members add column if not exists featured_url text;

alter table public.members drop constraint if exists members_services_max;
alter table public.members add constraint members_services_max check (cardinality(services) <= 12);
alter table public.members drop constraint if exists members_about_len;
alter table public.members add constraint members_about_len check (about is null or char_length(about) <= 2000);
alter table public.members drop constraint if exists members_website_len;
alter table public.members add constraint members_website_len check (website is null or char_length(website) <= 200);
alter table public.members drop constraint if exists members_featured_url_len;
alter table public.members add constraint members_featured_url_len check (featured_url is null or char_length(featured_url) <= 300);

-- Members may edit their own (the same column-by-column grant as the other profile fields).
grant update (services, about, website, featured_url) on public.members to authenticated;
