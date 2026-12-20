-- 記分：賽前設定（雙方打序、守位、局數、規則）與上一步

alter table public.game_records add column setup jsonb;

-- 設定一份記錄的賽前資料。只有目前記分員、記錄進行中、還沒有任何事件時可以設定。
-- p_lineup 只放資料庫裡有的球員（外部對手沒有名單，只存在 setup 裡），且必須在這場比賽任一隊的實際名單上。
create or replace function public.set_record_setup(p_record_id uuid, p_setup jsonb, p_lineup jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.game_records;
begin
  select * into r from public.game_records where id = p_record_id for update;
  if r.id is null or not private.can_edit_record(p_record_id) then raise exception 'not coach'; end if;
  if r.scorer_user_id is distinct from auth.uid() then raise exception 'not scorer'; end if;
  if r.status <> 'live' then raise exception 'record final'; end if;
  if exists (select 1 from public.game_events where record_id = p_record_id) then raise exception 'already started'; end if;
  if jsonb_typeof(coalesce(p_setup, 'null')) <> 'object' then raise exception 'invalid setup'; end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_lineup, '[]')) l
    where not private.player_in_game(p_record_id, (l->>'player_id')::uuid)
  ) then raise exception 'player not in game'; end if;
  update public.game_records set setup = p_setup where id = p_record_id;
  delete from public.game_lineups where record_id = p_record_id;
  insert into public.game_lineups (record_id, side, player_id, batting_order, position, is_starter)
    select p_record_id, l->>'side', (l->>'player_id')::uuid, (l->>'batting_order')::int, l->>'position',
           coalesce((l->>'is_starter')::boolean, true)
    from jsonb_array_elements(coalesce(p_lineup, '[]')) l;
end;
$$;

-- 上一步：只能刪掉目前最後一筆事件（避免舊的佇列刪到別人記的事件），回傳剩下的最大序號
create or replace function public.undo_events(p_record_id uuid, p_from_seq int) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r public.game_records;
begin
  select * into r from public.game_records where id = p_record_id for update;
  if r.id is null or not private.can_edit_record(p_record_id) then raise exception 'not coach'; end if;
  if r.scorer_user_id is distinct from auth.uid() then raise exception 'not scorer'; end if;
  if r.status <> 'live' then raise exception 'record final'; end if;
  if p_from_seq is null or p_from_seq < 1 then raise exception 'invalid seq'; end if;
  if p_from_seq <> (select max(seq) from public.game_events where record_id = p_record_id) then raise exception 'not last event'; end if;
  delete from public.game_events where record_id = p_record_id and seq = p_from_seq;
  return (select coalesce(max(seq), 0) from public.game_events where record_id = p_record_id);
end;
$$;

-- 即時觀看：記分事件、記錄、比賽的變動推送給 App
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.game_events, public.game_records, public.games;
  end if;
end;
$$;

-- 名單：改背號與守位
create or replace function public.update_roster_entry(p_team_id uuid, p_player_id uuid, p_jersey int, p_position text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_coach((select club_id from public.teams where id = p_team_id)) then raise exception 'not coach'; end if;
  update public.roster_memberships set jersey_number = p_jersey, position = nullif(btrim(p_position), '')
    where team_id = p_team_id and player_id = p_player_id and end_date is null;
  if not found then raise exception 'not on roster'; end if;
end;
$$;

-- 名單：球員離隊（保留歷史）
create or replace function public.end_roster_entry(p_team_id uuid, p_player_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_coach((select club_id from public.teams where id = p_team_id)) then raise exception 'not coach'; end if;
  update public.roster_memberships set end_date = current_date
    where team_id = p_team_id and player_id = p_player_id and end_date is null;
  if not found then raise exception 'not on roster'; end if;
end;
$$;

-- 只開放給登入的使用者
revoke all on function public.set_record_setup(uuid, jsonb, jsonb), public.undo_events(uuid, int),
  public.update_roster_entry(uuid, uuid, int, text), public.end_roster_entry(uuid, uuid) from public, anon;
grant execute on function public.set_record_setup(uuid, jsonb, jsonb), public.undo_events(uuid, int),
  public.update_roster_entry(uuid, uuid, int, text), public.end_roster_entry(uuid, uuid) to authenticated;
