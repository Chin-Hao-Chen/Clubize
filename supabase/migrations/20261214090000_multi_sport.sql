-- Several sports on one platform.
--
-- A club offers one or more sports (clubs.sports, the first one is the club's main sport), and
-- every team or training group belongs to one of them (teams.sport). What all sports share
-- (members, schedule, attendance, news, approvals, push) stays as it is. What one sport needs
-- lives in that sport's own tables: baseball keeps season_stats and game_stats, and judo gets
-- grades (belts), grading rules and licences below.
--
-- Run once in the Supabase SQL Editor. Existing clubs and teams become baseball.

-- ─────────────────────────────────────────────────────────────────────────────
-- Sports
-- ─────────────────────────────────────────────────────────────────────────────
create table public.sports (
  id text primary key check (id ~ '^[a-z_]{2,20}$'),
  sort int not null default 0
);
alter table public.sports enable row level security;
create policy sports_select on public.sports for select to anon, authenticated using (true);
grant select on public.sports to anon, authenticated;

insert into public.sports (id, sort) values ('baseball', 1), ('judo', 2);

alter table public.clubs add column sports text[] not null default array['baseball']
  check (cardinality(sports) between 1 and 10);

alter table public.teams add column sport text references public.sports (id);
update public.teams set sport = 'baseball' where sport is null;
alter table public.teams alter column sport set not null;

-- Every listed sport must exist.
create function public.check_club_sports() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.sports) s where s not in (select id from public.sports)) then
    raise exception 'unknown_sport' using errcode = '23503';
  end if;
  if tg_op = 'UPDATE' and exists (
    select 1 from public.teams t where t.club_id = new.id and not (t.sport = any (new.sports))
  ) then
    raise exception 'sport_in_use' using errcode = '23503';
  end if;
  return new;
end;
$$;
create trigger clubs_sports before insert or update of sports on public.clubs
  for each row execute function public.check_club_sports();

-- A new team gets the club's main sport unless another one of the club's sports is given.
create function public.check_team_sport() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_sports text[];
begin
  select sports into v_sports from public.clubs where id = new.club_id;
  if new.sport is null then
    new.sport := v_sports[1];
  elsif not (new.sport = any (v_sports)) then
    raise exception 'sport_not_offered' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger teams_sport before insert or update of sport, club_id on public.teams
  for each row execute function public.check_team_sport();

-- Judo has grading exams; other sports simply don't offer the type.
alter type public.event_type add value if not exists 'grading';

-- ─────────────────────────────────────────────────────────────────────────────
-- Judo: grades (belts), grading rules, licences
-- ─────────────────────────────────────────────────────────────────────────────

-- Kyu grades as used by Swiss clubs (6. Kyu white to 1. Kyu brown), then Dan grades (black).
create function public.judo_grade_rank(p_grade text) returns int
language sql immutable as $$
  select array_position(array['6kyu','5kyu','4kyu','3kyu','2kyu','1kyu','1dan','2dan','3dan','4dan','5dan'], p_grade)
$$;

create table public.judo_grades (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null,
  club_id uuid not null,
  grade text not null check (public.judo_grade_rank(grade) is not null),
  awarded_on date not null,
  examiner text check (char_length(examiner) <= 80),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (player_id, grade),
  foreign key (player_id, club_id) references public.players (id, club_id) on delete cascade
);
create index judo_grades_player on public.judo_grades (player_id, awarded_on desc);

-- What a club asks for before a grading: minimum age and classes attended since the last grade.
create table public.judo_grade_rules (
  club_id uuid not null references public.clubs (id) on delete cascade,
  grade text not null check (public.judo_grade_rank(grade) is not null),
  min_age int check (min_age between 3 and 99),
  min_sessions int check (min_sessions between 0 and 1000),
  primary key (club_id, grade)
);

-- Weight category and the Swiss Judo licence (needed for official competitions).
create table public.judo_profiles (
  player_id uuid primary key,
  club_id uuid not null,
  weight_category text check (char_length(weight_category) <= 20),
  licence_number text check (char_length(licence_number) <= 40),
  licence_expires_on date,
  updated_at timestamptz not null default now(),
  foreign key (player_id, club_id) references public.players (id, club_id) on delete cascade
);

alter table public.judo_grades enable row level security;
alter table public.judo_grade_rules enable row level security;
alter table public.judo_profiles enable row level security;

-- Belts are shown in the club like a jersey number; staff of the judoka's group record them.
create policy judo_grades_select on public.judo_grades for select to authenticated
  using (public.is_club_member(club_id));
create policy judo_grades_write on public.judo_grades for all to authenticated
  using (public.is_team_staff(public.team_of_player(player_id)))
  with check (public.is_team_staff(public.team_of_player(player_id)));

create policy judo_grade_rules_select on public.judo_grade_rules for select to authenticated
  using (public.is_club_member(club_id));
create policy judo_grade_rules_write on public.judo_grade_rules for all to authenticated
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));

-- Licence details: like player_private, only the judoka, the parents and the group's staff.
create policy judo_profiles_select on public.judo_profiles for select to authenticated
  using (public.can_manage_player(player_id));
create policy judo_profiles_write on public.judo_profiles for all to authenticated
  using (public.is_team_staff(public.team_of_player(player_id)))
  with check (public.is_team_staff(public.team_of_player(player_id)));

grant select, insert, update, delete on public.judo_grades, public.judo_grade_rules, public.judo_profiles to authenticated;

-- Progress towards the next belt for each judoka of a group (or one judoka), as far as the
-- caller may see: classes attended (checked in at practices) since the last grade, the age,
-- and the club's rule for the next grade. Runs with the caller's rights.
create function public.judo_progress(p_team uuid default null, p_player uuid default null)
returns table (
  player_id uuid, grade text, awarded_on date, sessions int, age int,
  next_grade text, min_age int, min_sessions int, eligible boolean
)
language sql stable set search_path = '' as $$
  with ladder as (
    select g, public.judo_grade_rank(g) r
    from unnest(array['6kyu','5kyu','4kyu','3kyu','2kyu','1kyu','1dan','2dan','3dan','4dan','5dan']) g
  ),
  base as (
    select p.id, p.club_id, cur.grade, cur.awarded_on,
           extract(year from age(current_date, pp.birth_date))::int as age
    from public.players p
    left join lateral (
      select jg.grade, jg.awarded_on from public.judo_grades jg
      where jg.player_id = p.id order by public.judo_grade_rank(jg.grade) desc limit 1
    ) cur on true
    left join public.player_private pp on pp.player_id = p.id
    where (p_team is null or p.team_id = p_team) and (p_player is null or p.id = p_player)
      and (p_team is not null or p_player is not null)
  )
  select b.id, b.grade, b.awarded_on,
         (select count(*)::int from public.attendance a join public.events e on e.id = a.event_id
          where a.player_id = b.id and a.checked_in and e.type = 'practice' and e.status <> 'cancelled'
            and (b.awarded_on is null or e.starts_at >= b.awarded_on)) as sessions,
         b.age, n.g, r.min_age, r.min_sessions,
         n.g is not null
           and (r.min_age is null or (b.age is not null and b.age >= r.min_age))
           and (r.min_sessions is null or (select count(*) from public.attendance a join public.events e on e.id = a.event_id
                where a.player_id = b.id and a.checked_in and e.type = 'practice' and e.status <> 'cancelled'
                  and (b.awarded_on is null or e.starts_at >= b.awarded_on)) >= r.min_sessions)
  from base b
  left join lateral (
    select l.g from ladder l where l.r > coalesce(public.judo_grade_rank(b.grade), 0) order by l.r limit 1
  ) n on true
  left join public.judo_grade_rules r on r.club_id = b.club_id and r.grade = n.g
$$;
grant execute on function public.judo_progress to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Licence reminders: 30 days and 7 days before the licence runs out, the judoka (or the
-- parents) and the group's coaches get a notification. Scheduled daily with pg_cron when the
-- extension is enabled (Database → Extensions → pg_cron); see README.
-- ─────────────────────────────────────────────────────────────────────────────
create function public.notify_licence_expiry() returns int
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select jp.player_id, jp.club_id, jp.licence_expires_on, p.team_id, p.first_name, p.last_name
    from public.judo_profiles jp join public.players p on p.id = jp.player_id
    where jp.licence_expires_on - current_date in (30, 7)
  loop
    perform public.notify_users(
      r.club_id,
      array(
        select g.user_id from public.guardians g where g.player_id = r.player_id
        union select p.user_id from public.players p where p.id = r.player_id and p.user_id is not null
        union select s.user_id from public.team_staff s where s.team_id = r.team_id
      ),
      'general',
      jsonb_build_object(
        'en', 'Judo licence runs out soon: ' || r.first_name || ' ' || r.last_name,
        'fr', 'La licence de judo expire bientôt : ' || r.first_name || ' ' || r.last_name,
        'de', 'Judo-Lizenz läuft bald ab: ' || r.first_name || ' ' || r.last_name,
        'ja', '柔道ライセンスの期限が近づいています：' || r.first_name || ' ' || r.last_name),
      jsonb_build_object(
        'en', 'Valid until ' || to_char(r.licence_expires_on, 'DD.MM.YYYY') || '. Renew it to keep competing.',
        'fr', 'Valable jusqu''au ' || to_char(r.licence_expires_on, 'DD.MM.YYYY') || '. Renouvelez-la pour continuer les compétitions.',
        'de', 'Gültig bis ' || to_char(r.licence_expires_on, 'DD.MM.YYYY') || '. Bitte erneuern, um weiter an Wettkämpfen teilzunehmen.',
        'ja', to_char(r.licence_expires_on, 'DD.MM.YYYY') || 'まで有効です。大会に出場するには更新してください。'),
      'player', r.player_id);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.notify_licence_expiry from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('judo-licence-reminders', '0 7 * * *', 'select public.notify_licence_expiry()');
  end if;
end;
$$;
