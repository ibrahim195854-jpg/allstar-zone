-- AllStar Zone: accounts
-- Run once in the Supabase SQL editor for the AllStar Zone project
-- (Dashboard -> SQL Editor -> New query -> paste -> Run).
--
-- What this creates:
--   * public.profiles, one row per account, keyed to auth.users
--   * row level security so a signed-in reader can only read and write their own row
--   * a trigger that creates the row on sign up
--   * a backfill for any account that was created before the trigger existed
--
-- Nothing here deletes or rewrites existing data. Every statement is safe to run
-- again: create ... if not exists, drop policy if exists, create or replace,
-- on conflict do nothing.

-- ---------- table ----------
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  display_name   text not null default '',
  followed_teams text[] not null default '{}',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- the only two fields the site writes, kept small on purpose
alter table public.profiles drop constraint if exists profiles_display_name_len;
alter table public.profiles add constraint profiles_display_name_len
  check (char_length(display_name) <= 40);

alter table public.profiles drop constraint if exists profiles_followed_len;
alter table public.profiles add constraint profiles_followed_len
  check (coalesce(array_length(followed_teams, 1), 0) <= 40);

-- ---------- row level security ----------
alter table public.profiles enable row level security;

-- signed-in readers only, and only their own row
drop policy if exists "profiles read own" on public.profiles;
create policy "profiles read own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- no policy for delete: a row goes away only with its account, by the cascade above.
-- the browser sends the publishable key plus the reader's own token, so an anonymous
-- visitor reaches this table with no rows and no way in.
revoke all on public.profiles from anon;
grant select, insert, update on public.profiles to authenticated;

-- ---------- updated_at ----------
create or replace function public.profiles_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch
  before update on public.profiles
  for each row execute function public.profiles_touch();

-- ---------- a profile on sign up ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(
      coalesce(
        nullif(new.raw_user_meta_data ->> 'display_name', ''),
        split_part(coalesce(new.email, ''), '@', 1),
        ''
      ),
      40
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- backfill ----------
-- accounts created before the trigger existed still get their row
insert into public.profiles (id, display_name)
select
  u.id,
  left(
    coalesce(
      nullif(u.raw_user_meta_data ->> 'display_name', ''),
      split_part(coalesce(u.email, ''), '@', 1),
      ''
    ),
    40
  )
from auth.users u
on conflict (id) do nothing;

-- ---------- check ----------
-- expect: one row per account, and row level security enabled
select count(*) as profiles,
       (select count(*) from auth.users) as accounts,
       (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass) as rls_on
from public.profiles;
