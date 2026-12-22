-- Members: names with capital letters (Ed, 2026-12-21).
-- Run once in Supabase → SQL Editor (soundplex-members). Safe to re-run.
--
-- A name typed all lowercase or ALL CAPS ("john froehlich", "JOHN") is saved as "John Froehlich".
-- A name with any mix of cases is left exactly as typed, so "McDonald", "DeLuca" and "van der Berg"
-- stay as the member wrote them. Done in the database so every place that saves a name (the
-- welcome wizard, Settings, Studio, the import) gets it, and fixes the names already saved.

create or replace function public.nice_name(t text) returns text
language sql immutable set search_path = '' as $$
  select case
    when t is null or btrim(t) = '' then t
    when t = lower(t) or t = upper(t) then initcap(btrim(t))
    else btrim(t)
  end
$$;

create or replace function public.members_nice_names() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.first_name := public.nice_name(new.first_name);
  new.last_name := public.nice_name(new.last_name);
  return new;
end $$;

drop trigger if exists members_nice_names on public.members;
create trigger members_nice_names before insert or update of first_name, last_name on public.members
  for each row execute function public.members_nice_names();

-- The imported list waiting to be invited, if it exists.
do $$
begin
  if to_regclass('public.member_roster') is not null then
    execute 'drop trigger if exists member_roster_nice_names on public.member_roster';
    execute 'create trigger member_roster_nice_names before insert or update of first_name, last_name on public.member_roster for each row execute function public.members_nice_names()';
    execute 'update public.member_roster set first_name = public.nice_name(first_name), last_name = public.nice_name(last_name) where first_name is distinct from public.nice_name(first_name) or last_name is distinct from public.nice_name(last_name)';
  end if;
end $$;

-- Fix the names already saved.
update public.members
set first_name = public.nice_name(first_name), last_name = public.nice_name(last_name)
where first_name is distinct from public.nice_name(first_name) or last_name is distinct from public.nice_name(last_name);
