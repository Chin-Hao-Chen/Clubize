-- 第 1 階段：個人名稱、俱樂部、成員、邀請。
-- 讀取由 RLS 限制在自己的俱樂部；成員與邀請的寫入一律透過下方的資料庫函式。

create schema if not exists private;

-- ---------- 資料表 ----------

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  created_at timestamptz not null default now()
);

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.club_members (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'player', 'parent')),
  joined_at timestamptz not null default now(),
  primary key (club_id, user_id)
);
create index club_members_user_idx on public.club_members (user_id);

create table public.invites (
  code text primary key check (code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'),
  club_id uuid not null references public.clubs (id) on delete cascade,
  role text not null check (role in ('admin', 'player', 'parent')),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  revoked_at timestamptz
);
create index invites_club_idx on public.invites (club_id);

-- 加入失敗的紀錄，用來擋下猜邀請碼（不對外開放讀寫）
create table public.join_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index join_attempts_user_idx on public.join_attempts (user_id, at);

-- ---------- 權限輔助函式（不對外開放） ----------

create or replace function private.is_member(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = auth.uid());
$$;

create or replace function private.is_admin(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.club_members m where m.club_id = p_club and m.user_id = auth.uid() and m.role = 'admin');
$$;

create or replace function private.shares_club(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.club_members a join public.club_members b on a.club_id = b.club_id
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------- RLS ----------

alter table public.profiles enable row level security;
alter table public.clubs enable row level security;
alter table public.club_members enable row level security;
alter table public.invites enable row level security;
alter table public.join_attempts enable row level security;

create policy profiles_read on public.profiles for select to authenticated
  using (user_id = auth.uid() or private.shares_club(user_id));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (user_id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy clubs_read on public.clubs for select to authenticated
  using (private.is_member(id));
create policy clubs_update on public.clubs for update to authenticated
  using (private.is_admin(id)) with check (private.is_admin(id));

create policy club_members_read on public.club_members for select to authenticated
  using (private.is_member(club_id));

create policy invites_read on public.invites for select to authenticated
  using (private.is_admin(club_id));

-- 管理員只能改俱樂部名稱
revoke update on public.clubs from authenticated;
grant update (name) on public.clubs to authenticated;

-- ---------- 資料庫函式 ----------

create or replace function public.create_club(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.clubs (name, created_by) values (btrim(p_name), auth.uid()) returning id into v_id;
  insert into public.club_members (club_id, user_id, role) values (v_id, auth.uid(), 'admin');
  return v_id;
end;
$$;

create or replace function public.create_invite(p_club_id uuid, p_role text) returns public.invites
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_row public.invites;
begin
  if not private.is_admin(p_club_id) then raise exception 'not admin'; end if;
  if p_role not in ('admin', 'player', 'parent') then raise exception 'invalid role'; end if;
  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
      into v_code from generate_series(1, 6);
    begin
      insert into public.invites (code, club_id, role, created_by)
        values (v_code, p_club_id, p_role, auth.uid()) returning * into v_row;
      return v_row;
    exception when unique_violation then
      -- 撞到既有邀請碼就重抽
    end;
  end loop;
end;
$$;

create or replace function public.revoke_invite(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid;
begin
  select club_id into v_club from public.invites where code = p_code;
  if v_club is null or not private.is_admin(v_club) then raise exception 'not admin'; end if;
  update public.invites set revoked_at = coalesce(revoked_at, now()) where code = p_code;
end;
$$;

-- 邀請碼無效時回傳 null（不丟錯誤，失敗紀錄才會留下）；一小時內失敗 10 次就暫時不能再試
create or replace function public.join_club(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g'));
  v_inv public.invites;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if (select count(*) from public.join_attempts
      where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    raise exception 'too many attempts';
  end if;
  select * into v_inv from public.invites
    where code = v_code and revoked_at is null and expires_at > now();
  if v_inv.code is null then
    insert into public.join_attempts (user_id) values (auth.uid());
    return null;
  end if;
  -- 已經是成員：不改原本的身分
  insert into public.club_members (club_id, user_id, role)
    values (v_inv.club_id, auth.uid(), v_inv.role)
    on conflict (club_id, user_id) do nothing;
  return v_inv.club_id;
end;
$$;

-- 改變後俱樂部若沒有管理員就擋下
create or replace function private.assert_has_admin(p_club uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.club_members where club_id = p_club and role = 'admin') then
    raise exception 'last admin';
  end if;
end;
$$;

create or replace function public.set_member_role(p_club_id uuid, p_user_id uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- 同一個俱樂部的身分變更依序執行，避免兩位管理員同時降級後沒有管理員
  perform 1 from public.clubs where id = p_club_id for update;
  if not private.is_admin(p_club_id) then raise exception 'not admin'; end if;
  if p_role not in ('admin', 'player', 'parent') then raise exception 'invalid role'; end if;
  update public.club_members set role = p_role where club_id = p_club_id and user_id = p_user_id;
  perform private.assert_has_admin(p_club_id);
end;
$$;

create or replace function public.remove_member(p_club_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.clubs where id = p_club_id for update;
  if p_user_id <> auth.uid() and not private.is_admin(p_club_id) then raise exception 'not admin'; end if;
  delete from public.club_members where club_id = p_club_id and user_id = p_user_id;
  perform private.assert_has_admin(p_club_id);
end;
$$;

revoke all on function private.assert_has_admin(uuid) from public, anon, authenticated;
revoke all on function public.create_club(text) from public, anon;
revoke all on function public.create_invite(uuid, text) from public, anon;
revoke all on function public.revoke_invite(text) from public, anon;
revoke all on function public.join_club(text) from public, anon;
revoke all on function public.set_member_role(uuid, uuid, text) from public, anon;
revoke all on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.create_club(text) to authenticated;
grant execute on function public.create_invite(uuid, text) to authenticated;
grant execute on function public.revoke_invite(text) to authenticated;
grant execute on function public.join_club(text) to authenticated;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
