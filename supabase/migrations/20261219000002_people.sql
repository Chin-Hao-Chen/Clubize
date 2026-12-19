-- 共享資料（一）：俱樂部（含訪客俱樂部與認領）、職員、球隊、球員（每人一筆）、名單與轉隊、重複球員合併。
-- 俱樂部、球隊、球員姓名、名單對所有登入者公開；私人資料只給「管理這位球員的俱樂部」的管理員與教練。
-- 寫入多半透過下方的資料庫函式，直接寫入只開放少數欄位。

-- ---------- 俱樂部與成員 ----------

alter table public.clubs
  add column status text not null default 'active' check (status in ('active', 'guest')),
  add column guest_of uuid references public.clubs (id) on delete set null,
  add column claim_requested_by uuid references auth.users (id) on delete set null,
  add constraint clubs_guest_has_owner check (status = 'active' or guest_of is not null);

-- 認領碼另外存，才不會因為俱樂部公開而被看到
create table public.club_claim_codes (
  club_id uuid primary key references public.clubs (id) on delete cascade,
  code text not null unique check (code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$')
);

alter table public.club_members drop constraint club_members_role_check;
alter table public.club_members
  add constraint club_members_role_check check (role in ('admin', 'staff', 'player', 'parent')),
  add column title text check (char_length(title) <= 40);
alter table public.invites drop constraint invites_role_check;
alter table public.invites add constraint invites_role_check check (role in ('admin', 'staff', 'player', 'parent'));

-- ---------- 球隊與球員 ----------

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  short_name text check (char_length(short_name) <= 12),
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index teams_club_idx on public.teams (club_id);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (char_length(btrim(first_name)) between 1 and 40),
  last_name text not null default '' check (char_length(last_name) <= 40),
  birth_year int check (birth_year between 1900 and 2100),
  bats text check (bats in ('R', 'L', 'S')),
  throws text check (throws in ('R', 'L')),
  user_id uuid references auth.users (id) on delete set null,
  created_by_club uuid references public.clubs (id) on delete set null,
  merged_into uuid references public.players (id),
  created_at timestamptz not null default now()
);
create index players_user_idx on public.players (user_id);

create table public.player_private (
  player_id uuid primary key references public.players (id) on delete cascade,
  birth_date date,
  phone text check (char_length(phone) <= 30),
  email text check (char_length(email) <= 120)
);

create table public.player_guardians (
  player_id uuid not null references public.players (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, user_id)
);
create index player_guardians_user_idx on public.player_guardians (user_id);

-- 隊員關係：end_date 為 null 代表現役；轉隊＝結束舊的、新增一筆
create table public.roster_memberships (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  jersey_number int check (jersey_number between 0 and 999),
  position text check (char_length(position) <= 10),
  start_date date not null default current_date,
  end_date date
);
create index roster_player_idx on public.roster_memberships (player_id) where end_date is null;
create index roster_team_idx on public.roster_memberships (team_id) where end_date is null;
create unique index roster_one_active_per_team on public.roster_memberships (player_id, team_id) where end_date is null;

create table public.transfer_requests (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  from_club uuid not null references public.clubs (id) on delete cascade,
  to_club uuid not null references public.clubs (id) on delete cascade,
  to_team uuid not null references public.teams (id) on delete cascade,
  jersey_number int check (jersey_number between 0 and 999),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index transfer_player_idx on public.transfer_requests (player_id) where status = 'pending';

create table public.player_merge_requests (
  id uuid primary key default gen_random_uuid(),
  keep_player uuid not null references public.players (id) on delete cascade,
  drop_player uuid not null references public.players (id) on delete cascade,
  requested_by_club uuid not null references public.clubs (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  check (keep_player <> drop_player)
);

-- ---------- 權限輔助函式 ----------

-- 訪客俱樂部由建立它的俱樂部代管
create or replace function private.managing_club(p_club uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case when c.status = 'guest' then c.guest_of else c.id end from public.clubs c where c.id = p_club;
$$;

-- 管理員或教練（訪客俱樂部看代管的俱樂部）
create or replace function private.can_coach(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.club_members m
    where m.club_id = private.managing_club(p_club) and m.user_id = auth.uid() and m.role in ('admin', 'staff')
  );
$$;

-- 實際名單（查詢當下套用規則）：轉隊申請超過 14 天沒回應就算生效——
-- 原俱樂部的那筆不算，改算在新球隊；不需要排程
-- 已逾期、視為生效的轉隊（轉隊申請本身不公開，這裡只給出名單需要的欄位）
create or replace function private.auto_transfers()
returns table (player_id uuid, from_club uuid, to_team uuid, jersey_number int)
language sql stable security definer set search_path = '' as $$
  select q.player_id, q.from_club, q.to_team, q.jersey_number from public.transfer_requests q
  where q.status = 'pending' and q.created_at < now() - interval '14 days';
$$;

create or replace view public.effective_rosters with (security_invoker = on) as
select r.player_id, r.team_id, r.jersey_number, r.position, false as auto_transfer
from public.roster_memberships r join public.teams t on t.id = r.team_id
where r.end_date is null
  and not exists (select 1 from private.auto_transfers() a where a.player_id = r.player_id and a.from_club = t.club_id)
union all
select a.player_id, a.to_team, a.jersey_number, null, true from private.auto_transfers() a;
grant select on public.effective_rosters to authenticated;

-- 目前「擁有」這位球員的俱樂部：實際名單所在的俱樂部；不在任何名單上時，算建立他的俱樂部
create or replace function private.player_clubs(p_player uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  with active as (
    select t.club_id from public.effective_rosters r join public.teams t on t.id = r.team_id
    where r.player_id = p_player
  )
  select club_id from active
  union
  select p.created_by_club from public.players p
  where p.id = p_player and p.created_by_club is not null and not exists (select 1 from active);
$$;

create or replace function private.manages_player(p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.player_clubs(p_player) c where private.can_coach(c));
$$;

grant execute on all functions in schema private to authenticated;
revoke all on all functions in schema private from public, anon;

-- ---------- RLS ----------

alter table public.club_claim_codes enable row level security;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.player_private enable row level security;
alter table public.player_guardians enable row level security;
alter table public.roster_memberships enable row level security;
alter table public.transfer_requests enable row level security;
alter table public.player_merge_requests enable row level security;

-- 俱樂部名稱公開（對手、聯賽都需要）
drop policy clubs_read on public.clubs;
create policy clubs_read on public.clubs for select to authenticated using (true);

create policy claim_codes_read on public.club_claim_codes for select to authenticated
  using (exists (select 1 from public.clubs c where c.id = club_id and c.status = 'guest' and private.is_admin(c.guest_of)));

create policy teams_read on public.teams for select to authenticated using (true);
create policy players_read on public.players for select to authenticated using (true);
create policy players_update on public.players for update to authenticated
  using (private.manages_player(id)) with check (private.manages_player(id));
create policy roster_read on public.roster_memberships for select to authenticated using (true);

create policy player_private_read on public.player_private for select to authenticated
  using (private.manages_player(player_id));
create policy player_private_insert on public.player_private for insert to authenticated
  with check (private.manages_player(player_id));
create policy player_private_update on public.player_private for update to authenticated
  using (private.manages_player(player_id)) with check (private.manages_player(player_id));

create policy guardians_read on public.player_guardians for select to authenticated
  using (user_id = auth.uid() or private.manages_player(player_id));
create policy guardians_insert on public.player_guardians for insert to authenticated
  with check (private.manages_player(player_id));
create policy guardians_delete on public.player_guardians for delete to authenticated
  using (private.manages_player(player_id));

create policy transfers_read on public.transfer_requests for select to authenticated
  using (private.can_coach(from_club) or private.can_coach(to_club));
create policy merges_read on public.player_merge_requests for select to authenticated
  using (private.manages_player(keep_player) or private.manages_player(drop_player));

-- 球員只能改基本資料欄位
revoke update on public.players from authenticated;
grant update (first_name, last_name, birth_year, bats, throws) on public.players to authenticated;

-- ---------- 資料庫函式 ----------

-- 第 1 階段的兩個函式加上「教練／職員」
create or replace function public.create_invite(p_club_id uuid, p_role text) returns public.invites
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_row public.invites;
begin
  if not private.is_admin(p_club_id) then raise exception 'not admin'; end if;
  if p_role not in ('admin', 'staff', 'player', 'parent') then raise exception 'invalid role'; end if;
  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
      into v_code from generate_series(1, 6);
    begin
      insert into public.invites (code, club_id, role, created_by)
        values (v_code, p_club_id, p_role, auth.uid()) returning * into v_row;
      return v_row;
    exception when unique_violation then
    end;
  end loop;
end;
$$;

create or replace function public.set_member_role(p_club_id uuid, p_user_id uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.clubs where id = p_club_id for update;
  if not private.is_admin(p_club_id) then raise exception 'not admin'; end if;
  if p_role not in ('admin', 'staff', 'player', 'parent') then raise exception 'invalid role'; end if;
  update public.club_members set role = p_role where club_id = p_club_id and user_id = p_user_id;
  perform private.assert_has_admin(p_club_id);
end;
$$;

create or replace function public.set_member_title(p_club_id uuid, p_user_id uuid, p_title text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin(p_club_id) then raise exception 'not admin'; end if;
  update public.club_members set title = nullif(btrim(p_title), '')
    where club_id = p_club_id and user_id = p_user_id;
end;
$$;

create or replace function public.create_team(p_club_id uuid, p_name text, p_short_name text, p_color text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.can_coach(p_club_id) then raise exception 'not coach'; end if;
  insert into public.teams (club_id, name, short_name, color)
    values (p_club_id, btrim(p_name), nullif(btrim(p_short_name), ''), p_color) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.add_player(
  p_team_id uuid, p_first_name text, p_last_name text, p_birth_year int, p_bats text, p_throws text, p_jersey int
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid;
  v_id uuid;
begin
  select club_id into v_club from public.teams where id = p_team_id;
  if v_club is null or not private.can_coach(v_club) then raise exception 'not coach'; end if;
  insert into public.players (first_name, last_name, birth_year, bats, throws, created_by_club)
    values (btrim(p_first_name), coalesce(btrim(p_last_name), ''), p_birth_year, p_bats, p_throws, v_club)
    returning id into v_id;
  insert into public.roster_memberships (player_id, team_id, jersey_number) values (v_id, p_team_id, p_jersey);
  return v_id;
end;
$$;

-- 把已存在的球員加進名單：他目前屬於其他俱樂部時送出轉隊申請（回傳 pending），否則直接加入（回傳 added）
create or replace function public.add_existing_player(p_team_id uuid, p_player_id uuid, p_jersey int) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid;
  v_from uuid;
begin
  select club_id into v_club from public.teams where id = p_team_id;
  if v_club is null or not private.can_coach(v_club) then raise exception 'not coach'; end if;
  if exists (select 1 from public.transfer_requests where player_id = p_player_id and status = 'pending') then
    raise exception 'transfer pending';
  end if;
  -- 他目前在其他俱樂部的（實際）名單上：要送轉隊申請
  select t.club_id into v_from from public.effective_rosters r join public.teams t on t.id = r.team_id
    where r.player_id = p_player_id and private.managing_club(t.club_id) <> private.managing_club(v_club)
    limit 1;
  if v_from is not null then
    insert into public.transfer_requests (player_id, from_club, to_club, to_team, jersey_number, requested_by)
      values (p_player_id, v_from, v_club, p_team_id, p_jersey, auth.uid());
    return 'pending';
  end if;
  insert into public.roster_memberships (player_id, team_id, jersey_number)
    values (p_player_id, p_team_id, p_jersey) on conflict do nothing;
  return 'added';
end;
$$;

-- 原俱樂部同意或拒絕；超過 14 天後，新俱樂部也可以直接完成
create or replace function public.decide_transfer(p_request_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.transfer_requests;
begin
  select * into q from public.transfer_requests where id = p_request_id for update;
  if q.id is null or q.status <> 'pending' then raise exception 'not pending'; end if;
  if not (private.can_coach(q.from_club)
          or (p_approve and private.can_coach(q.to_club) and q.created_at < now() - interval '14 days')) then
    raise exception 'not allowed';
  end if;
  if p_approve then
    -- 原俱樂部必須仍擁有這位球員（逾期自動生效的情況，新俱樂部已經算擁有）
    if not exists (select 1 from private.player_clubs(q.player_id) c where c in (q.from_club, q.to_club)) then
      raise exception 'not owner';
    end if;
    update public.roster_memberships r set end_date = current_date
      from public.teams t where t.id = r.team_id and t.club_id = q.from_club
        and r.player_id = q.player_id and r.end_date is null;
    insert into public.roster_memberships (player_id, team_id, jersey_number)
      values (q.player_id, q.to_team, q.jersey_number) on conflict do nothing;
  end if;
  update public.transfer_requests
    set status = case when p_approve then 'approved' else 'rejected' end, decided_at = now()
    where id = p_request_id;
  if p_approve then
    update public.transfer_requests set status = 'rejected', decided_at = now()
      where player_id = q.player_id and status = 'pending' and id <> p_request_id;
  end if;
end;
$$;

create or replace function private.new_claim_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
      into v_code from generate_series(1, 6);
    exit when not exists (select 1 from public.club_claim_codes where code = v_code);
  end loop;
  return v_code;
end;
$$;

-- 對手還沒用 Clubize：建立由自己俱樂部代管的訪客俱樂部
create or replace function public.create_guest_club(p_name text, p_for_club uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.can_coach(p_for_club) then raise exception 'not coach'; end if;
  if (select status from public.clubs where id = p_for_club) <> 'active' then raise exception 'not allowed'; end if;
  insert into public.clubs (name, created_by, status, guest_of)
    values (btrim(p_name), auth.uid(), 'guest', p_for_club) returning id into v_id;
  insert into public.club_claim_codes (club_id, code) values (v_id, private.new_claim_code());
  return v_id;
end;
$$;

create or replace function public.request_claim(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if (select count(*) from public.join_attempts where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    raise exception 'too many attempts';
  end if;
  select club_id into v_club from public.club_claim_codes
    where code = upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g'));
  if v_club is null then
    insert into public.join_attempts (user_id) values (auth.uid());
    raise exception 'invite invalid';
  end if;
  update public.clubs set claim_requested_by = auth.uid() where id = v_club and status = 'guest';
  return v_club;
end;
$$;

-- 代管俱樂部的管理員核可：訪客俱樂部轉成一般俱樂部，申請人成為管理員，代管權限隨之結束
create or replace function public.approve_claim(p_club_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.clubs;
begin
  select * into c from public.clubs where id = p_club_id for update;
  if c.id is null or c.status <> 'guest' or not private.is_admin(c.guest_of) then raise exception 'not admin'; end if;
  if c.claim_requested_by is null then raise exception 'no claim'; end if;
  -- 原俱樂部借給訪客隊的球員（不是訪客隊自己建立的）先退出名單，私人資料不會跟著轉過去
  update public.roster_memberships r set end_date = current_date
    from public.teams t, public.players p
    where t.id = r.team_id and t.club_id = p_club_id and p.id = r.player_id
      and r.end_date is null and p.created_by_club is distinct from p_club_id;
  update public.transfer_requests set status = 'rejected', decided_at = now()
    where status = 'pending' and (from_club = p_club_id or to_club = p_club_id);
  update public.clubs set status = 'active', guest_of = null, claim_requested_by = null where id = p_club_id;
  insert into public.club_members (club_id, user_id, role) values (p_club_id, c.claim_requested_by, 'admin')
    on conflict (club_id, user_id) do update set role = 'admin';
  delete from public.club_claim_codes where club_id = p_club_id;
end;
$$;

-- 合併兩筆其實是同一人的球員：資料都併到 keep，drop 標記 merged_into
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
  update public.players set merged_into = p_keep where id = p_drop;
  update public.players set user_id = coalesce(user_id, (select user_id from public.players where id = p_drop)) where id = p_keep;
end;
$$;

create or replace function public.request_player_merge(p_keep uuid, p_drop uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid;
begin
  select c into v_club from private.player_clubs(p_keep) c where private.can_coach(c) limit 1;
  if v_club is null then raise exception 'not coach'; end if;
  if (select merged_into from public.players where id = p_drop) is not null then raise exception 'already merged'; end if;
  if private.manages_player(p_drop) then
    perform private.merge_players(p_keep, p_drop);
    insert into public.player_merge_requests (keep_player, drop_player, requested_by_club, status)
      values (p_keep, p_drop, v_club, 'approved');
    return 'approved';
  end if;
  insert into public.player_merge_requests (keep_player, drop_player, requested_by_club)
    values (p_keep, p_drop, v_club);
  return 'pending';
end;
$$;

create or replace function public.approve_player_merge(p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.player_merge_requests;
begin
  select * into q from public.player_merge_requests where id = p_request_id for update;
  if q.id is null or q.status <> 'pending' then raise exception 'not pending'; end if;
  if not private.manages_player(q.drop_player) then raise exception 'not allowed'; end if;
  perform private.merge_players(q.keep_player, q.drop_player);
  update public.player_merge_requests set status = 'approved' where id = p_request_id;
end;
$$;

revoke all on function private.merge_players(uuid, uuid) from public, anon, authenticated;
revoke all on function private.new_claim_code() from public, anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'public.set_member_title(uuid, uuid, text)', 'public.create_team(uuid, text, text, text)',
    'public.add_player(uuid, text, text, int, text, text, int)', 'public.add_existing_player(uuid, uuid, int)',
    'public.decide_transfer(uuid, boolean)', 'public.create_guest_club(text, uuid)', 'public.request_claim(text)',
    'public.approve_claim(uuid)', 'public.request_player_merge(uuid, uuid)', 'public.approve_player_merge(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
