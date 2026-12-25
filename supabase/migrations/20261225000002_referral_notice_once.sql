-- Members referrals: each kind of update is sent once per referral, per member (Ed, 2026-12-25).
-- Moving a referral off Closed and back again used to send the "closed" update twice.
-- Run once in Supabase → SQL Editor (soundplex-members). Safe to re-run.

create or replace function public.referral_notify(who uuid, ref uuid, k text, msg text)
returns void language sql security definer set search_path = public as $$
  insert into public.referral_notices (member_id, referral_id, kind, body)
  select who, ref, k, msg
  where not exists (
    select 1 from public.referral_notices n where n.member_id = who and n.referral_id = ref and n.kind = k
  );
$$;
revoke all on function public.referral_notify(uuid, uuid, text, text) from public, anon, authenticated;
