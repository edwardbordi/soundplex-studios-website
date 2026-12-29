-- Members: star the people you work with, then filter the directory to "My people" (Ed, 2026-12-28).
-- Run once in Supabase → SQL Editor (soundplex-members). Safe to re-run.
--
--  • Private: only you see who you starred. The person you star is never told.
--  • Active members only; you can't star yourself.

create table if not exists public.member_favorites (
  member_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  fav_id uuid not null references public.members(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (member_id, fav_id),
  check (member_id <> fav_id)
);

alter table public.member_favorites enable row level security;
revoke all on public.member_favorites from anon, authenticated;
grant select, insert, delete on public.member_favorites to authenticated;
grant all on public.member_favorites to service_role;

drop policy if exists member_favorites_select_own on public.member_favorites;
create policy member_favorites_select_own on public.member_favorites for select to authenticated
  using (member_id = auth.uid());

drop policy if exists member_favorites_insert_own on public.member_favorites;
create policy member_favorites_insert_own on public.member_favorites for insert to authenticated
  with check (member_id = auth.uid() and public.is_active_member());

drop policy if exists member_favorites_delete_own on public.member_favorites;
create policy member_favorites_delete_own on public.member_favorites for delete to authenticated
  using (member_id = auth.uid());
