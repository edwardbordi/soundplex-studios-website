-- Visit history for George (Ed, 2026-12-20): every check-in, kept after the member leaves.
--
-- public.check_ins holds where each member is RIGHT NOW (one row each, replaced as they move,
-- deleted when they check out, lapsing by expires_at). This log keeps one row per stay: a room,
-- when it started and when it ended. It's filled by a trigger on check_ins, so nothing in the
-- site writes to it directly, and members can't read it at all: only the server (Studio, with the
-- service-role key) reads it, for the "Who's here" page and each member's visits.
--
-- Ended stays: ended_at is when they checked out or moved. A stay that simply lapsed (nobody
-- checked out) has ended_at null and expires_at in the past; read it as ending at expires_at.
--
-- Safe to run more than once.

create table if not exists public.check_in_log (
  id          bigint generated always as identity primary key,
  member_id   uuid not null references public.members (id) on delete cascade,
  room        text not null,
  kind        text not null,
  started_at  timestamptz not null default now(),
  expires_at  timestamptz,
  ended_at    timestamptz
);

create index if not exists check_in_log_member_idx on public.check_in_log (member_id, started_at desc);
create index if not exists check_in_log_started_idx on public.check_in_log (started_at desc);

alter table public.check_in_log enable row level security;
-- No policies: browsers (anon, authenticated) can't read or write it. The service role can.
revoke all on public.check_in_log from anon, authenticated;
grant all on public.check_in_log to service_role;

-- Close a member's open stay.
create or replace function public.check_in_log_close(p_member uuid) returns void
language sql security definer set search_path = '' as $$
  update public.check_in_log
     set ended_at = least(now(), coalesce(expires_at, now()))
   where member_id = p_member and ended_at is null;
$$;
revoke all on function public.check_in_log_close(uuid) from public;

create or replace function public.check_in_log_track() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform public.check_in_log_close(old.member_id);
    return old;
  end if;
  if tg_op = 'UPDATE' and new.room = old.room and new.kind = old.kind and old.expires_at > now() then
    -- Same room, same kind, still live (a refresh): just carry the new lapse time. (If the old one
    -- had lapsed, this is a new visit and falls through below.)
    update public.check_in_log set expires_at = new.expires_at
     where member_id = new.member_id and ended_at is null;
    return new;
  end if;
  -- A new stay (checked in, moved, or "on my way" → here): close the old one, open this one.
  perform public.check_in_log_close(new.member_id);
  insert into public.check_in_log (member_id, room, kind, started_at, expires_at)
  values (new.member_id, new.room, new.kind, now(), new.expires_at);
  return new;
end $$;
revoke all on function public.check_in_log_track() from public;

drop trigger if exists check_in_log_track on public.check_ins;
create trigger check_in_log_track
  after insert or update or delete on public.check_ins
  for each row execute function public.check_in_log_track();
