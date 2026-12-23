-- Members: like or love a message instead of replying (Ed, 2026-12-22).
-- Run once in Supabase → SQL Editor (soundplex-members). Safe to re-run.
--
--  • One reaction per person per message: 'like' or 'love'. Choosing the other one swaps it;
--    choosing the same one again takes it off.
--  • Only on the OTHER person's messages, in your own conversation, while you're an active member.
--  • Read like messages: only the two people in the conversation see them (RLS).
--  • Written only through react_message() (no direct inserts), like send_message().

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  kind text not null check (kind in ('like', 'love')),
  created_at timestamptz not null default now(),
  primary key (message_id, member_id)
);

alter table public.message_reactions enable row level security;
revoke all on public.message_reactions from anon, authenticated;
grant select on public.message_reactions to authenticated;
grant all on public.message_reactions to service_role;

drop policy if exists message_reactions_select_own on public.message_reactions;
create policy message_reactions_select_own on public.message_reactions for select to authenticated
  using (exists (
    select 1 from public.messages m join public.conversations c on c.id = m.conversation_id
    where m.id = message_id and auth.uid() in (c.member_a, c.member_b)
  ));

-- React to a message: kind 'like' or 'love', or null to take your reaction off. Returns the kind now set.
create or replace function public.react_message(msg uuid, kind text)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  m public.messages;
  c public.conversations;
begin
  if me is null or not public.is_active_member() then raise exception 'not an active member'; end if;
  if kind is not null and kind not in ('like', 'love') then raise exception 'unknown reaction'; end if;
  select * into m from public.messages where id = msg;
  if m.id is null then raise exception 'no such message'; end if;
  select * into c from public.conversations where id = m.conversation_id;
  if me not in (c.member_a, c.member_b) then raise exception 'not your conversation'; end if;
  if m.sender_id = me then raise exception 'not on your own message'; end if;
  if kind is null then
    delete from public.message_reactions where message_id = msg and member_id = me;
    return null;
  end if;
  insert into public.message_reactions (message_id, member_id, kind) values (msg, me, kind)
    on conflict (message_id, member_id) do update set kind = excluded.kind, created_at = now();
  return kind;
end $$;

revoke all on function public.react_message(uuid, text) from public, anon;
grant execute on function public.react_message(uuid, text) to authenticated;

-- Live: a reaction shows up in the open conversation without a refresh (RLS still applies).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'message_reactions') then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
end $$;
