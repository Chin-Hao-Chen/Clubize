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

-- 上一步：刪掉序號 >= p_from_seq 的事件，回傳剩下的最大序號
create or replace function public.undo_events(p_record_id uuid, p_from_seq int) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r public.game_records;
begin
  select * into r from public.game_records where id = p_record_id;
  if r.id is null or not private.can_edit_record(p_record_id) then raise exception 'not coach'; end if;
  if r.scorer_user_id is distinct from auth.uid() then raise exception 'not scorer'; end if;
  if r.status <> 'live' then raise exception 'record final'; end if;
  if p_from_seq is null or p_from_seq < 1 then raise exception 'invalid seq'; end if;
  delete from public.game_events where record_id = p_record_id and seq >= p_from_seq;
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
