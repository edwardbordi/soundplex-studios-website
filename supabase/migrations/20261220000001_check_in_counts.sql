-- Live "Who's here" (Ed, 2026-12-20): how many members are in each room right now, counting
-- the ones who chose NOT to be shown too (they appear as "1 member", never by name).
--
-- public.check_ins already exists (20261028000001_members.sql): one row per member, lapsing on
-- its own (4 h here, 1 h on the way), on the realtime publication. Its select policy only returns
-- visible members (show_me) plus your own row, which is right for names and faces, but it means a
-- browser can't count the hidden ones. This function returns ONLY the numbers per room, never who,
-- and only to an active member.
--
-- Safe to run more than once.

create or replace function public.presence_counts()
returns table (room text, here integer, on_way integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c.room,
         count(*) filter (where c.kind = 'here')::integer   as here,
         count(*) filter (where c.kind = 'on_way')::integer as on_way
  from public.check_ins c
  join public.members m on m.id = c.member_id and m.status = 'active'
  where c.expires_at > now()
    and public.is_active_member()
  group by c.room;
$$;

revoke all on function public.presence_counts() from public;
grant execute on function public.presence_counts() to authenticated;
