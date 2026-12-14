-- Stops anyone who isn't on the family list from creating an account.
-- After running this, turn it on in the dashboard: Authentication > Hooks > Before User Created.

-- Supabase's login service ("supabase_auth_admin") calls this before creating an account.
create function public.only_allow_family(event jsonb) returns jsonb
language plpgsql set search_path = ''
as $$
begin
	if exists (
		select 1 from public.allowed_emails
		where email = lower(event -> 'user' ->> 'email')
	) then
		return '{}'::jsonb; -- Empty means "go ahead".
	end if;

	return jsonb_build_object('error', jsonb_build_object(
		'http_code', 403,
		'message', 'This email is not on the family list.'
	));
end;
$$;

-- Only the login service may run the function. The website can't.
revoke execute on function public.only_allow_family from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.only_allow_family to supabase_auth_admin;

-- The login service can read the family list, so it can check it. It can't change it.
grant select on public.allowed_emails to supabase_auth_admin;
create policy "Login service can check the list" on public.allowed_emails
	for select to supabase_auth_admin
	using (true);
