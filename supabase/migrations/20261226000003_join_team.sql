-- 新帳號 → 連結球員（自己新建免核准、連結已有的要核准）→ 申請加入球隊（要核准）。
-- 有連結球員的人可以回覆俱樂部任何一隊的練習；點名列出該隊球員，加上回覆「會來」的其他人。

-- ---------- 沒有球隊的球員 ----------

-- 球員屬於這個俱樂部：在它的球隊名單上，或不在任何名單上而由它建立
create or replace function private.player_in_club(p_player uuid, p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_club in (select private.player_clubs(p_player))
     and exists (select 1 from public.players where id = p_player and merged_into is null);
$$;

-- 這位使用者是不是這位球員的本人或家長
create or replace function private.linked_to(p_user uuid, p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.players where id = p_player and user_id = p_user)
      or exists (select 1 from public.player_guardians where player_id = p_player and user_id = p_user);
$$;
revoke all on function private.player_in_club(uuid, uuid), private.linked_to(uuid, uuid) from public, anon, authenticated;

create or replace function public.club_teamless_players(p_club_id uuid)
returns table (id uuid, first_name text, last_name text, bats text, throws text, user_id uuid)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, p.last_name, p.bats, p.throws, p.user_id
  from public.players p
  where private.is_member(p_club_id) and p.created_by_club = p_club_id and p.merged_into is null
    and not exists (select 1 from public.effective_rosters r where r.player_id = p.id);
$$;

-- 教練新增球員，先不分隊
create or replace function public.add_club_player(p_club_id uuid, p_first_name text, p_last_name text, p_bats text, p_throws text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.can_coach(p_club_id) then raise exception 'not coach'; end if;
  insert into public.players (first_name, last_name, bats, throws, created_by_club)
    values (btrim(p_first_name), coalesce(btrim(p_last_name), ''), p_bats, p_throws, p_club_id)
    returning id into v_id;
  return v_id;
end;
$$;

-- 成員新建自己或小孩的球員資料：還沒有球隊也沒有成績，不用核准，加入球隊時教練才核准
create or replace function public.create_my_player(p_club_id uuid, p_first_name text, p_last_name text, p_relation text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_first text := btrim(p_first_name);
  v_last text := coalesce(btrim(p_last_name), '');
  v_id uuid;
begin
  if p_relation is null or p_relation not in ('self', 'guardian') then raise exception 'invalid relation'; end if;
  if nullif(v_first, '') is null then raise exception 'name required'; end if;
  -- 鎖住自己的成員資料：連按兩次時第二次會等第一次做完，再看到已經建立的球員
  perform 1 from public.club_members where club_id = p_club_id and user_id = auth.uid() for update;
  if not found then raise exception 'not member'; end if;

  if p_relation = 'self' then
    if private.is_own_player_in_club(auth.uid(), p_club_id) then raise exception 'already player'; end if;
    if exists (select 1 from public.child_link_requests
               where requested_by = auth.uid() and club_id = p_club_id and status = 'pending' and relation = 'self') then
      raise exception 'self pending';
    end if;
  else
    select p.id into v_id from public.players p join public.player_guardians g on g.player_id = p.id and g.user_id = auth.uid()
      where lower(p.first_name) = lower(v_first) and lower(p.last_name) = lower(v_last) and private.player_in_club(p.id, p_club_id)
      limit 1;
    if v_id is not null then return v_id; end if;
  end if;

  insert into public.players (first_name, last_name, created_by_club, user_id)
    values (v_first, v_last, p_club_id, case when p_relation = 'self' then auth.uid() end)
    returning id into v_id;
  if p_relation = 'guardian' then
    insert into public.player_guardians (player_id, user_id) values (v_id, auth.uid());
  end if;
  return v_id;
end;
$$;

-- ---------- 連結已有的球員（可以還沒有球隊） ----------

alter table public.child_link_requests alter column team_id drop not null;

create or replace function public.request_player_link(p_club_id uuid, p_player_id uuid, p_relation text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.is_member(p_club_id) then raise exception 'not member'; end if;
  if p_relation is null or p_relation not in ('self', 'guardian') then raise exception 'invalid relation'; end if;
  if p_player_id is null or not private.player_in_club(p_player_id, p_club_id) then raise exception 'not in club'; end if;
  -- 本人：只看有沒有已經是本人（家長也可以再成為本人）；家長：已經是家長或本人都不用再申請
  if exists (select 1 from public.players where id = p_player_id and user_id = auth.uid())
     or (p_relation = 'guardian' and private.linked_to(auth.uid(), p_player_id)) then
    raise exception 'already linked';
  end if;
  if p_relation = 'self' then
    if exists (select 1 from public.players where id = p_player_id and user_id is not null) then raise exception 'player taken'; end if;
    if private.is_own_player_in_club(auth.uid(), p_club_id) then raise exception 'already player'; end if;
  end if;

  -- 重複送同一位：回傳同一筆
  select id into v_id from public.child_link_requests
    where requested_by = auth.uid() and status = 'pending' and relation = p_relation and player_id = p_player_id;
  if v_id is not null then return v_id; end if;
  if p_relation = 'self' and exists (
    select 1 from public.child_link_requests
    where requested_by = auth.uid() and club_id = p_club_id and status = 'pending' and relation = 'self'
  ) then raise exception 'self pending'; end if;

  insert into public.child_link_requests (club_id, requested_by, player_id, relation)
    values (p_club_id, auth.uid(), p_player_id, p_relation) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.decide_child_link(p_id uuid, p_approve boolean, p_jersey int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.child_link_requests;
  v_player uuid;
begin
  select * into r from public.child_link_requests where id = p_id for update;
  if r.id is null or not private.can_coach(r.club_id) then raise exception 'not coach'; end if;
  if r.status <> 'pending' then raise exception 'already decided'; end if;
  if p_approve then
    if not exists (select 1 from public.club_members where club_id = r.club_id and user_id = r.requested_by) then
      raise exception 'requester left';
    end if;
    if exists (select 1 from public.teams where id = r.team_id and archived_at is not null) then
      raise exception 'team archived';
    end if;
    if r.player_id is not null and not private.player_in_club(r.player_id, r.club_id) then raise exception 'not in club'; end if;
    if r.relation = 'self' and private.is_own_player_in_club(r.requested_by, r.club_id) then raise exception 'already player'; end if;
    v_player := r.player_id;
    if v_player is null then
      v_player := public.add_player(r.team_id, r.first_name, r.last_name, null, null, null, p_jersey);
    end if;
    if r.relation = 'self' then
      -- 送出之後可能已經被別人綁定：不蓋掉原本的綁定
      perform 1 from public.players where id = v_player and user_id is null for update;
      if not found then raise exception 'player taken'; end if;
      perform public.link_player_user(v_player, r.requested_by);
    else
      insert into public.player_guardians (player_id, user_id) values (v_player, r.requested_by) on conflict do nothing;
    end if;
  end if;
  update public.child_link_requests
    set status = case when p_approve then 'approved' else 'declined' end,
        decided_by = auth.uid(), decided_at = now()
    where id = p_id;
  return v_player;
end;
$$;

-- ---------- 申請加入球隊 ----------

create table public.team_join_requests (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  requested_by uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'cancelled')),
  decided_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index team_join_requests_one_pending on public.team_join_requests (team_id, player_id) where status = 'pending';
create index team_join_requests_club on public.team_join_requests (club_id, status);

alter table public.team_join_requests enable row level security;
revoke insert, update, delete on public.team_join_requests from anon, authenticated;
create policy team_join_requests_read on public.team_join_requests for select to authenticated
  using (requested_by = auth.uid() or private.can_coach(club_id) or private.answers_for(player_id));

create or replace function public.request_team_join(p_team_id uuid, p_player_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid := private.team_club(p_team_id);
  v_id uuid;
begin
  if v_club is null or not private.is_member(v_club) then raise exception 'not member'; end if;
  if not private.answers_for(p_player_id) then raise exception 'not linked'; end if;
  if not private.player_in_club(p_player_id, v_club) then raise exception 'not in club'; end if;
  if exists (select 1 from public.teams where id = p_team_id and archived_at is not null) then raise exception 'team archived'; end if;
  if exists (select 1 from public.effective_rosters where team_id = p_team_id and player_id = p_player_id) then
    raise exception 'already on team';
  end if;
  insert into public.team_join_requests (club_id, team_id, player_id, requested_by)
    values (v_club, p_team_id, p_player_id, auth.uid()) on conflict do nothing returning id into v_id;
  -- 已經有一筆待核准的（例如另一位家長送的）：回傳同一筆
  if v_id is null then
    select id into v_id from public.team_join_requests where team_id = p_team_id and player_id = p_player_id and status = 'pending';
  end if;
  return v_id;
end;
$$;

create or replace function public.cancel_team_join(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.team_join_requests set status = 'cancelled', decided_at = now()
    where id = p_id and status = 'pending' and (requested_by = auth.uid() or private.answers_for(player_id));
  if not found then raise exception 'not found'; end if;
end;
$$;

create or replace function public.decide_team_join(p_id uuid, p_approve boolean, p_jersey int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.team_join_requests;
begin
  select * into r from public.team_join_requests where id = p_id for update;
  if r.id is null or not private.can_coach(r.club_id) then raise exception 'not coach'; end if;
  if r.status <> 'pending' then raise exception 'already decided'; end if;
  if p_approve then
    if not exists (select 1 from public.club_members where club_id = r.club_id and user_id = r.requested_by) then
      raise exception 'requester left';
    end if;
    if not private.linked_to(r.requested_by, r.player_id) then raise exception 'not linked'; end if;
    if not private.player_in_club(r.player_id, r.club_id) then raise exception 'not in club'; end if;
    if exists (select 1 from public.teams where id = r.team_id and archived_at is not null) then raise exception 'team archived'; end if;
    perform public.add_existing_player(r.team_id, r.player_id, p_jersey);
  end if;
  update public.team_join_requests
    set status = case when p_approve then 'approved' else 'declined' end, decided_by = auth.uid(), decided_at = now()
    where id = p_id;
end;
$$;

-- ---------- 練習的回覆與點名 ----------

-- 這筆出席紀錄算不算進出席率：點名當下在名單上的人才算
alter table public.attendance add column on_roll boolean not null default false;
update public.attendance a set on_roll = true
  from public.events e where e.id = a.event_id and e.roll_taken_at is not null;

create or replace view public.player_attendance with (security_invoker = on) as
select a.player_id, extract(year from e.starts_at at time zone 'Europe/Zurich')::int as year,
       count(*)::int as expected, count(*) filter (where a.checked_in)::int as present
from public.attendance a
join public.events e on e.id = a.event_id
where e.kind = 'practice' and e.cancelled_at is null and e.roll_taken_at is not null and a.on_roll
group by a.player_id, 2;

-- 不在活動球隊上、但俱樂部的練習可以參加
create or replace function private.can_drop_in(p_event uuid, p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events e where e.id = p_event and e.kind = 'practice' and private.player_in_club(p_player, e.club_id));
$$;

-- 點名名單：活動球隊上的球員，加上練習時回覆會來（或已經點到）的其他人
create or replace function private.on_roll_players(p_event uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.player_id from public.event_teams et join public.effective_rosters r on r.team_id = et.team_id where et.event_id = p_event
  union
  select a.player_id from public.attendance a join public.events e on e.id = a.event_id
  where a.event_id = p_event and e.kind = 'practice' and (a.rsvp = 'yes' or a.checked_in);
$$;
revoke all on function private.can_drop_in(uuid, uuid), private.on_roll_players(uuid) from public, anon, authenticated;

create or replace function public.set_rsvp(p_event_id uuid, p_player_id uuid, p_rsvp text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_team boolean := private.player_in_event(p_event_id, p_player_id);
begin
  if p_rsvp not in ('yes', 'no', 'maybe') then raise exception 'invalid rsvp'; end if;
  if not (private.answers_for(p_player_id) or private.can_coach(private.event_club(p_event_id))) then raise exception 'not allowed'; end if;
  if not v_team and not private.can_drop_in(p_event_id, p_player_id) then raise exception 'not on team'; end if;
  insert into public.attendance (event_id, player_id, rsvp, reason, updated_by)
    values (p_event_id, p_player_id, p_rsvp, nullif(btrim(p_reason), ''), auth.uid())
    on conflict (event_id, player_id) do update
      set rsvp = excluded.rsvp, reason = excluded.reason, updated_by = excluded.updated_by, updated_at = now();
  -- 點名之後，外隊的人改口會跟著進出名單；已經點到的人不受影響
  if not v_team then
    update public.attendance a set on_roll = a.checked_in or a.rsvp = 'yes'
      from public.events e
      where e.id = a.event_id and e.roll_taken_at is not null and a.event_id = p_event_id and a.player_id = p_player_id;
  end if;
end;
$$;

create or replace function public.set_check_in(p_event_id uuid, p_player_id uuid, p_present boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_coach(private.event_club(p_event_id)) then raise exception 'not coach'; end if;
  if p_player_id not in (select private.on_roll_players(p_event_id)) then raise exception 'not on team'; end if;
  insert into public.attendance (event_id, player_id, checked_in, on_roll, updated_by)
    values (p_event_id, p_player_id, p_present, true, auth.uid())
    on conflict (event_id, player_id) do update
      set checked_in = excluded.checked_in, on_roll = true, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

create or replace function public.save_roll(p_event_id uuid, p_present uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_roll uuid[];
begin
  if not private.can_coach(private.event_club(p_event_id)) then raise exception 'not coach'; end if;
  v_roll := array(select private.on_roll_players(p_event_id));
  if exists (select 1 from unnest(coalesce(p_present, '{}')) p(id) where p.id <> all (v_roll)) then
    raise exception 'not on team';
  end if;
  insert into public.attendance (event_id, player_id, checked_in, on_roll, updated_by)
    select p_event_id, r.id, r.id = any (coalesce(p_present, '{}')), true, auth.uid() from unnest(v_roll) r(id)
    on conflict (event_id, player_id) do update
      set checked_in = excluded.checked_in, on_roll = true, updated_by = excluded.updated_by, updated_at = now();
  update public.events set roll_taken_at = now() where id = p_event_id;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.club_teamless_players(uuid)', 'public.add_club_player(uuid, text, text, text, text)',
    'public.create_my_player(uuid, text, text, text)', 'public.request_player_link(uuid, uuid, text)',
    'public.request_team_join(uuid, uuid)', 'public.cancel_team_join(uuid)', 'public.decide_team_join(uuid, boolean, int)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
