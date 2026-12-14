-- Parents can add more children after they joined.
--
-- Signing up still asks for one child. Afterwards any member of the club (a parent, but also
-- a coach or club admin with children in the club) can ask to add another child from Me →
-- Add a child. The request goes to the coaches of the child's team and the club admins, just
-- like a sign-up, and approving it uses the same approve_join: the child is added to the team
-- (or linked to a player already there) and the account becomes the child's parent.
--
-- What this migration changes:
--   • request_child: members send a request for one more child. Several can wait at once.
--   • join_requests: one pending sign-up per account and club as before, plus any number of
--     pending child requests (one per child name).
--   • can_decide_join: coaches cannot decide their own requests (club admins still can).
-- Run once in the Supabase SQL Editor, after 20261214150000_member_roles.sql.

drop index public.join_requests_one_pending;
-- Sign-ups (and requests of people who are not members yet): one pending per account and club.
create unique index join_requests_one_pending on public.join_requests (club_id, user_id)
  where status = 'pending' and role <> 'parent';
-- Parent requests: one pending per child name.
create unique index join_requests_one_pending_child on public.join_requests
  (club_id, user_id, lower(btrim(child_first_name)), lower(btrim(child_last_name)))
  where status = 'pending' and role = 'parent';

create or replace function public.can_decide_join(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.join_requests r
    where r.id = p_request and (
      public.is_club_admin(r.club_id)
      or (r.role <> 'staff' and r.team_id is not null and public.is_team_staff(r.team_id)
          and r.user_id <> (select auth.uid()))
    )
  )
$$;

-- A member asks to add one more child to a team of the club.
create function public.request_child(
  p_club uuid,
  p_team uuid,
  p_child_first_name text,
  p_child_last_name text,
  p_child_birth_date date default null,
  p_message text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text;
  v_email text;
  v_id uuid;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not public.is_club_member(p_club) then raise exception 'not a member' using errcode = '42501'; end if;
  if p_team is null or not exists (
    select 1 from public.teams where id = p_team and club_id = p_club and archived_at is null
  ) then
    raise exception 'team not found' using errcode = 'P0002';
  end if;
  if coalesce(btrim(p_child_first_name), '') = '' or coalesce(btrim(p_child_last_name), '') = '' then
    raise exception 'child name required' using errcode = '22023';
  end if;
  if p_child_birth_date is not null and p_child_birth_date > current_date then
    raise exception 'birth date in the future' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.guardians g join public.players p on p.id = g.player_id
    where g.user_id = v_uid and g.club_id = p_club
      and lower(p.first_name) = lower(btrim(p_child_first_name))
      and lower(p.last_name) = lower(btrim(p_child_last_name))
  ) then
    raise exception 'already your child' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.join_requests r
    where r.club_id = p_club and r.user_id = v_uid and r.status = 'pending' and r.role = 'parent'
      and lower(btrim(r.child_first_name)) = lower(btrim(p_child_first_name))
      and lower(btrim(r.child_last_name)) = lower(btrim(p_child_last_name))
  ) then
    raise exception 'already requested' using errcode = '23505';
  end if;

  select email into v_email from auth.users where id = v_uid;
  select btrim(display_name) into v_name from public.profiles where id = v_uid;
  if coalesce(length(v_name), 0) < 2 then v_name := coalesce(nullif(split_part(v_email, '@', 1), ''), 'Parent'); end if;
  if length(v_name) < 2 then v_name := 'Parent'; end if;

  insert into public.join_requests (
    club_id, user_id, role, team_id, full_name, email,
    child_first_name, child_last_name, child_birth_date, message
  ) values (
    p_club, v_uid, 'parent', p_team, left(v_name, 120), v_email,
    btrim(p_child_first_name), btrim(p_child_last_name), p_child_birth_date, nullif(btrim(p_message), '')
  ) returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.request_child from public, anon;
grant execute on function public.request_child to authenticated;
