-- Adds you to the family list as the admin.
-- Change the email and name in the SQL Editor, NOT in this file, so that your
-- real email never ends up on GitHub. Use lowercase letters for the email.

insert into public.allowed_emails (email, display_name, is_admin)
values ('you@example.com', 'Your Name', true);
