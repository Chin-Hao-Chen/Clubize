-- 行事曆（備註、每週重複、點名）、出席率、公告

alter table public.events
  add column notes text check (char_length(notes) <= 1000),
  add column series_id uuid,
  add column roll_taken_at timestamptz;
create index events_series_idx on public.events (series_id) where series_id is not null;

alter table public.club_members add column announcements_seen_at timestamptz;

-- ---------- 活動 ----------

-- 球隊都必須是這個俱樂部的
create or replace function private.assert_club_teams(p_club uuid, p_team_ids uuid[]) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (
    select 1 from unnest(coalesce(p_team_ids, '{}')) t(id)
    where not exists (select 1 from public.teams x where x.id = t.id and x.club_id = p_club)
  ) then raise exception 'team not in club'; end if;
end;
$$;

-- 一次建立一到 52 筆活動（每週重複時同一系列），每筆長度相同
create or replace function public.create_events(
  p_club_id uuid, p_kind text, p_title text, p_team_ids uuid[], p_starts timestamptz[], p_minutes int, p_venue_id uuid, p_notes text
) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_n int := coalesce(array_length(p_starts, 1), 0);
  v_series uuid := case when coalesce(array_length(p_starts, 1), 0) > 1 then gen_random_uuid() end;
  v_ids uuid[] := '{}';
  v_id uuid;
  v_start timestamptz;
begin
  if not private.can_coach(p_club_id) then raise exception 'not coach'; end if;
  if v_n < 1 or v_n > 52 then raise exception 'invalid count'; end if;
  if p_minutes is not null and (p_minutes < 1 or p_minutes > 1440) then raise exception 'invalid duration'; end if;
  perform private.assert_club_teams(p_club_id, p_team_ids);
  foreach v_start in array p_starts loop
    insert into public.events (club_id, kind, title, starts_at, ends_at, venue_id, notes, series_id)
      values (p_club_id, p_kind, btrim(p_title), v_start, v_start + make_interval(mins => p_minutes), p_venue_id,
              nullif(btrim(p_notes), ''), v_series)
      returning id into v_id;
    insert into public.event_teams (event_id, team_id) select v_id, t from unnest(coalesce(p_team_ids, '{}')) t;
    v_ids := v_ids || v_id;
  end loop;
  return v_ids;
end;
$$;

create or replace function public.update_event(
  p_event_id uuid, p_kind text, p_title text, p_team_ids uuid[], p_starts_at timestamptz, p_ends_at timestamptz, p_venue_id uuid, p_notes text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid := private.event_club(p_event_id);
begin
  if v_club is null or not private.can_coach(v_club) then raise exception 'not coach'; end if;
  perform private.assert_club_teams(v_club, p_team_ids);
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
begin
  if not private.can_coach(private.event_club(p_event_id)) then raise exception 'not coach'; end if;
  update public.events set cancelled_at = case when p_cancelled then coalesce(cancelled_at, now()) end where id = p_event_id;
end;
$$;

-- 點名：活動球隊目前名單上每個人都寫一筆（在 p_present 裡＝實到，其餘＝未到）。
-- 名單在點名當下凍結，之後轉隊不影響出席率。
create or replace function public.save_roll(p_event_id uuid, p_present uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_coach(private.event_club(p_event_id)) then raise exception 'not coach'; end if;
  if exists (select 1 from unnest(coalesce(p_present, '{}')) p(id) where not private.player_in_event(p_event_id, p.id)) then
    raise exception 'not on team';
  end if;
  insert into public.attendance (event_id, player_id, checked_in, updated_by)
    select distinct p_event_id, r.player_id, r.player_id = any (coalesce(p_present, '{}')), auth.uid()
    from public.event_teams et join public.effective_rosters r on r.team_id = et.team_id
    where et.event_id = p_event_id
    on conflict (event_id, player_id) do update
      set checked_in = excluded.checked_in, updated_by = excluded.updated_by, updated_at = now();
  update public.events set roll_taken_at = now() where id = p_event_id;
end;
$$;

-- 出席率：已點名、未取消的練習，每位球員每年的應到與實到次數
create or replace view public.player_attendance with (security_invoker = on) as
select a.player_id, extract(year from e.starts_at at time zone 'Europe/Zurich')::int as year,
       count(*)::int as expected, count(*) filter (where a.checked_in)::int as present
from public.attendance a
join public.events e on e.id = a.event_id
where e.kind = 'practice' and e.cancelled_at is null and e.roll_taken_at is not null
group by a.player_id, 2;
grant select on public.player_attendance to authenticated;

-- ---------- 公告 ----------

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  body text not null default '' check (char_length(body) <= 4000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index announcements_club_idx on public.announcements (club_id, created_at desc);

-- 沒有任何一筆＝全俱樂部
create table public.announcement_teams (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  primary key (announcement_id, team_id)
);
create index announcement_teams_team_idx on public.announcement_teams (team_id);

alter table public.announcements enable row level security;
alter table public.announcement_teams enable row level security;

create policy announcements_read on public.announcements for select to authenticated using (private.is_member(club_id));
-- 新增與修改走 save_announcement；教練可以直接刪除
create policy announcements_delete on public.announcements for delete to authenticated using (private.can_coach(club_id));
create policy announcement_teams_read on public.announcement_teams for select to authenticated
  using (private.is_member((select club_id from public.announcements a where a.id = announcement_id)));

create or replace function public.save_announcement(
  p_id uuid, p_club_id uuid, p_title text, p_body text, p_pinned boolean, p_team_ids uuid[]
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
begin
  if not private.can_coach(p_club_id) then raise exception 'not coach'; end if;
  perform private.assert_club_teams(p_club_id, p_team_ids);
  if v_id is null then
    insert into public.announcements (club_id, author_id, title, body, pinned)
      values (p_club_id, auth.uid(), btrim(p_title), coalesce(btrim(p_body), ''), coalesce(p_pinned, false))
      returning id into v_id;
  else
    update public.announcements
      set title = btrim(p_title), body = coalesce(btrim(p_body), ''), pinned = coalesce(p_pinned, false), updated_at = now()
      where id = v_id and club_id = p_club_id;
    if not found then raise exception 'not found'; end if;
    delete from public.announcement_teams where announcement_id = v_id;
  end if;
  insert into public.announcement_teams (announcement_id, team_id)
    select v_id, t from unnest(coalesce(p_team_ids, '{}')) t on conflict do nothing;
  return v_id;
end;
$$;

-- 打開公告列表時記下時間，用來算未讀
create or replace function public.mark_announcements_seen(p_club_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.club_members set announcements_seen_at = now() where club_id = p_club_id and user_id = auth.uid();
$$;

grant execute on function private.assert_club_teams(uuid, uuid[]) to authenticated;
revoke all on function private.assert_club_teams(uuid, uuid[]) from public, anon;
do $$
declare f text;
begin
  foreach f in array array[
    'public.create_events(uuid, text, text, uuid[], timestamptz[], int, uuid, text)',
    'public.update_event(uuid, text, text, uuid[], timestamptz, timestamptz, uuid, text)',
    'public.set_event_cancelled(uuid, boolean)', 'public.save_roll(uuid, uuid[])',
    'public.save_announcement(uuid, uuid, text, text, boolean, uuid[])', 'public.mark_announcements_seen(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
