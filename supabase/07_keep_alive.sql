-- A tiny function for the keep-alive job (.github/workflows/keep-alive.yml).
-- Visitors who aren't logged in can't read any table, so the job calls this instead.
-- It only returns the current time, and reveals nothing about the family or the memories.
create function public.keep_alive() returns timestamptz
language sql stable set search_path = ''
as $$ select now(); $$;

revoke execute on function public.keep_alive from public;
grant execute on function public.keep_alive to anon;
