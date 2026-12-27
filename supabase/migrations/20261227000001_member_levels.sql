-- Member levels and badges (Ed, 2026-12-27). Run once in Supabase → SQL Editor (soundplex-members).
-- Safe to re-run. RUN THIS BEFORE DEPLOYING the matching site change.
--
--  • member_levels             George's levels (Founding member, Plex Collective, Referral member…),
--                              edited in Studio → Members → Levels: name, badge color + icon, how it
--                              renews, and its fees. Order = which badge shows first.
--                              Members can read a level's name, color, icon, renewal and order (for
--                              the badges), NEVER its fees: those columns are server only.
--  • member_level_assignments  which member holds which level (one member can hold several), since
--                              when, and when it renews (null = permanent). George sets these in
--                              Studio; members can read them (to draw each other's badges) but
--                              never write them.

create table if not exists public.member_levels (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  color           text not null default 'gold',
  icon            text not null default 'star',
  renewal         text not null default 'yearly',
  membership_fee  numeric(10, 2),
  booking_discount numeric(5, 2),
  ticket_discount numeric(5, 2),
  fee_notes       text not null default '',
  position        integer not null default 0,
  created_at      timestamptz not null default now()
);
alter table public.member_levels drop constraint if exists member_levels_name_len;
alter table public.member_levels add constraint member_levels_name_len check (char_length(name) between 1 and 40);
alter table public.member_levels drop constraint if exists member_levels_renewal;
alter table public.member_levels add constraint member_levels_renewal check (renewal in ('permanent', 'monthly', 'yearly'));
alter table public.member_levels drop constraint if exists member_levels_discount;
alter table public.member_levels add constraint member_levels_discount check (ticket_discount is null or (ticket_discount >= 0 and ticket_discount <= 100));
-- Room booking: a percent off each room's standard rate (Ed, 2026-12-27: rates differ by room),
-- in place of the first draft's single dollar rate.
alter table public.member_levels add column if not exists booking_discount numeric(5, 2);
alter table public.member_levels drop column if exists booking_rate;
alter table public.member_levels drop constraint if exists member_levels_booking_discount;
alter table public.member_levels add constraint member_levels_booking_discount check (booking_discount is null or (booking_discount >= 0 and booking_discount <= 100));
alter table public.member_levels drop constraint if exists member_levels_notes_len;
alter table public.member_levels add constraint member_levels_notes_len check (char_length(fee_notes) <= 500);

create table if not exists public.member_level_assignments (
  member_id  uuid not null references public.members (id) on delete cascade,
  level_id   uuid not null references public.member_levels (id) on delete restrict,
  since      date not null default current_date,
  renews_on  date,
  primary key (member_id, level_id)
);

alter table public.member_levels enable row level security;
alter table public.member_level_assignments enable row level security;

drop policy if exists "active members read levels" on public.member_levels;
create policy "active members read levels" on public.member_levels
  for select to authenticated using (public.is_active_member());
drop policy if exists "active members read level assignments" on public.member_level_assignments;
create policy "active members read level assignments" on public.member_level_assignments
  for select to authenticated using (public.is_active_member());

-- Column grants: badges only. Fees stay with the service role (Studio).
revoke all on public.member_levels, public.member_level_assignments from anon, authenticated;
grant select (id, name, color, icon, renewal, position) on public.member_levels to authenticated;
grant select (member_id, level_id, since) on public.member_level_assignments to authenticated;
grant all on public.member_levels, public.member_level_assignments to service_role;

-- An imported list can carry levels ("Founding member; Plex Collective"): given when they're invited.
alter table public.member_roster add column if not exists levels text not null default '';

-- The three starting levels, only when there are none yet.
insert into public.member_levels (name, color, icon, renewal, position)
select * from (values
  ('Founding member', 'gold', 'crown', 'permanent', 0),
  ('Plex Collective', 'violet', 'users', 'yearly', 1),
  ('Referral member', 'teal', 'link', 'yearly', 2)
) as v(name, color, icon, renewal, position)
where not exists (select 1 from public.member_levels);
