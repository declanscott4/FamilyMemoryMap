-- Family Memory Map: tables and access rules.
-- Run this once in the Supabase SQL Editor.
--
-- Row Level Security (RLS) means Postgres checks every row against the policies
-- below. With RLS on and no matching policy, access is refused.

-- ---------------------------------------------------------------- Tables

-- The family list. Only people on it can see or add memories.
create table public.allowed_emails (
	email text primary key check (email = lower(trim(email))),
	display_name text not null check (length(trim(display_name)) between 1 and 60),
	is_admin boolean not null default false,
	created_at timestamptz not null default now()
);

-- "private" is not reachable from the website. It holds helper functions for the policies.
create schema private;

-- Is the logged-in person on the family list?
create function private.is_family() returns boolean
language sql stable security definer set search_path = ''
as $$
	select exists (
		select 1 from public.allowed_emails
		where email = lower(auth.jwt() ->> 'email')
	);
$$;

-- Is the logged-in person an admin?
create function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
	select exists (
		select 1 from public.allowed_emails
		where email = lower(auth.jwt() ->> 'email') and is_admin
	);
$$;

-- The logged-in person's name from the family list.
create function private.my_name() returns text
language sql stable security definer set search_path = ''
as $$
	select display_name from public.allowed_emails
	where email = lower(auth.jwt() ->> 'email');
$$;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

-- The memories.
create table public.pins (
	id uuid primary key default gen_random_uuid(),
	title text not null check (length(trim(title)) between 1 and 120),
	story text not null check (length(story) <= 5000),
	lat double precision not null check (lat between -90 and 90),
	lng double precision not null check (lng between -180 and 180),
	date_visited date not null,
	photo_url text,
	-- Filled in by the database. If an account is deleted, its memories stay.
	added_by uuid default auth.uid() references auth.users (id) on delete set null,
	added_by_name text not null default private.my_name(),
	created_at timestamptz not null default now()
);

create index pins_added_by_idx on public.pins (added_by);

-- ---------------------------------------------------------------- Permissions

-- Start from nothing, then allow only what the website needs.
-- "anon" is a visitor who is not logged in. "authenticated" is anyone who is.
revoke all on public.allowed_emails, public.pins from anon, authenticated;

grant select on public.allowed_emails to authenticated;
grant select, delete on public.pins to authenticated;

-- added_by and added_by_name are left out, so nobody can post under another person's name.
grant insert (title, story, lat, lng, date_visited, photo_url) on public.pins to authenticated;
grant update (title, story, lat, lng, date_visited, photo_url) on public.pins to authenticated;

-- ---------------------------------------------------------------- Policies

alter table public.allowed_emails enable row level security;
alter table public.pins enable row level security;

-- You can see your own entry on the family list. Admins can see all of it.
create policy "See own list entry" on public.allowed_emails
	for select to authenticated
	using (email = lower((select auth.jwt()) ->> 'email') or (select private.is_admin()));

-- Only logged-in people on the family list can see memories.
create policy "Family can view pins" on public.pins
	for select to authenticated
	using ((select private.is_family()));

-- Only people on the family list can add memories, and only as themselves.
create policy "Family can add pins" on public.pins
	for insert to authenticated
	with check ((select private.is_family()) and added_by = (select auth.uid()));

-- You can edit your own memories. Admins can edit any.
create policy "Edit own pins, admins any" on public.pins
	for update to authenticated
	using (
		((select private.is_family()) and added_by = (select auth.uid()))
		or (select private.is_admin())
	)
	with check (
		((select private.is_family()) and added_by = (select auth.uid()))
		or (select private.is_admin())
	);

-- You can delete your own memories. Admins can delete any.
create policy "Delete own pins, admins any" on public.pins
	for delete to authenticated
	using (
		((select private.is_family()) and added_by = (select auth.uid()))
		or (select private.is_admin())
	);
