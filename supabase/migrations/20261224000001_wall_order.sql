-- Members: George sets the order of the public Connection Wall (Ed, 2026-12-24).
-- Run once in Supabase → SQL Editor (soundplex-members). Safe to re-run.
--
--  • members.wall_order   Place on the public wall: 1 = first. Set in Studio → Members → Wall order
--                         by dragging. Null = not placed yet; those follow, oldest first.
--  • SERVER ONLY (Studio, with the service-role key): members get no grant on it.

alter table public.members add column if not exists wall_order integer;
