-- Members referrals: how many referrals each open ask has had (Ed, 2026-12-25).
-- Counts only: no names, no details. Run once in Supabase → SQL Editor (soundplex-members). Safe to re-run.

create or replace function public.ask_answer_counts()
returns table (ask_id uuid, answers int)
language sql security definer set search_path = public stable as $$
  select r.ask_id, count(*)::int
  from public.referrals r
  join public.referral_asks a on a.id = r.ask_id
  where public.is_active_member()
  group by r.ask_id;
$$;
revoke all on function public.ask_answer_counts() from public, anon;
grant execute on function public.ask_answer_counts() to authenticated;
