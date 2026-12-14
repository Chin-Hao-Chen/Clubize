-- One account, several roles in the same club (e.g. club admin and parent, or coach and parent).
--
-- The roles already live in separate tables, so an account can hold any mix of them:
--   club admin   club_members.role = 'club_admin'
--   coach        team_staff (one row per team)
--   parent       guardians (one row per child)
--   player       players.user_id (the player's own account)
-- The app merges the features of every role the account holds.
--
-- What this migration adds:
--   • club_people: club admins see everyone in the club with all their roles.
--   • set_club_admin, set_guardian, set_player_account: club admins add or remove roles in the app.
--     Coaches are still assigned with team_staff (Teams → Manage, or the same Members screen).
--   • A club always keeps at least one club admin.
-- Signing up is unchanged: a parent who signs up only becomes a parent. Extra roles come only
-- from a club admin.
-- Run once in the Supabase SQL Editor, after 20261214120000_team_management.sql.

-- ─────────────────────────────────────────────────────────────────────────────
-- A club always keeps at least one admin (checked for app users; the SQL Editor and
-- cascading deletes of a whole club or account are not blocked).
-- ─────────────────────────────────────────────────────────────────────────────
create function public.keep_one_club_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return null; end if;
  if old.role = 'club_admin'
     and (tg_op = 'DELETE' or new.role <> 'club_admin')
     and exists (select 1 from public.clubs where id = old.club_id)
     and exists (select 1 from auth.users where id = old.user_id)
     and not exists (
       select 1 from public.club_members m
       where m.club_id = old.club_id and m.role = 'club_admin' and m.user_id <> old.user_id
     ) then
    raise exception 'last_admin' using errcode = '23514', hint = 'A club needs at least one club admin.';
  end if;
  return null;
end;
$$;
create trigger club_members_keep_admin after update or delete on public.club_members
  for each row execute function public.keep_one_club_admin();

-- ─────────────────────────────────────────────────────────────────────────────
-- Everyone in the club with an account, and all their roles (club admins only)
-- ─────────────────────────────────────────────────────────────────────────────
create function public.club_people(p_club uuid)
returns table (user_id uuid, display_name text, is_admin boolean, staff jsonb, children jsonb, own_players jsonb)
language sql stable security definer set search_path = '' as $$
  select u.id,
    coalesce(pr.display_name, ''),
    exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = u.id and m.role = 'club_admin'),
    coalesce((
      select jsonb_agg(jsonb_build_object('team_id', s.team_id, 'role', s.role) order by t.sort)
      from public.team_staff s join public.teams t on t.id = s.team_id
      where s.club_id = p_club and s.user_id = u.id and t.archived_at is null
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object('player_id', p.id, 'team_id', p.team_id, 'first_name', p.first_name, 'last_name', p.last_name)
                       order by p.first_name)
      from public.guardians g join public.players p on p.id = g.player_id
      where g.club_id = p_club and g.user_id = u.id
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object('player_id', p.id, 'team_id', p.team_id, 'first_name', p.first_name, 'last_name', p.last_name)
                       order by p.first_name)
      from public.players p
      where p.club_id = p_club and p.user_id = u.id
    ), '[]'::jsonb)
  from (
    select m.user_id id from public.club_members m where m.club_id = p_club
    union select s.user_id from public.team_staff s where s.club_id = p_club
    union select g.user_id from public.guardians g where g.club_id = p_club
    union select p.user_id from public.players p where p.club_id = p_club and p.user_id is not null
  ) u
  left join public.profiles pr on pr.id = u.id
  where public.is_club_admin(p_club)
  order by 2
$$;

-- Is this account already part of the club (any role)? Roles are only given to people
-- the club approved, never to outsiders.
create function public.in_club(p_club uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = p_user)
      or exists (select 1 from public.team_staff s where s.club_id = p_club and s.user_id = p_user)
      or exists (select 1 from public.guardians g where g.club_id = p_club and g.user_id = p_user)
      or exists (select 1 from public.players p where p.club_id = p_club and p.user_id = p_user)
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Club admin role
-- ─────────────────────────────────────────────────────────────────────────────
create function public.set_club_admin(p_club uuid, p_user uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_club_admin(p_club) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if not public.in_club(p_club, p_user) then raise exception 'not_in_club' using errcode = 'P0002'; end if;
  insert into public.club_members (club_id, user_id, role)
  values (p_club, p_user, case when p_admin then 'club_admin' else 'member' end::public.club_role)
  on conflict (club_id, user_id) do update set role = excluded.role;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Parent role: link or unlink an account and a player of the club
-- ─────────────────────────────────────────────────────────────────────────────
create function public.set_guardian(p_player uuid, p_user uuid, p_linked boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid;
begin
  select club_id into v_club from public.players where id = p_player;
  if v_club is null then raise exception 'player not found' using errcode = 'P0002'; end if;
  if not public.is_club_admin(v_club) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_linked then
    if not public.in_club(v_club, p_user) then raise exception 'not_in_club' using errcode = 'P0002'; end if;
    insert into public.club_members (club_id, user_id) values (v_club, p_user) on conflict do nothing;
    insert into public.guardians (player_id, user_id, club_id) values (p_player, p_user, v_club) on conflict do nothing;
  else
    delete from public.guardians where player_id = p_player and user_id = p_user;
  end if;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Player role: the player's own account (null unlinks). The club's minimum age for an own
-- account still applies.
-- ─────────────────────────────────────────────────────────────────────────────
create function public.set_player_account(p_player uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_player public.players;
  v_birth date;
  v_min int;
begin
  select * into v_player from public.players where id = p_player for update;
  if v_player.id is null then raise exception 'player not found' using errcode = 'P0002'; end if;
  if not public.is_club_admin(v_player.club_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_user is null then
    update public.players set user_id = null where id = p_player;
    return;
  end if;
  if not public.in_club(v_player.club_id, p_user) then raise exception 'not_in_club' using errcode = 'P0002'; end if;
  if v_player.user_id is not null and v_player.user_id <> p_user then
    raise exception 'player_has_account' using errcode = '23505';
  end if;
  select birth_date into v_birth from public.player_private where player_id = p_player;
  select min_own_account_age into v_min from public.clubs where id = v_player.club_id;
  if v_birth is not null and extract(year from age(current_date, v_birth)) < v_min then
    raise exception 'under_min_age:%', v_min using errcode = '22023';
  end if;
  insert into public.club_members (club_id, user_id) values (v_player.club_id, p_user) on conflict do nothing;
  update public.players set user_id = p_user where id = p_player;
end;
$$;

revoke execute on function public.keep_one_club_admin, public.in_club from public, anon, authenticated;
revoke execute on function public.club_people, public.set_club_admin, public.set_guardian, public.set_player_account from public, anon;
grant execute on function public.club_people, public.set_club_admin, public.set_guardian, public.set_player_account to authenticated;
