-- 家長新增小孩：先從球隊名單選自己的小孩，名單上沒有才輸入名字；送出後由教練或管理員核准。
create table public.child_link_requests (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  requested_by uuid not null references auth.users (id) on delete cascade,
  player_id uuid references public.players (id) on delete cascade,
  first_name text check (char_length(btrim(first_name)) between 1 and 40),
  last_name text check (char_length(last_name) <= 40),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'cancelled')),
  decided_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  -- 選名單上的球員，或輸入新名字，二擇一
  check ((player_id is not null and first_name is null and last_name is null) or (player_id is null and first_name is not null))
);
create unique index child_link_requests_one_pending on public.child_link_requests (requested_by, player_id) where status = 'pending' and player_id is not null;
create index child_link_requests_club on public.child_link_requests (club_id, status);

alter table public.child_link_requests enable row level security;
revoke insert, update, delete on public.child_link_requests from anon, authenticated;

create policy child_link_requests_read on public.child_link_requests for select to authenticated
  using (requested_by = auth.uid() or private.can_coach(club_id));

create or replace function public.request_child_link(p_team_id uuid, p_player_id uuid, p_first_name text, p_last_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid := private.team_club(p_team_id);
  v_id uuid;
begin
  if v_club is null or not private.is_member(v_club) then raise exception 'not member'; end if;
  if p_player_id is not null then
    if p_first_name is not null or p_last_name is not null then raise exception 'pick or type'; end if;
    if not exists (select 1 from public.effective_rosters where team_id = p_team_id and player_id = p_player_id) then
      raise exception 'not on team';
    end if;
    if exists (select 1 from public.player_guardians where player_id = p_player_id and user_id = auth.uid())
       or exists (select 1 from public.players where id = p_player_id and user_id = auth.uid()) then
      raise exception 'already linked';
    end if;
    select id into v_id from public.child_link_requests
      where requested_by = auth.uid() and player_id = p_player_id and status = 'pending';
    if v_id is not null then return v_id; end if;
    insert into public.child_link_requests (club_id, team_id, requested_by, player_id)
      values (v_club, p_team_id, auth.uid(), p_player_id) returning id into v_id;
  else
    if nullif(btrim(p_first_name), '') is null then raise exception 'name required'; end if;
    select id into v_id from public.child_link_requests
      where requested_by = auth.uid() and team_id = p_team_id and status = 'pending' and player_id is null
        and lower(first_name) = lower(btrim(p_first_name)) and lower(last_name) = lower(coalesce(btrim(p_last_name), ''));
    if v_id is not null then return v_id; end if;
    insert into public.child_link_requests (club_id, team_id, requested_by, first_name, last_name)
      values (v_club, p_team_id, auth.uid(), btrim(p_first_name), coalesce(btrim(p_last_name), '')) returning id into v_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.cancel_child_link(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.child_link_requests set status = 'cancelled', decided_at = now()
    where id = p_id and requested_by = auth.uid() and status = 'pending';
  if not found then raise exception 'not found'; end if;
end;
$$;

-- 核准：選名單的 → 成為家長；新名字 → 建立球員、加入這隊名單、成為家長。回傳球員 id（拒絕時回傳 null）。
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
    v_player := r.player_id;
    if v_player is null then
      v_player := public.add_player(r.team_id, r.first_name, r.last_name, null, null, null, p_jersey);
    end if;
    insert into public.player_guardians (player_id, user_id) values (v_player, r.requested_by) on conflict do nothing;
  end if;
  update public.child_link_requests
    set status = case when p_approve then 'approved' else 'declined' end,
        decided_by = auth.uid(), decided_at = now()
    where id = p_id;
  return v_player;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.request_child_link(uuid, uuid, text, text)', 'public.cancel_child_link(uuid)', 'public.decide_child_link(uuid, boolean, int)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
