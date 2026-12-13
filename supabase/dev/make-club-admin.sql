-- Makes an existing account a club admin of the Demo Baseball Club, so it can approve
-- join requests and post for the whole club. Run in the Supabase SQL Editor.
-- Replace the e-mail address below with the account you signed in with.
insert into public.club_members (club_id, user_id, role)
select '00000000-0000-4000-8000-000000000001', id, 'club_admin'
from auth.users where email = 'you@example.com'
on conflict (club_id, user_id) do update set role = 'club_admin';
