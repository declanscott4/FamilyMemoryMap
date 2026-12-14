-- Adds family members to the list. Run it again any time with new people.
-- Change the emails and names in the SQL Editor, NOT in this file, so that
-- real emails never end up on GitHub. Use lowercase letters for the emails.
-- The name is what everyone sees under "Added by".

insert into public.allowed_emails (email, display_name)
values
	('first.person@example.com', 'First Person'),
	('second.person@example.com', 'Second Person');

-- To remove someone (their memories stay on the map):
-- delete from public.allowed_emails where email = 'first.person@example.com';
