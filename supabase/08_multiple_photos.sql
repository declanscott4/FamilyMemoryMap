-- Lets a memory have up to 10 photos. Run this BEFORE pushing the code that uses it.

-- A list of photo paths, in the order they are shown.
alter table public.pins
	add column photo_urls text[] not null default '{}'
	check (cardinality(photo_urls) <= 10);

-- Move each memory's existing photo into the new list.
update public.pins set photo_urls = array[photo_url] where photo_url is not null;

-- Let people fill in the new column when they add or edit their memories.
grant insert (photo_urls), update (photo_urls) on public.pins to authenticated;

comment on column public.pins.photo_urls is
	'Paths of the photos inside the private "photos" bucket, in the order they are shown.';
comment on column public.pins.photo_url is
	'Older single-photo column. The site keeps it equal to the first photo, so an older version of the site still works after a rollback.';
