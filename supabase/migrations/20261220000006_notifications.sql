-- 通知鈴鐺（沿用舊版）：每人一筆通知，由資料庫觸發器產生。
-- 時機：新公告、新活動（每週重複只發第一筆）、活動異動或取消、比賽記錄完成、新成員加入。
-- 文字由 App 依語言組成，這裡只存種類（kind）、對應的資料 id（ref_id）與顯示需要的資料（data）。
-- 之後接手機推播時，可以直接在這張表加送出觸發器。

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  kind text not null check (kind in ('announcement', 'event_new', 'event_changed', 'event_cancelled', 'game_final', 'member_joined')),
  ref_id uuid,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, club_id, created_at desc);
create index notifications_ref_idx on public.notifications (ref_id);

alter table public.notifications enable row level security;
-- 只能讀自己的；寫入只透過觸發器與下方函式
create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.notifications from anon, authenticated;

-- 收件人：沒有指定球隊＝全俱樂部成員；有指定球隊＝管理員、教練，加上這些球隊現役球員本人與家長
create or replace function private.notify_audience(p_club uuid, p_team_ids uuid[]) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.user_id from public.club_members m
  where m.club_id = p_club
    and (
      coalesce(cardinality(p_team_ids), 0) = 0
      or m.role in ('admin', 'staff')
      or exists (
        select 1 from public.roster_memberships r
        join public.players p on p.id = r.player_id
        left join public.player_guardians g on g.player_id = p.id
        where r.team_id = any (p_team_ids) and r.end_date is null
          and (p.user_id = m.user_id or g.user_id = m.user_id)
      )
    );
$$;

create or replace function private.notify(p_club uuid, p_team_ids uuid[], p_actor uuid, p_kind text, p_ref uuid, p_data jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, club_id, kind, ref_id, data)
  select u, p_club, p_kind, p_ref, p_data
  from private.notify_audience(p_club, p_team_ids) u
  where u is distinct from p_actor;
$$;

-- ---------- 公告 ----------

-- 延後到交易結束才執行，才看得到同一次存檔寫入的球隊
create or replace function private.on_announcement_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.announcements where id = new.id) then return null; end if;
  perform private.notify(new.club_id,
    array(select team_id from public.announcement_teams where announcement_id = new.id),
    new.author_id, 'announcement', new.id, jsonb_build_object('title', new.title));
  return null;
end;
$$;
create constraint trigger announcements_notify after insert on public.announcements
  deferrable initially deferred for each row execute function private.on_announcement_created();

-- ---------- 活動 ----------

create or replace function private.event_data(e public.events) returns jsonb
language sql immutable as $$
  select jsonb_build_object('title', e.title, 'kind', e.kind, 'starts_at', e.starts_at);
$$;

create or replace function private.on_event_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
begin
  select * into e from public.events where id = new.id;
  if e.id is null or e.cancelled_at is not null then return null; end if;
  -- 每週重複：只為系列的第一筆發通知
  if e.series_id is not null and exists (
    select 1 from public.events x where x.series_id = e.series_id and (x.starts_at, x.id) < (e.starts_at, e.id)
  ) then return null; end if;
  perform private.notify(e.club_id, array(select team_id from public.event_teams where event_id = e.id),
    auth.uid(), 'event_new', e.id, private.event_data(e));
  return null;
end;
$$;
create constraint trigger events_notify_created after insert on public.events
  deferrable initially deferred for each row execute function private.on_event_created();

-- 取消、恢復、或時間／地點／標題改了才通知（點名等其他欄位不算）
create or replace function private.on_event_updated() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
begin
  select * into e from public.events where id = new.id;
  if e.id is null then return null; end if;
  perform private.notify(e.club_id, array(select team_id from public.event_teams where event_id = e.id),
    auth.uid(), case when new.cancelled_at is not null then 'event_cancelled' else 'event_changed' end,
    e.id, private.event_data(e));
  return null;
end;
$$;
create constraint trigger events_notify_updated after update on public.events
  deferrable initially deferred for each row
  when (
    (old.cancelled_at is null) <> (new.cancelled_at is null)
    or (new.cancelled_at is null and (old.title, old.starts_at, old.ends_at, old.venue_id) is distinct from (new.title, new.starts_at, new.ends_at, new.venue_id))
  )
  execute function private.on_event_updated();

-- ---------- 比賽記錄完成 ----------

create or replace function private.on_record_final() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  g public.games;
begin
  select * into g from public.games where id = new.game_id;
  perform private.notify(private.team_club(new.team_id), array[new.team_id], auth.uid(), 'game_final', g.id,
    jsonb_build_object(
      'home', (select name from public.teams where id = g.home_team_id),
      'away', (select name from public.teams where id = g.away_team_id),
      'home_score', new.home_score, 'away_score', new.away_score));
  return null;
end;
$$;
create trigger game_records_notify after update on public.game_records
  for each row when (old.status <> 'final' and new.status = 'final')
  execute function private.on_record_final();

-- ---------- 新成員加入：通知管理員 ----------

create or replace function private.on_member_joined() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, club_id, kind, ref_id, data)
  select m.user_id, new.club_id, 'member_joined', new.user_id, jsonb_build_object(
      'name', (select display_name from public.profiles where user_id = new.user_id), 'role', new.role)
  from public.club_members m
  where m.club_id = new.club_id and m.role = 'admin' and m.user_id <> new.user_id;
  return null;
end;
$$;
create trigger club_members_notify after insert on public.club_members
  for each row execute function private.on_member_joined();

-- ---------- 刪除公告或活動：通知一起刪 ----------

create or replace function private.on_ref_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications where ref_id = old.id
    and kind = any (case when tg_table_name = 'announcements' then array['announcement']
                         else array['event_new', 'event_changed', 'event_cancelled'] end);
  return null;
end;
$$;
create trigger announcements_notify_deleted after delete on public.announcements
  for each row execute function private.on_ref_deleted();
create trigger events_notify_deleted after delete on public.events
  for each row execute function private.on_ref_deleted();

-- ---------- 標已讀 ----------

create or replace function public.mark_notifications_read(p_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
  where id = any (p_ids) and user_id = auth.uid() and read_at is null;
$$;

create or replace function public.mark_all_notifications_read(p_club_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_club_id is null then raise exception 'club required'; end if;
  update public.notifications set read_at = now()
  where club_id = p_club_id and user_id = auth.uid() and read_at is null;
end;
$$;

-- 打開公告列表＝看過所有公告：公告通知也一起標已讀
create or replace function public.mark_announcements_seen(p_club_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.club_members set announcements_seen_at = now() where club_id = p_club_id and user_id = auth.uid();
  update public.notifications set read_at = now()
  where club_id = p_club_id and user_id = auth.uid() and kind = 'announcement' and read_at is null;
$$;

revoke all on function private.notify_audience(uuid, uuid[]), private.notify(uuid, uuid[], uuid, text, uuid, jsonb),
  private.on_announcement_created(), private.on_event_created(), private.on_event_updated(), private.on_record_final(),
  private.on_member_joined(), private.on_ref_deleted() from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'public.mark_notifications_read(uuid[])', 'public.mark_all_notifications_read(uuid)', 'public.mark_announcements_seen(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
