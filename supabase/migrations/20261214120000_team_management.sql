-- Club admins manage their teams (or training groups) in the app: create, rename, archive,
-- assign coaches, start a new season, and move players between teams (e.g. U12 to U15).
-- Run once in the Supabase SQL Editor, after 20261214090000_multi_sport.sql.

alter table public.teams
  add column level text check (level in ('youth', 'adult', 'recreational', 'competitive')),
  add column season int check (season between 2000 and 2100),
  add column archived_at timestamptz,
  add constraint teams_abbr_length check (char_length(abbr) between 1 and 6) not valid;

-- Head coach shown on the team: kept in step with team_staff from now on.
create function public.sync_head_coach_name() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid := case when tg_op = 'DELETE' then old.team_id else new.team_id end;
  v_name text;
begin
  select nullif(pr.display_name, '') into v_name
  from public.team_staff s join public.profiles pr on pr.id = s.user_id
  where s.team_id = v_team and s.role = 'head_coach' order by pr.display_name limit 1;
  -- Keep a typed-in name (older data) unless a head coach was added, changed or removed here.
  if v_name is not null or (tg_op <> 'INSERT' and old.role = 'head_coach') then
    update public.teams set head_coach_name = v_name where id = v_team;
  end if;
  return null;
end;
$$;
create trigger team_staff_head_coach after insert or update or delete on public.team_staff
  for each row execute function public.sync_head_coach_name();

-- Coaches and managers of a team, with names (profiles stay private otherwise).
create function public.team_staff_list(p_team uuid)
returns table (user_id uuid, display_name text, role public.staff_role)
language sql stable security definer set search_path = '' as $$
  select s.user_id, coalesce(pr.display_name, ''), s.role
  from public.team_staff s left join public.profiles pr on pr.id = s.user_id
  where s.team_id = p_team and public.is_club_member(s.club_id)
  order by s.role, pr.display_name
$$;

-- People a club admin can make coach: everyone in the club with an account (staff, parents,
-- players with their own account).
create function public.staff_candidates(p_club uuid)
returns table (user_id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select u.id, coalesce(pr.display_name, '')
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

-- Sports the club offers. The first one stays the main sport; a sport with teams can't be removed.
create function public.set_club_sports(p_club uuid, p_sports text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_club_admin(p_club) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.clubs set sports = p_sports where id = p_club;
end;
$$;

-- A new season for a team: a copy with the same sport, level, age group and coaches.
-- Optionally the players move along and the old team is archived (its games, attendance and
-- stats stay where they are).
create function public.start_new_season(
  p_team uuid, p_season int, p_name jsonb default null, p_move_players boolean default true, p_archive_old boolean default true
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  t public.teams;
  v_new uuid;
begin
  select * into t from public.teams where id = p_team;
  if t.id is null or not public.is_club_admin(t.club_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.teams (club_id, sport, abbr, name, age_group, level, season, sort)
  values (t.club_id, t.sport, t.abbr, coalesce(p_name, t.name), t.age_group, t.level, p_season, t.sort)
  returning id into v_new;
  insert into public.team_staff (team_id, user_id, club_id, role)
    select v_new, s.user_id, s.club_id, s.role from public.team_staff s where s.team_id = p_team;
  update public.teams set head_coach_name = t.head_coach_name where id = v_new and head_coach_name is null;
  if p_move_players then
    update public.players set team_id = v_new where team_id = p_team;
  end if;
  if p_archive_old then
    update public.teams set archived_at = now() where id = p_team;
  end if;
  return v_new;
end;
$$;

revoke execute on function public.team_staff_list, public.staff_candidates, public.set_club_sports, public.start_new_season from public, anon;
grant execute on function public.team_staff_list, public.staff_candidates, public.set_club_sports, public.start_new_season to authenticated;
