-- 行事曆比賽：從「新增活動」同時建立行事曆活動與記分用的比賽。
-- 第一階段俱樂部可以自行登記正式賽（沒有聯盟、沒有賽季），並選填賽事名稱。

alter table public.games
  add column competition text check (char_length(competition) <= 60);
-- 「正式賽一定要有賽季」的限制拿掉（約束名稱依建立順序而定，保險起見用條件找出來）
do $$
declare c text;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.games'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%season_id IS NOT NULL%'
  loop
    execute format('alter table public.games drop constraint %I', c);
  end loop;
end $$;
-- 聯盟官方賽仍然要有賽季
alter table public.games add constraint games_league_needs_season check (kind = 'friendly' or league_id is null or season_id is not null);

create index if not exists events_game_idx on public.events (game_id) where game_id is not null;

-- ---------- 找或建比賽（不檢查權限，由呼叫的函式負責） ----------

create or replace function private.find_or_create_game(
  p_home uuid, p_away uuid, p_starts_at timestamptz, p_kind text, p_season_id uuid, p_league_id uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_league uuid;
begin
  if p_kind is null or p_kind not in ('official', 'friendly') then raise exception 'invalid kind'; end if;
  if p_home = p_away then raise exception 'same team'; end if;
  if p_kind = 'official' and p_season_id is not null then
    -- 聯盟官方賽：聯盟一定是賽季所屬的聯盟
    select league_id into v_league from public.seasons where id = p_season_id;
    if v_league is null or (p_league_id is not null and p_league_id <> v_league) then raise exception 'league mismatch'; end if;
  elsif p_kind = 'official' then
    -- 俱樂部自行登記的正式賽：沒有聯盟
    if p_league_id is not null then raise exception 'official game needs season'; end if;
    v_league := null;
  else
    v_league := p_league_id;
  end if;
  -- 同一天（瑞士時間）同樣兩隊的比賽視為同一場，回傳既有的那一場
  select id into v_id from public.games
    where status <> 'cancelled' and kind = p_kind and season_id is not distinct from p_season_id
      and ((home_team_id = p_home and away_team_id = p_away) or (home_team_id = p_away and away_team_id = p_home))
      and (starts_at at time zone 'Europe/Zurich')::date = (p_starts_at at time zone 'Europe/Zurich')::date
    order by created_at limit 1;
  if v_id is not null then return v_id; end if;
  -- 聯盟官方賽：兩隊都要已核准報名這個賽季
  if p_kind = 'official' and p_season_id is not null and (select count(*) from public.season_entries
      where season_id = p_season_id and team_id in (p_home, p_away) and status = 'approved') < 2 then
    raise exception 'team not entered';
  end if;
  insert into public.games (home_team_id, away_team_id, starts_at, kind, season_id, league_id, created_by)
    values (p_home, p_away, p_starts_at, p_kind, p_season_id, v_league, auth.uid())
    returning id into v_id;
  return v_id;
end;
$$;
revoke all on function private.find_or_create_game(uuid, uuid, timestamptz, text, uuid, uuid) from public, anon, authenticated;

create or replace function public.find_or_create_game(
  p_home uuid, p_away uuid, p_starts_at timestamptz, p_kind text, p_season_id uuid, p_league_id uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not (private.can_coach(private.team_club(p_home)) or private.can_coach(private.team_club(p_away))) then
    raise exception 'not coach';
  end if;
  return private.find_or_create_game(p_home, p_away, p_starts_at, p_kind, p_season_id, p_league_id);
end;
$$;

-- ---------- 儲存比賽活動（新增或修改） ----------

create or replace function public.save_game_event(
  p_event_id uuid, p_club_id uuid, p_team_id uuid, p_opponent_id uuid, p_we_are text, p_kind text, p_competition text,
  p_title text, p_starts_at timestamptz, p_ends_at timestamptz, p_venue_id uuid, p_notes text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_event_id;
  v_home uuid;
  v_away uuid;
  v_comp text := nullif(btrim(p_competition), '');
  v_title text;
  e public.events;
  g public.games;
begin
  if not private.can_coach(p_club_id) then raise exception 'not coach'; end if;
  perform private.assert_club_teams(p_club_id, array[p_team_id]);
  if p_team_id is null then raise exception 'team not in club'; end if;
  if p_opponent_id is null or private.team_club(p_opponent_id) is null or private.team_club(p_opponent_id) = p_club_id then
    raise exception 'invalid opponent';
  end if;
  if p_we_are is null or p_we_are not in ('home', 'away') then raise exception 'invalid side'; end if;
  if p_kind is null or p_kind not in ('official', 'friendly') then raise exception 'invalid kind'; end if;
  if char_length(v_comp) > 60 then raise exception 'competition too long'; end if;
  if p_kind = 'friendly' then v_comp := null; end if;
  if p_ends_at is not null and p_ends_at < p_starts_at then raise exception 'invalid duration'; end if;
  if p_we_are = 'home' then v_home := p_team_id; v_away := p_opponent_id; else v_home := p_opponent_id; v_away := p_team_id; end if;
  v_title := coalesce(nullif(btrim(p_title), ''),
    case when p_we_are = 'home' then 'vs ' else '@ ' end || (select name from public.teams where id = p_opponent_id));

  if v_id is null then
    insert into public.events (club_id, kind, title, starts_at, ends_at, venue_id, notes)
      values (p_club_id, 'game', left(v_title, 80), p_starts_at, p_ends_at, p_venue_id, nullif(btrim(p_notes), ''))
      returning * into e;
    v_id := e.id;
  else
    select * into e from public.events where id = v_id for update;
    if e.id is null or e.club_id <> p_club_id then raise exception 'not found'; end if;
    if e.kind <> 'game' then raise exception 'not a game event'; end if;
    update public.events
      set title = left(v_title, 80), starts_at = p_starts_at, ends_at = p_ends_at, venue_id = p_venue_id,
          notes = nullif(btrim(p_notes), '')
      where id = v_id;
  end if;
  delete from public.event_teams where event_id = v_id and team_id <> p_team_id;
  insert into public.event_teams (event_id, team_id) values (v_id, p_team_id) on conflict do nothing;

  if e.game_id is not null then
    select * into g from public.games where id = e.game_id for update;
  end if;
  if g.id is null then
    -- 新的比賽活動，或以前建立、沒有連結比賽的比賽活動
    update public.events set game_id = private.find_or_create_game(v_home, v_away, p_starts_at, p_kind, null, null)
      where id = v_id returning game_id into g.id;
    update public.games set competition = coalesce(v_comp, competition) where id = g.id and status = 'scheduled';
  elsif g.status in ('scheduled', 'cancelled') and not exists (select 1 from public.game_records where game_id = g.id) then
    update public.games
      set home_team_id = v_home, away_team_id = v_away, kind = p_kind, competition = v_comp, starts_at = p_starts_at
      where id = g.id;
  else
    -- 已經開始或結束：只能改時間
    if (g.home_team_id, g.away_team_id, g.kind) is distinct from (v_home, v_away, p_kind) then
      raise exception 'game started';
    end if;
    update public.games set starts_at = p_starts_at, competition = v_comp where id = g.id;
  end if;
  return v_id;
end;
$$;

-- ---------- 修改、取消、刪除活動時同步比賽 ----------

create or replace function public.update_event(
  p_event_id uuid, p_kind text, p_title text, p_team_ids uuid[], p_starts_at timestamptz, p_ends_at timestamptz, p_venue_id uuid, p_notes text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid := private.event_club(p_event_id);
begin
  if v_club is null or not private.can_coach(v_club) then raise exception 'not coach'; end if;
  perform private.assert_club_teams(v_club, p_team_ids);
  if p_kind <> 'game' and exists (select 1 from public.events where id = p_event_id and game_id is not null) then
    raise exception 'event has game';
  end if;
  update public.events
    set kind = p_kind, title = btrim(p_title), starts_at = p_starts_at, ends_at = p_ends_at, venue_id = p_venue_id,
        notes = nullif(btrim(p_notes), '')
    where id = p_event_id;
  delete from public.event_teams where event_id = p_event_id and team_id <> all (coalesce(p_team_ids, '{}'));
  insert into public.event_teams (event_id, team_id)
    select p_event_id, t from unnest(coalesce(p_team_ids, '{}')) t on conflict do nothing;
end;
$$;

create or replace function public.set_event_cancelled(p_event_id uuid, p_cancelled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_game uuid;
begin
  if not private.can_coach(private.event_club(p_event_id)) then raise exception 'not coach'; end if;
  update public.events set cancelled_at = case when p_cancelled then coalesce(cancelled_at, now()) end
    where id = p_event_id returning game_id into v_game;
  -- 還沒開始的比賽跟著取消或恢復；已開始的比賽不動
  if v_game is not null then
    if p_cancelled then
      update public.games set status = 'cancelled' where id = v_game and status = 'scheduled';
    else
      update public.games set status = 'scheduled' where id = v_game and status = 'cancelled'
        and not exists (select 1 from public.game_records where game_id = v_game);
    end if;
  end if;
end;
$$;

-- 刪除活動後：連結的比賽還沒開始、沒有記錄、也沒有其他活動連到它，就一起刪除
create or replace function private.on_event_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.game_id is not null then
    delete from public.games g
      where g.id = old.game_id and g.status in ('scheduled', 'cancelled')
        and not exists (select 1 from public.game_records r where r.game_id = g.id)
        and not exists (select 1 from public.events e where e.game_id = g.id);
  end if;
  return null;
end;
$$;
revoke all on function private.on_event_deleted() from public, anon, authenticated;
create trigger events_delete_game after delete on public.events
  for each row execute function private.on_event_deleted();

-- ---------- 正式記錄：沒有聯盟的正式賽比照友誼賽，由俱樂部選定 ----------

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
  if g.kind = 'official' and g.league_id is not null then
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

-- ---------- 成績檢視表加上賽事名稱 ----------

create or replace view public.player_season_stats with (security_invoker = on) as
select s.player_id, g.season_id, extract(year from g.starts_at at time zone 'Europe/Zurich')::int as year, g.kind,
       k.stat, sum(k.value) as total, count(distinct g.id) as games, g.competition
from public.player_record_stats s
join public.games g on g.official_record_id = s.record_id
cross join lateral (
  select 'batting.' || key as stat, value::numeric as value from jsonb_each_text(s.batting)
  union all select 'pitching.' || key, value::numeric from jsonb_each_text(s.pitching)
  union all select 'fielding.' || key, value::numeric from jsonb_each_text(s.fielding)
) k
group by s.player_id, g.season_id, extract(year from g.starts_at at time zone 'Europe/Zurich'), g.kind, k.stat, g.competition;

do $$
declare f text;
begin
  foreach f in array array[
    'public.find_or_create_game(uuid, uuid, timestamptz, text, uuid, uuid)',
    'public.save_game_event(uuid, uuid, uuid, uuid, text, text, text, text, timestamptz, timestamptz, uuid, text)',
    'public.update_event(uuid, text, text, uuid[], timestamptz, timestamptz, uuid, text)',
    'public.set_event_cancelled(uuid, boolean)',
    'public.choose_official_record(uuid, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
