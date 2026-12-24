-- Applied to the main project on 2026-12-24 (migration refuse_signup_when_full).
-- New accounts are refused when the database reaches 410 MB (the free plan stops at 500 MB). One place for both apps
-- (Daily English, Daily Listening): the old site only checked in its own code. Existing accounts are not touched: they
-- sign in and sync as before. If the size cannot be read, the account is accepted.
-- To open sign-ups again without this limit: drop trigger refuse_signup_when_full on auth.users;
create or replace function public.refuse_signup_when_full()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  size_mb numeric;
begin
  begin
    size_mb := pg_catalog.pg_database_size(pg_catalog.current_database()) / 1048576.0;
  exception when others then
    return new;
  end;
  if size_mb >= 410 then
    raise exception 'signup_closed: storage is full' using errcode = 'P0001';
  end if;
  return new;
end
$$;

revoke all on function public.refuse_signup_when_full() from public, anon, authenticated;

drop trigger if exists refuse_signup_when_full on auth.users;
create trigger refuse_signup_when_full
  before insert on auth.users
  for each row execute function public.refuse_signup_when_full();
