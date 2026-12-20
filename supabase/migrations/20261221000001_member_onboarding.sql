-- Members: the new-member wizard and George's wall approval (Ed, 2026-12-21).
-- Run once in Supabase → SQL Editor (soundplex-members). Safe to re-run.
--
--  • members.onboarded_at  when the member finished (or skipped through) the welcome wizard at
--                          /members/start. Null = they land on the wizard after choosing a password.
--                          The member sets it themselves.
--  • members.wall_review   George's decision on a member's request to be on the public Connection
--                          Wall: null = waiting · 'approved' · 'declined'. SERVER ONLY (Studio, with
--                          the service-role key): members get no grant on it, so nobody approves
--                          themselves. members.on_wall stays the member's own request/consent.
--  • Turning on_wall back ON after a decision (or after switching it off) puts the request back in
--    George's queue; switching it OFF takes them off the wall at once, whatever George decided.
-- A member is on the public wall when: status = 'active' and on_wall and wall_review = 'approved'.

alter table public.members add column if not exists onboarded_at timestamptz;
alter table public.members add column if not exists wall_review text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'members_wall_review_check') then
    alter table public.members add constraint members_wall_review_check check (wall_review is null or wall_review in ('approved', 'declined'));
  end if;
end $$;

-- The member may mark their own wizard done; wall_review gets no grant (server only).
grant update (onboarded_at) on public.members to authenticated;

-- A fresh request (on_wall false → true) always goes back to George.
create or replace function public.members_wall_request() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.on_wall and not coalesce(old.on_wall, false) then
    new.wall_review := null;
  end if;
  return new;
end $$;

drop trigger if exists members_wall_request on public.members;
create trigger members_wall_request before update of on_wall on public.members
  for each row execute function public.members_wall_request();

-- Members who already chose a password before the wizard existed count as onboarded (they never
-- see it). Invited-but-not-set-up members stay null, so they get the wizard.
update public.members m set onboarded_at = m.created_at
  from auth.users u
  where u.id = m.id and m.onboarded_at is null
    and coalesce((u.raw_user_meta_data ->> 'password_set')::boolean, false);
