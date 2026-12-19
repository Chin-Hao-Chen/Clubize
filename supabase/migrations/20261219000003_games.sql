-- 共享資料（二）：聯盟、場地、行程與出席、比賽與每隊各自的記錄、成績。
-- 聯盟、比賽、記錄、成績對所有登入者公開；行程與出席只給俱樂部成員。
-- 同一場比賽兩隊可以各記一份，最後由主辦方（官方賽）或兩邊俱樂部（友誼賽）選定正式記錄，成績只算正式記錄。

-- ---------- 聯盟 ----------

create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  country text check (char_length(country) <= 2),
  created_at timestamptz not null default now()
);

create table public.league_staff (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('organizer', 'viewer')),
  primary key (league_id, user_id)
);

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  year int not null check (year between 2000 and 2100),
  rules jsonb not null default '{}'
);

create table public.divisions (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60)
);

create table public.season_entries (
  season_id uuid not null references public.seasons (id) on delete cascade,
  division_id uuid references public.divisions (id) on delete set null,
  team_id uuid not null references public.teams (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  primary key (season_id, team_id)
);

create table public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  address text check (char_length(address) <= 200),
  club_id uuid references public.clubs (id) on delete cascade,
  league_id uuid references public.leagues (id) on delete cascade,
  check (club_id is not null or league_id is not null)
);

-- ---------- 比賽 ----------

create table public.games (
  id uuid primary key default gen_random_uuid(),
  home_team_id uuid not null references public.teams (id),
  away_team_id uuid not null references public.teams (id),
  starts_at timestamptz not null,
  venue_id uuid references public.venues (id) on delete set null,
  kind text not null check (kind in ('official', 'friendly')),
  season_id uuid references public.seasons (id),
  league_id uuid references public.leagues (id),
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'final', 'cancelled')),
  home_score int,
  away_score int,
  official_record_id uuid,
  review text not null default 'none' check (review in ('none', 'pending', 'approved', 'disputed')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (home_team_id <> away_team_id),
  check (kind = 'friendly' or season_id is not null)
);
create index games_home_idx on public.games (home_team_id, starts_at);
create index games_away_idx on public.games (away_team_id, starts_at);

-- 某一隊對這場比賽的記錄
create table public.game_records (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  team_id uuid not null references public.teams (id),
  scorer_user_id uuid references auth.users (id) on delete set null,
  locked_at timestamptz not null default now(),
  status text not null default 'live' check (status in ('live', 'final')),
  home_score int,
  away_score int,
  created_at timestamptz not null default now(),
  unique (game_id, team_id)
);
alter table public.games add constraint games_official_record_fk
  foreign key (official_record_id) references public.game_records (id) on delete set null;

create table public.game_lineups (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.game_records (id) on delete cascade,
  side text not null check (side in ('home', 'away')),
  player_id uuid not null references public.players (id),
  batting_order int check (batting_order between 1 and 20),
  position text check (char_length(position) <= 4),
  is_starter boolean not null default true,
  entered_at_seq int
);
create index game_lineups_record_idx on public.game_lineups (record_id);

create table public.game_events (
  id bigint generated always as identity primary key,
  record_id uuid not null references public.game_records (id) on delete cascade,
  seq int not null check (seq >= 1),
  inning int not null check (inning >= 1),
  half text not null check (half in ('top', 'bottom')),
  type text not null check (char_length(type) <= 30),
  payload jsonb not null default '{}',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (record_id, seq)
);

-- 每份記錄定案時算好的個人成績（數值都是可以相加的計數）
create table public.player_record_stats (
  record_id uuid not null references public.game_records (id) on delete cascade,
  player_id uuid not null references public.players (id),
  batting jsonb not null default '{}',
  pitching jsonb not null default '{}',
  fielding jsonb not null default '{}',
  primary key (record_id, player_id)
);
create index player_record_stats_player_idx on public.player_record_stats (player_id);

-- 友誼賽：兩邊俱樂部各自選要採用哪份記錄
create table public.game_record_votes (
  game_id uuid not null references public.games (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  record_id uuid not null references public.game_records (id) on delete cascade,
  primary key (game_id, club_id)
);

-- ---------- 行程與出席 ----------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  kind text not null check (kind in ('practice', 'game', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  starts_at timestamptz not null,
  ends_at timestamptz,
  venue_id uuid references public.venues (id) on delete set null,
  game_id uuid references public.games (id) on delete set null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_club_idx on public.events (club_id, starts_at);

create table public.event_teams (
  event_id uuid not null references public.events (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  primary key (event_id, team_id)
);

create table public.attendance (
  event_id uuid not null references public.events (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  rsvp text check (rsvp in ('yes', 'no', 'maybe')),
  reason text check (char_length(reason) <= 200),
  checked_in boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (event_id, player_id)
);

-- ---------- 權限輔助函式 ----------

create or replace function private.is_organizer(p_league uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.league_staff s where s.league_id = p_league and s.user_id = auth.uid() and s.role = 'organizer');
$$;

create or replace function private.team_club(p_team uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select club_id from public.teams where id = p_team;
$$;

create or replace function private.event_club(p_event uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select club_id from public.events where id = p_event;
$$;

create or replace function private.can_edit_record(p_record uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.game_records r join public.teams t on t.id = r.team_id
                 where r.id = p_record and private.can_coach(t.club_id));
$$;

-- 球員在這份記錄所屬比賽的任一隊（實際名單）上
create or replace function private.player_in_game(p_record uuid, p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.game_records r join public.games g on g.id = r.game_id
    join public.effective_rosters e on e.team_id in (g.home_team_id, g.away_team_id)
    where r.id = p_record and e.player_id = p_player
  );
$$;

-- 球員在這個活動的球隊（實際名單）上
create or replace function private.player_in_event(p_event uuid, p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.event_teams et join public.effective_rosters e on e.team_id = et.team_id
    where et.event_id = p_event and e.player_id = p_player
  );
$$;

-- 成績數值只接受非負整數，欄位名稱為短的英文小寫
create or replace function private.valid_counts(p jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(p) = 'object' and not exists (
    select 1 from jsonb_each(p) e
    where e.key !~ '^[a-z0-9_]{1,16}$' or jsonb_typeof(e.value) <> 'number'
       or (e.value)::numeric < 0 or (e.value)::numeric <> trunc((e.value)::numeric)
  );
$$;

grant execute on all functions in schema private to authenticated;
revoke all on all functions in schema private from public, anon;
revoke all on function private.merge_players(uuid, uuid) from authenticated;
revoke all on function private.new_claim_code() from authenticated;

-- ---------- RLS ----------

alter table public.leagues enable row level security;
alter table public.league_staff enable row level security;
alter table public.seasons enable row level security;
alter table public.divisions enable row level security;
alter table public.season_entries enable row level security;
alter table public.venues enable row level security;
alter table public.games enable row level security;
alter table public.game_records enable row level security;
alter table public.game_lineups enable row level security;
alter table public.game_events enable row level security;
alter table public.player_record_stats enable row level security;
alter table public.game_record_votes enable row level security;
alter table public.events enable row level security;
alter table public.event_teams enable row level security;
alter table public.attendance enable row level security;

create policy leagues_read on public.leagues for select to authenticated using (true);
create policy leagues_update on public.leagues for update to authenticated
  using (private.is_organizer(id)) with check (private.is_organizer(id));
create policy league_staff_read on public.league_staff for select to authenticated
  using (user_id = auth.uid() or private.is_organizer(league_id));
create policy seasons_read on public.seasons for select to authenticated using (true);
create policy seasons_write on public.seasons for all to authenticated
  using (private.is_organizer(league_id)) with check (private.is_organizer(league_id));
create policy divisions_read on public.divisions for select to authenticated using (true);
create policy divisions_write on public.divisions for all to authenticated
  using (private.is_organizer((select league_id from public.seasons s where s.id = season_id)))
  with check (private.is_organizer((select league_id from public.seasons s where s.id = season_id)));
create policy season_entries_read on public.season_entries for select to authenticated using (true);
create policy venues_read on public.venues for select to authenticated using (true);
create policy venues_write on public.venues for all to authenticated
  using ((club_id is not null and private.can_coach(club_id)) or (league_id is not null and private.is_organizer(league_id)))
  with check ((club_id is not null and private.can_coach(club_id)) or (league_id is not null and private.is_organizer(league_id)));

create policy games_read on public.games for select to authenticated using (true);
create policy game_records_read on public.game_records for select to authenticated using (true);
create policy game_lineups_read on public.game_lineups for select to authenticated using (true);
create policy game_lineups_write on public.game_lineups for all to authenticated
  using (private.can_edit_record(record_id))
  with check (private.can_edit_record(record_id) and private.player_in_game(record_id, player_id));
create policy game_events_read on public.game_events for select to authenticated using (true);
create policy player_record_stats_read on public.player_record_stats for select to authenticated using (true);
create policy game_record_votes_read on public.game_record_votes for select to authenticated
  using (private.can_coach(club_id));

create policy events_read on public.events for select to authenticated using (private.is_member(club_id));
create policy events_write on public.events for all to authenticated
  using (private.can_coach(club_id)) with check (private.can_coach(club_id));
create policy event_teams_read on public.event_teams for select to authenticated
  using (private.is_member(private.event_club(event_id)));
create policy event_teams_write on public.event_teams for all to authenticated
  using (private.can_coach(private.event_club(event_id))) with check (private.can_coach(private.event_club(event_id)));
create policy attendance_read on public.attendance for select to authenticated
  using (private.is_member(private.event_club(event_id)));

-- ---------- 資料庫函式：聯盟 ----------

create or replace function public.create_league(p_name text, p_country text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.leagues (name, country) values (btrim(p_name), p_country) returning id into v_id;
  insert into public.league_staff (league_id, user_id, role) values (v_id, auth.uid(), 'organizer');
  return v_id;
end;
$$;

create or replace function public.submit_entry(p_season_id uuid, p_division_id uuid, p_team_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_coach(private.team_club(p_team_id)) then raise exception 'not coach'; end if;
  insert into public.season_entries (season_id, division_id, team_id) values (p_season_id, p_division_id, p_team_id)
    on conflict (season_id, team_id) do update set division_id = excluded.division_id, status = 'pending';
end;
$$;

create or replace function public.review_entry(p_season_id uuid, p_team_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_organizer((select league_id from public.seasons where id = p_season_id)) then
    raise exception 'not organizer';
  end if;
  update public.season_entries set status = case when p_approve then 'approved' else 'rejected' end
    where season_id = p_season_id and team_id = p_team_id;
end;
$$;

-- ---------- 資料庫函式：行程與出席 ----------

create or replace function public.set_rsvp(p_event_id uuid, p_player_id uuid, p_rsvp text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_rsvp not in ('yes', 'no', 'maybe') then raise exception 'invalid rsvp'; end if;
  if not (
    exists (select 1 from public.players where id = p_player_id and user_id = auth.uid())
    or exists (select 1 from public.player_guardians where player_id = p_player_id and user_id = auth.uid())
    or private.can_coach(private.event_club(p_event_id))
  ) then raise exception 'not allowed'; end if;
  if not private.player_in_event(p_event_id, p_player_id) then raise exception 'not on team'; end if;
  insert into public.attendance (event_id, player_id, rsvp, reason, updated_by)
    values (p_event_id, p_player_id, p_rsvp, nullif(btrim(p_reason), ''), auth.uid())
    on conflict (event_id, player_id) do update
      set rsvp = excluded.rsvp, reason = excluded.reason, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

create or replace function public.set_check_in(p_event_id uuid, p_player_id uuid, p_present boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_coach(private.event_club(p_event_id)) then raise exception 'not coach'; end if;
  if not private.player_in_event(p_event_id, p_player_id) then raise exception 'not on team'; end if;
  insert into public.attendance (event_id, player_id, checked_in, updated_by)
    values (p_event_id, p_player_id, p_present, auth.uid())
    on conflict (event_id, player_id) do update
      set checked_in = excluded.checked_in, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

-- ---------- 資料庫函式：比賽與記錄 ----------

-- 同一天（瑞士時間）同樣兩隊的比賽視為同一場，回傳既有的那一場
create or replace function public.find_or_create_game(
  p_home uuid, p_away uuid, p_starts_at timestamptz, p_kind text, p_season_id uuid, p_league_id uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_league uuid;
begin
  if not (private.can_coach(private.team_club(p_home)) or private.can_coach(private.team_club(p_away))) then
    raise exception 'not coach';
  end if;
  if p_kind not in ('official', 'friendly') then raise exception 'invalid kind'; end if;
  if p_kind = 'official' then
    if p_season_id is null then raise exception 'official game needs season'; end if;
    -- 官方賽的聯盟一定是賽季所屬的聯盟
    select league_id into v_league from public.seasons where id = p_season_id;
    if v_league is null or (p_league_id is not null and p_league_id <> v_league) then raise exception 'league mismatch'; end if;
  else
    v_league := p_league_id;
  end if;
  select id into v_id from public.games
    where status <> 'cancelled' and kind = p_kind and season_id is not distinct from p_season_id
      and ((home_team_id = p_home and away_team_id = p_away) or (home_team_id = p_away and away_team_id = p_home))
      and (starts_at at time zone 'Europe/Zurich')::date = (p_starts_at at time zone 'Europe/Zurich')::date
    order by created_at limit 1;
  if v_id is not null then return v_id; end if;
  -- 官方賽：兩隊都要已核准報名這個賽季
  if p_kind = 'official' and (select count(*) from public.season_entries
      where season_id = p_season_id and team_id in (p_home, p_away) and status = 'approved') < 2 then
    raise exception 'team not entered';
  end if;
  insert into public.games (home_team_id, away_team_id, starts_at, kind, season_id, league_id, created_by)
    values (p_home, p_away, p_starts_at, p_kind, p_season_id, v_league, auth.uid())
    returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.start_record(p_game_id uuid, p_team_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.games where id = p_game_id and p_team_id in (home_team_id, away_team_id)) then
    raise exception 'team not in game';
  end if;
  if not private.can_coach(private.team_club(p_team_id)) then raise exception 'not coach'; end if;
  insert into public.game_records (game_id, team_id, scorer_user_id) values (p_game_id, p_team_id, auth.uid())
    on conflict (game_id, team_id) do nothing;
  select id into v_id from public.game_records where game_id = p_game_id and team_id = p_team_id;
  update public.games set status = 'live' where id = p_game_id and status = 'scheduled';
  return v_id;
end;
$$;

-- 一份記錄同時只有一位記分員；其他教練要先接手（App 會先警告）
create or replace function public.take_over_record(p_record_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_edit_record(p_record_id) then raise exception 'not coach'; end if;
  update public.game_records set scorer_user_id = auth.uid(), locked_at = now() where id = p_record_id;
end;
$$;

-- 離線佇列送上來的事件：順序號已存在就略過（以伺服器為準），回傳目前最大順序號
create or replace function public.append_events(p_record_id uuid, p_events jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r public.game_records;
begin
  select * into r from public.game_records where id = p_record_id;
  if r.id is null or not private.can_edit_record(p_record_id) then raise exception 'not coach'; end if;
  if r.scorer_user_id is distinct from auth.uid() then raise exception 'not scorer'; end if;
  if r.status <> 'live' then raise exception 'record final'; end if;
  insert into public.game_events (record_id, seq, inning, half, type, payload, created_by)
    select p_record_id, (e->>'seq')::int, (e->>'inning')::int, e->>'half', e->>'type', coalesce(e->'payload', '{}'), auth.uid()
    from jsonb_array_elements(p_events) e
    on conflict (record_id, seq) do nothing;
  return (select coalesce(max(seq), 0) from public.game_events where record_id = p_record_id);
end;
$$;

-- 記錄定案：存比分與個人成績；官方賽有兩份比分不同時標為有爭議
create or replace function public.finalize_record(p_record_id uuid, p_home_score int, p_away_score int, p_stats jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.game_records;
  g public.games;
begin
  select * into r from public.game_records where id = p_record_id for update;
  if r.id is null or not private.can_edit_record(p_record_id) then raise exception 'not coach'; end if;
  if r.status <> 'live' then raise exception 'record final'; end if;
  if p_home_score < 0 or p_away_score < 0 then raise exception 'invalid score'; end if;
  -- 成績只能給這份記錄名單上的球員，數值必須是非負整數
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_stats, '[]')) s
    where not exists (select 1 from public.game_lineups l where l.record_id = p_record_id and l.player_id = (s->>'player_id')::uuid)
       or not private.valid_counts(coalesce(s->'batting', '{}'))
       or not private.valid_counts(coalesce(s->'pitching', '{}'))
       or not private.valid_counts(coalesce(s->'fielding', '{}'))
  ) then raise exception 'invalid stats'; end if;
  update public.game_records set status = 'final', home_score = p_home_score, away_score = p_away_score where id = p_record_id;
  delete from public.player_record_stats where record_id = p_record_id;
  insert into public.player_record_stats (record_id, player_id, batting, pitching, fielding)
    select p_record_id, (s->>'player_id')::uuid, coalesce(s->'batting', '{}'), coalesce(s->'pitching', '{}'), coalesce(s->'fielding', '{}')
    from jsonb_array_elements(coalesce(p_stats, '[]')) s;
  select * into g from public.games where id = r.game_id for update;
  if g.official_record_id is null then
    update public.games set review = case
      when (select count(distinct (home_score, away_score)) from public.game_records where game_id = g.id and status = 'final') > 1
        then 'disputed' else 'pending' end
    where id = g.id;
  end if;
end;
$$;

create or replace function private.set_official(p_game uuid, p_record uuid) returns void
language sql security definer set search_path = '' as $$
  update public.games g set official_record_id = r.id, home_score = r.home_score, away_score = r.away_score,
    status = 'final', review = 'approved'
  from public.game_records r where g.id = p_game and r.id = p_record;
$$;

-- 選定正式記錄：官方賽由主辦方決定；友誼賽要兩邊俱樂部都選同一份（只有一邊在管就直接生效）
create or replace function public.choose_official_record(p_game_id uuid, p_record_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.games;
  v_club uuid;
  v_needed uuid[];
begin
  select * into g from public.games where id = p_game_id for update;
  if g.id is null or not exists (select 1 from public.game_records where id = p_record_id and game_id = p_game_id and status = 'final') then
    raise exception 'record not final';
  end if;
  -- 同一個俱樂部的兩隊互打（隊內賽）不計成績
  if private.team_club(g.home_team_id) = private.team_club(g.away_team_id) then raise exception 'intra-club game'; end if;
  if g.kind = 'official' then
    if not private.is_organizer(g.league_id) then raise exception 'not organizer'; end if;
    perform private.set_official(p_game_id, p_record_id);
    return;
  end if;
  select array_agg(distinct private.managing_club(private.team_club(t))) into v_needed
    from unnest(array[g.home_team_id, g.away_team_id]) t;
  select c into v_club from unnest(v_needed) c where private.can_coach(c) limit 1;
  if v_club is null then raise exception 'not coach'; end if;
  insert into public.game_record_votes (game_id, club_id, record_id) values (p_game_id, v_club, p_record_id)
    on conflict (game_id, club_id) do update set record_id = excluded.record_id;
  if (select count(*) from public.game_record_votes
      where game_id = p_game_id and record_id = p_record_id and club_id = any (v_needed)) = cardinality(v_needed) then
    perform private.set_official(p_game_id, p_record_id);
  end if;
end;
$$;

-- 合併球員：連同出缺席、先發名單、成績一起移過去
create or replace function private.merge_players(p_keep uuid, p_drop uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.roster_memberships r set player_id = p_keep
    where r.player_id = p_drop
      and not exists (select 1 from public.roster_memberships k
                      where k.player_id = p_keep and k.team_id = r.team_id and k.end_date is null and r.end_date is null);
  delete from public.roster_memberships where player_id = p_drop;
  insert into public.player_guardians (player_id, user_id)
    select p_keep, user_id from public.player_guardians where player_id = p_drop on conflict do nothing;
  delete from public.player_guardians where player_id = p_drop;
  update public.transfer_requests set player_id = p_keep where player_id = p_drop;
  update public.attendance a set player_id = p_keep where a.player_id = p_drop
    and not exists (select 1 from public.attendance k where k.player_id = p_keep and k.event_id = a.event_id);
  delete from public.attendance where player_id = p_drop;
  update public.player_record_stats s set player_id = p_keep where s.player_id = p_drop
    and not exists (select 1 from public.player_record_stats k where k.player_id = p_keep and k.record_id = s.record_id);
  delete from public.player_record_stats where player_id = p_drop;
  update public.game_lineups set player_id = p_keep where player_id = p_drop;
  update public.players set merged_into = p_keep where id = p_drop;
  update public.players set user_id = coalesce(user_id, (select user_id from public.players where id = p_drop)) where id = p_keep;
end;
$$;

revoke all on function private.merge_players(uuid, uuid) from public, anon, authenticated;
revoke all on function private.set_official(uuid, uuid) from public, anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'public.create_league(text, text)', 'public.submit_entry(uuid, uuid, uuid)', 'public.review_entry(uuid, uuid, boolean)',
    'public.set_rsvp(uuid, uuid, text, text)', 'public.set_check_in(uuid, uuid, boolean)',
    'public.find_or_create_game(uuid, uuid, timestamptz, text, uuid, uuid)', 'public.start_record(uuid, uuid)',
    'public.take_over_record(uuid)', 'public.append_events(uuid, jsonb)', 'public.finalize_record(uuid, int, int, jsonb)',
    'public.choose_official_record(uuid, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------- 成績（只算每場的正式記錄） ----------

create or replace view public.player_season_stats with (security_invoker = on) as
select s.player_id, g.season_id, extract(year from g.starts_at at time zone 'Europe/Zurich')::int as year, g.kind,
       k.stat, sum(k.value) as total, count(distinct g.id) as games
from public.player_record_stats s
join public.games g on g.official_record_id = s.record_id
cross join lateral (
  select 'batting.' || key as stat, value::numeric as value from jsonb_each_text(s.batting)
  union all select 'pitching.' || key, value::numeric from jsonb_each_text(s.pitching)
  union all select 'fielding.' || key, value::numeric from jsonb_each_text(s.fielding)
) k
group by s.player_id, g.season_id, extract(year from g.starts_at at time zone 'Europe/Zurich'), g.kind, k.stat;

create or replace view public.player_career_stats with (security_invoker = on) as
select player_id, kind, stat, sum(total) as total, sum(games)::int as games
from public.player_season_stats
group by player_id, kind, stat;

grant select on public.player_season_stats, public.player_career_stats to authenticated;
