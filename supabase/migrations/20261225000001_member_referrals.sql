-- Members: referrals between members (Ed, 2026-12-25).
-- Run once in Supabase → SQL Editor (soundplex-members). Safe to re-run.
--
--  • referral_settings  each member's choices: taking part (all / receive only / give only / off),
--                       their referral terms (no fee, flat fee, percentage, or their own words),
--                       who sees a deal value by default, and the members-only Top connectors list.
--  • referrals          one per referral: giver → receiver, about a prospect (a client, or someone
--                       to meet). Steps: made → connected → talking → closed / not a fit, then the
--                       fee marked paid (optional). The receiver's terms are saved with it as they
--                       were when it was sent.
--  • referral_notices   the in-app updates each side gets (sent, connected, closed with the terms…).
--  • referral_asks      the Asks board: "Looking for a videographer for a March shoot."
--
-- Privacy (Ed: "private based on their settings to members and never shown publicly"):
--  • Nothing here is ever read by the public site.
--  • A referral is readable ONLY by its giver and receiver, and only through my_referrals(), which
--    hides the deal value from the giver unless the receiver chose to share it.
--  • A member's terms are shown only to members they can receive referrals from.
--  • SoundPlex (Studio, with the service-role key) sees totals; the detail stays in the database
--    for a report if George ever asks for one.
-- Nobody writes referrals or notices directly: everything goes through the functions below.

-- ── Settings ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.referral_settings (
  member_id uuid primary key default auth.uid() references public.members(id) on delete cascade,
  mode text not null default 'all' check (mode in ('all', 'receive', 'give', 'off')),
  terms_kind text not null default 'unset' check (terms_kind in ('unset', 'free', 'flat', 'percent', 'custom')),
  terms_amount numeric(12, 2) check (terms_amount is null or terms_amount >= 0),
  terms_note text check (terms_note is null or char_length(terms_note) <= 300),
  value_default text not null default 'private' check (value_default in ('private', 'shared', 'totals')),
  leaderboard boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.referral_settings enable row level security;
revoke all on public.referral_settings from anon, authenticated;
grant select, insert, update on public.referral_settings to authenticated;
grant all on public.referral_settings to service_role;

drop policy if exists referral_settings_own on public.referral_settings;
create policy referral_settings_own on public.referral_settings for all to authenticated
  using (member_id = auth.uid())
  with check (member_id = auth.uid() and public.is_active_member());

-- ── Asks board ───────────────────────────────────────────────────────────────────────────
create table if not exists public.referral_asks (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 3 and 300),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists referral_asks_open on public.referral_asks (created_at desc) where closed_at is null;
alter table public.referral_asks enable row level security;
revoke all on public.referral_asks from anon, authenticated;
grant select, insert, update, delete on public.referral_asks to authenticated;
grant all on public.referral_asks to service_role;

drop policy if exists referral_asks_select on public.referral_asks;
create policy referral_asks_select on public.referral_asks for select to authenticated
  using (public.is_active_member());
drop policy if exists referral_asks_write_own on public.referral_asks;
create policy referral_asks_write_own on public.referral_asks for all to authenticated
  using (member_id = auth.uid())
  with check (member_id = auth.uid() and public.is_active_member());

-- ── Referrals ────────────────────────────────────────────────────────────────────────────
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'client' check (kind in ('client', 'intro')),
  giver_id uuid not null references public.members(id) on delete cascade,
  receiver_id uuid not null references public.members(id) on delete cascade,
  ask_id uuid references public.referral_asks(id) on delete set null,
  prospect_name text not null check (char_length(btrim(prospect_name)) between 1 and 120),
  prospect_contact text check (prospect_contact is null or char_length(prospect_contact) <= 200),
  prospect_consent boolean not null default false,
  note text check (note is null or char_length(note) <= 1000),
  -- The receiver's terms as they were when it was sent (their later changes don't touch it).
  terms text,
  stage text not null default 'made' check (stage in ('made', 'connected', 'talking', 'closed', 'not_fit')),
  value_cents bigint check (value_cents is null or value_cents >= 0),
  value_visibility text not null default 'private' check (value_visibility in ('private', 'shared', 'totals')),
  fee_paid_at timestamptz,
  thanks_note text check (thanks_note is null or char_length(thanks_note) <= 500),
  thanked_at timestamptz,
  created_at timestamptz not null default now(),
  connected_at timestamptz,
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  nudged_at timestamptz,
  constraint referrals_not_self check (giver_id <> receiver_id)
);
create index if not exists referrals_giver on public.referrals (giver_id, created_at desc);
create index if not exists referrals_receiver on public.referrals (receiver_id, created_at desc);
alter table public.referrals enable row level security;
revoke all on public.referrals from anon, authenticated;
grant all on public.referrals to service_role;
-- No policies and no grants for members: they read through my_referrals() only.

create table if not exists public.referral_notices (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  referral_id uuid references public.referrals(id) on delete cascade,
  kind text not null,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists referral_notices_member on public.referral_notices (member_id, created_at desc);
alter table public.referral_notices enable row level security;
revoke all on public.referral_notices from anon, authenticated;
grant select on public.referral_notices to authenticated;
grant all on public.referral_notices to service_role;

drop policy if exists referral_notices_own on public.referral_notices;
create policy referral_notices_own on public.referral_notices for select to authenticated
  using (member_id = auth.uid());

-- ── Helpers ──────────────────────────────────────────────────────────────────────────────
create or replace function public.referral_mode(m uuid)
returns text language sql security definer set search_path = public stable as $$
  select coalesce((select s.mode from public.referral_settings s where s.member_id = m), 'all');
$$;

create or replace function public.referral_blocked(a uuid, b uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.message_prefs p
    where p.rule = 'block' and ((p.owner_id = a and p.member_id = b) or (p.owner_id = b and p.member_id = a))
  );
$$;

-- 500 → "500", 1500 → "1,500", 12.5 → "12.50".
create or replace function public.referral_amount(x numeric)
returns text language sql immutable set search_path = public as $$
  select case when coalesce(x, 0) = trunc(coalesce(x, 0)) then to_char(coalesce(x, 0), 'FM999,999,990') else to_char(x, 'FM999,999,990.00') end;
$$;

-- A member's terms in plain words, or null when they haven't set any.
create or replace function public.referral_terms_text(m uuid)
returns text language sql security definer set search_path = public stable as $$
  select case s.terms_kind
    when 'free' then 'No referral fee. Referrals are goodwill.' || coalesce(' ' || nullif(btrim(s.terms_note), ''), '')
    when 'flat' then 'A flat $' || public.referral_amount(s.terms_amount) || ' referral fee on every referral that closes.'
      || coalesce(' ' || nullif(btrim(s.terms_note), ''), '')
    when 'percent' then 'A ' || public.referral_amount(s.terms_amount) || '% referral fee on referrals that close.'
      || coalesce(' ' || nullif(btrim(s.terms_note), ''), '')
    when 'custom' then nullif(btrim(s.terms_note), '')
    else null
  end
  from public.referral_settings s where s.member_id = m;
$$;

create or replace function public.referral_first(m uuid)
returns text language sql security definer set search_path = public stable as $$
  select coalesce(nullif(btrim(first_name), ''), 'A member') from public.members where id = m;
$$;

-- Each kind of update once per referral, per member (see 20261225000002).
create or replace function public.referral_notify(who uuid, ref uuid, k text, msg text)
returns void language sql security definer set search_path = public as $$
  insert into public.referral_notices (member_id, referral_id, kind, body)
  select who, ref, k, msg
  where not exists (
    select 1 from public.referral_notices n where n.member_id = who and n.referral_id = ref and n.kind = k
  );
$$;

-- ── Reading ──────────────────────────────────────────────────────────────────────────────
-- Members I can send a referral to, with their terms (only those who take referrals, and no blocks).
-- Empty when I've set myself to "receive only" or "off".
create or replace function public.referral_targets()
returns table (id uuid, first_name text, last_name text, photo_url text, role text, business text, offers text, looking text, terms text)
language sql security definer set search_path = public stable as $$
  select m.id, m.first_name, m.last_name, m.photo_url, m.role, m.business, m.offers, m.looking, public.referral_terms_text(m.id)
  from public.members m
  where auth.uid() is not null and public.is_active_member()
    and public.referral_mode(auth.uid()) in ('all', 'give')
    and m.status = 'active' and m.id <> auth.uid()
    and public.referral_mode(m.id) in ('all', 'receive')
    and not public.referral_blocked(auth.uid(), m.id)
  order by m.first_name, m.last_name;
$$;

-- My referrals, given and received, newest first. The deal value shows to the giver only when the
-- receiver shared it.
create or replace function public.my_referrals()
returns table (
  id uuid, kind text, direction text, other_id uuid, other_first text, other_last text, other_photo text,
  prospect_name text, prospect_contact text, prospect_consent boolean, note text, terms text, stage text,
  value_cents bigint, value_visibility text, fee_paid_at timestamptz, thanks_note text, thanked_at timestamptz,
  created_at timestamptz, connected_at timestamptz, closed_at timestamptz, updated_at timestamptz, ask_body text
) language sql security definer set search_path = public stable as $$
  select r.id, r.kind,
    case when r.giver_id = auth.uid() then 'given' else 'received' end,
    o.id, o.first_name, o.last_name, o.photo_url,
    r.prospect_name, r.prospect_contact, r.prospect_consent, r.note, r.terms, r.stage,
    case when r.receiver_id = auth.uid() or r.value_visibility in ('shared', 'totals') then r.value_cents end,
    r.value_visibility, r.fee_paid_at, r.thanks_note, r.thanked_at,
    r.created_at, r.connected_at, r.closed_at, r.updated_at, a.body
  from public.referrals r
  join public.members o on o.id = case when r.giver_id = auth.uid() then r.receiver_id else r.giver_id end
  left join public.referral_asks a on a.id = r.ask_id
  where auth.uid() in (r.giver_id, r.receiver_id) and public.is_active_member()
  order by r.updated_at desc;
$$;

-- The members-only Top connectors list: only members who switched it on.
create or replace function public.top_connectors()
returns table (id uuid, first_name text, last_name text, photo_url text, given int, closed int)
language sql security definer set search_path = public stable as $$
  select m.id, m.first_name, m.last_name, m.photo_url,
    count(r.id)::int, count(r.id) filter (where r.stage = 'closed')::int
  from public.members m
  join public.referral_settings s on s.member_id = m.id and s.leaderboard
  join public.referrals r on r.giver_id = m.id
  where public.is_active_member() and m.status = 'active'
  group by m.id
  order by 6 desc, 5 desc, m.first_name
  limit 10;
$$;

-- ── Writing (the only way in) ────────────────────────────────────────────────────────────
create or replace function public.make_referral(
  receiver uuid, ref_kind text, prospect text, contact text, consent boolean, ref_note text, ask uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  rid uuid;
begin
  if me is null or not public.is_active_member() then raise exception 'not an active member'; end if;
  if receiver = me then raise exception 'not yourself'; end if;
  if public.referral_mode(me) not in ('all', 'give') then raise exception 'you are not giving referrals'; end if;
  if not exists (select 1 from public.members where id = receiver and status = 'active') or public.referral_mode(receiver) not in ('all', 'receive') then
    raise exception 'not taking referrals';
  end if;
  if public.referral_blocked(me, receiver) then raise exception 'not taking referrals'; end if;
  if ref_kind not in ('client', 'intro') then raise exception 'bad kind'; end if;
  if ref_kind = 'client' and not coalesce(consent, false) then raise exception 'needs consent'; end if;
  insert into public.referrals (kind, giver_id, receiver_id, ask_id, prospect_name, prospect_contact, prospect_consent, note, terms, value_visibility)
  values (
    ref_kind, me, receiver, ask, left(btrim(prospect), 120), nullif(left(btrim(coalesce(contact, '')), 200), ''), coalesce(consent, false),
    nullif(left(btrim(coalesce(ref_note, '')), 1000), ''), public.referral_terms_text(receiver),
    coalesce((select value_default from public.referral_settings where member_id = receiver), 'private')
  ) returning id into rid;
  perform public.referral_notify(receiver, rid, 'made',
    public.referral_first(me) || case when ref_kind = 'intro' then ' introduced you to ' else ' sent you a referral: ' end || left(btrim(prospect), 120) || '.');
  return rid;
end $$;

-- The receiver moves a referral along. Each real change tells the giver.
create or replace function public.set_referral_stage(ref uuid, new_stage text)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  r public.referrals;
  who text;
begin
  if me is null or not public.is_active_member() then raise exception 'not an active member'; end if;
  select * into r from public.referrals where id = ref;
  if r.id is null or r.receiver_id <> me then raise exception 'not your referral'; end if;
  if new_stage not in ('made', 'connected', 'talking', 'closed', 'not_fit') then raise exception 'bad stage'; end if;
  if new_stage = r.stage then return; end if;
  update public.referrals set
    stage = new_stage,
    connected_at = case when new_stage in ('connected', 'talking', 'closed', 'not_fit') then coalesce(connected_at, now()) else null end,
    closed_at = case when new_stage = 'closed' then coalesce(closed_at, now()) else null end,
    fee_paid_at = case when new_stage = 'closed' then fee_paid_at else null end,
    updated_at = now()
  where id = ref;
  who := public.referral_first(me);
  if new_stage = 'connected' then
    perform public.referral_notify(r.giver_id, ref, 'connected', who || ' connected with ' || r.prospect_name || '.');
  elsif new_stage = 'talking' then
    perform public.referral_notify(r.giver_id, ref, 'talking', who || ' is talking with ' || r.prospect_name || '.');
  elsif new_stage = 'not_fit' then
    perform public.referral_notify(r.giver_id, ref, 'not_fit', who || ' and ' || r.prospect_name || ' weren''t a fit this time. Thanks for thinking of them.');
  elsif new_stage = 'closed' then
    perform public.referral_notify(r.giver_id, ref, 'closed',
      'Your referral to ' || who || ' closed: ' || r.prospect_name || '.' || coalesce(' Their terms: ' || r.terms, ''));
    perform public.referral_notify(me, ref, 'closed_self',
      'Your referral from ' || public.referral_first(r.giver_id) || ' closed: ' || r.prospect_name || '.'
      || coalesce(' Your terms: ' || r.terms, ' Send them a thank-you.'));
  end if;
end $$;

-- The receiver records the deal value, and who may see it.
create or replace function public.set_referral_value(ref uuid, cents bigint, vis text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_active_member() then raise exception 'not an active member'; end if;
  if vis not in ('private', 'shared', 'totals') then raise exception 'bad visibility'; end if;
  update public.referrals set value_cents = case when cents is null or cents < 0 then null else cents end, value_visibility = vis, updated_at = now()
  where id = ref and receiver_id = auth.uid();
  if not found then raise exception 'not your referral'; end if;
end $$;

-- The receiver marks the referral fee paid (or not, as an undo). Tells the giver when paid.
create or replace function public.mark_referral_fee_paid(ref uuid, paid boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  r public.referrals;
begin
  if auth.uid() is null or not public.is_active_member() then raise exception 'not an active member'; end if;
  select * into r from public.referrals where id = ref and receiver_id = auth.uid();
  if r.id is null then raise exception 'not your referral'; end if;
  if r.stage <> 'closed' then raise exception 'not closed'; end if;
  update public.referrals set fee_paid_at = case when paid then coalesce(fee_paid_at, now()) end, updated_at = now() where id = ref;
  if paid and r.fee_paid_at is null then
    perform public.referral_notify(r.giver_id, ref, 'paid', public.referral_first(auth.uid()) || ' marked the referral fee for ' || r.prospect_name || ' as paid.');
  end if;
end $$;

-- The receiver says thank you.
create or replace function public.thank_referral(ref uuid, msg text)
returns void language plpgsql security definer set search_path = public as $$
declare
  r public.referrals;
begin
  if auth.uid() is null or not public.is_active_member() then raise exception 'not an active member'; end if;
  select * into r from public.referrals where id = ref and receiver_id = auth.uid();
  if r.id is null then raise exception 'not your referral'; end if;
  update public.referrals set thanks_note = nullif(left(btrim(coalesce(msg, '')), 500), ''), thanked_at = now(), updated_at = now() where id = ref;
  perform public.referral_notify(r.giver_id, ref, 'thanks',
    public.referral_first(auth.uid()) || ' says thank you for ' || r.prospect_name || '.' || coalesce(' "' || nullif(left(btrim(coalesce(msg, '')), 500), '') || '"', ''));
end $$;

-- Reminders: anything sent to me 3+ days ago that I haven't marked Connected gets one nudge.
create or replace function public.refresh_referral_nudges()
returns int language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
begin
  if auth.uid() is null or not public.is_active_member() then return 0; end if;
  for r in
    select * from public.referrals
    where receiver_id = auth.uid() and stage = 'made' and nudged_at is null and created_at < now() - interval '3 days'
  loop
    update public.referrals set nudged_at = now() where id = r.id;
    perform public.referral_notify(auth.uid(), r.id, 'nudge',
      'Reminder: ' || public.referral_first(r.giver_id) || ' sent you ' || r.prospect_name || ' a few days ago. Mark it Connected once you''ve reached out.');
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.mark_referral_notices_read()
returns void language sql security definer set search_path = public as $$
  update public.referral_notices set read_at = now() where member_id = auth.uid() and read_at is null;
$$;

revoke all on function
  public.referral_mode(uuid), public.referral_blocked(uuid, uuid), public.referral_amount(numeric), public.referral_terms_text(uuid), public.referral_first(uuid),
  public.referral_notify(uuid, uuid, text, text), public.referral_targets(), public.my_referrals(), public.top_connectors(),
  public.make_referral(uuid, text, text, text, boolean, text, uuid), public.set_referral_stage(uuid, text),
  public.set_referral_value(uuid, bigint, text), public.mark_referral_fee_paid(uuid, boolean), public.thank_referral(uuid, text),
  public.refresh_referral_nudges(), public.mark_referral_notices_read()
from public, anon, authenticated;
grant execute on function
  public.referral_targets(), public.my_referrals(), public.top_connectors(),
  public.make_referral(uuid, text, text, text, boolean, text, uuid), public.set_referral_stage(uuid, text),
  public.set_referral_value(uuid, bigint, text), public.mark_referral_fee_paid(uuid, boolean), public.thank_referral(uuid, text),
  public.refresh_referral_nudges(), public.mark_referral_notices_read()
to authenticated;
