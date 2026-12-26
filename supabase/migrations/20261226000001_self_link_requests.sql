-- 球員本人也走「新增小孩」的請求：relation 記下是本人還是家長，核准時依此綁定。
alter table public.child_link_requests
  add column relation text not null default 'guardian' check (relation in ('self', 'guardian'));

drop index public.child_link_requests_one_pending;
create unique index child_link_requests_one_pending on public.child_link_requests (requested_by, player_id, relation)
  where status = 'pending' and player_id is not null;
-- 同一個俱樂部只能有一筆待核准的本人請求
create unique index child_link_requests_one_self on public.child_link_requests (requested_by, club_id)
  where status = 'pending' and relation = 'self';

-- 這位使用者是不是這個俱樂部某位球員的本人
create or replace function private.is_own_player_in_club(p_user uuid, p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.players p
    where p.user_id = p_user and p.merged_into is null and p_club in (select private.player_clubs(p.id))
  );
$$;
revoke all on function private.is_own_player_in_club(uuid, uuid) from public, anon, authenticated;

-- 多一個參數；預設值讓舊版 App（四個參數）照常當作家長
drop function public.request_child_link(uuid, uuid, text, text);
create function public.request_child_link(
  p_team_id uuid, p_player_id uuid, p_first_name text, p_last_name text, p_relation text default 'guardian'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid := private.team_club(p_team_id);
  v_first text := btrim(p_first_name);
  v_last text := coalesce(btrim(p_last_name), '');
  v_id uuid;
begin
  if v_club is null or not private.is_member(v_club) then raise exception 'not member'; end if;
  if p_relation is null or p_relation not in ('self', 'guardian') then raise exception 'invalid relation'; end if;
  if p_player_id is not null then
    if p_first_name is not null or p_last_name is not null then raise exception 'pick or type'; end if;
    if not exists (select 1 from public.effective_rosters where team_id = p_team_id and player_id = p_player_id) then
      raise exception 'not on team';
    end if;
    -- 本人：只看有沒有已經是本人（家長也可以再成為本人）；家長：已經是家長或本人都不用再申請
    if exists (select 1 from public.players where id = p_player_id and user_id = auth.uid())
       or (p_relation = 'guardian'
           and exists (select 1 from public.player_guardians where player_id = p_player_id and user_id = auth.uid())) then
      raise exception 'already linked';
    end if;
    if p_relation = 'self' and exists (select 1 from public.players where id = p_player_id and user_id is not null) then
      raise exception 'player taken';
    end if;
  elsif nullif(v_first, '') is null then
    raise exception 'name required';
  end if;
  if p_relation = 'self' and private.is_own_player_in_club(auth.uid(), v_club) then raise exception 'already player'; end if;

  -- 重複送同一位：回傳同一筆
  select id into v_id from public.child_link_requests
    where requested_by = auth.uid() and status = 'pending' and relation = p_relation
      and case when p_player_id is not null then player_id = p_player_id
               else team_id = p_team_id and player_id is null and lower(first_name) = lower(v_first) and lower(last_name) = lower(v_last) end;
  if v_id is not null then return v_id; end if;
  if p_relation = 'self' and exists (
    select 1 from public.child_link_requests
    where requested_by = auth.uid() and club_id = v_club and status = 'pending' and relation = 'self'
  ) then raise exception 'self pending'; end if;

  insert into public.child_link_requests (club_id, team_id, requested_by, player_id, first_name, last_name, relation)
    values (v_club, p_team_id, auth.uid(), p_player_id,
            case when p_player_id is null then v_first end, case when p_player_id is null then v_last end, p_relation)
    returning id into v_id;
  return v_id;
end;
$$;

-- 核准：新名字先建立球員並加入這隊名單，再依關係綁定成本人或家長。回傳球員 id（拒絕時回傳 null）。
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

revoke all on function public.request_child_link(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.request_child_link(uuid, uuid, text, text, text) to authenticated;
