-- Photo storage. Run this once in the Supabase SQL Editor.

-- A private "bucket" (folder) for photos: JPEG only, 1 MB each at most.
-- The app shrinks photos to about 0.4 MB before uploading them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg']);

-- Only logged-in people on the family list can see photos.
create policy "Family can view photos" on storage.objects
	for select to authenticated
	using (bucket_id = 'photos' and (select private.is_family()));

-- People on the family list can upload photos, but only into their own folder.
create policy "Family can upload photos" on storage.objects
	for insert to authenticated
	with check (
		bucket_id = 'photos'
		and (select private.is_family())
		and (storage.foldername(name))[1] = (select auth.uid())::text
	);

-- You can delete photos from your own folder. Admins can delete any.
create policy "Delete own photos, admins any" on storage.objects
	for delete to authenticated
	using (
		bucket_id = 'photos'
		and (
			((select private.is_family()) and (storage.foldername(name))[1] = (select auth.uid())::text)
			or (select private.is_admin())
		)
	);

comment on column public.pins.photo_url is
	'Path of the photo inside the private "photos" bucket, not a full web address.';
