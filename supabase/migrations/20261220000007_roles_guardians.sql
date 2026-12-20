-- 一人多角色與家長小孩：
-- 俱樂部身分只剩權限三選一（管理員／教練職員／成員）；球員本人與家長改由綁定關係判斷。
-- 綁定一律透過下方的資料庫函式，由教練處理；本人或家長可以自己解除。

-- ---------- 搬遷舊身分 ----------

alter table public.club_members drop constraint club_members_role_check;
alter table public.invites drop constraint invites_role_check;
update public.club_members set role = 'member' where role in ('player', 'parent');
update public.invites set role = 'member' where role in ('player', 'parent');
alter table public.club_members add constraint club_members_role_check check (role in ('admin', 'staff', 'member'));
alter table public.invites add constraint invites_role_check check (role in ('admin', 'staff', 'member'));

create or replace function public.create_invite(p_club_id uuid, p_role text) returns public.invites
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_row public.invites;
begin
  if not private.is_admin(p_club_id) then raise exception 'not admin'; end if;
  if p_role is null or p_role not in ('admin', 'staff', 'member') then raise exception 'invalid role'; end if;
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
  if p_role is null or p_role not in ('admin', 'staff', 'member') then raise exception 'invalid role'; end if;
  update public.club_members set role = p_role where club_id = p_club_id and user_id = p_user_id;
  perform private.assert_has_admin(p_club_id);
end;
$$;

-- ---------- 綁定 ----------

-- 這位使用者是不是這位球員所屬俱樂部（訪客俱樂部看代管的俱樂部）的成員
create or replace function private.member_of_player_club(p_player uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.player_clubs(p_player) c
    join public.club_members m on m.club_id = private.managing_club(c)
    where m.user_id = p_user
  );
$$;

create or replace function private.assert_can_link(p_player uuid, p_user uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.manages_player(p_player) then raise exception 'not coach'; end if;
  if p_user is not null and not private.member_of_player_club(p_player, p_user) then raise exception 'not member'; end if;
end;
$$;

-- 設定球員本人帳號；p_user_id 為 null 代表解除。同俱樂部裡一個人只能是一位球員本人
create or replace function public.link_player_user(p_player_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_can_link(p_player_id, p_user_id);
  if p_user_id is not null and exists (
    select 1 from public.players o
    where o.user_id = p_user_id and o.id <> p_player_id and o.merged_into is null
      and exists (select 1 from private.player_clubs(o.id) a join private.player_clubs(p_player_id) b on a = b)
  ) then raise exception 'already linked'; end if;
  update public.players set user_id = p_user_id where id = p_player_id;
end;
$$;

create or replace function public.add_guardian(p_player_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user_id is null then raise exception 'not member'; end if;
  perform private.assert_can_link(p_player_id, p_user_id);
  insert into public.player_guardians (player_id, user_id) values (p_player_id, p_user_id) on conflict do nothing;
end;
$$;

-- 教練可以移除任何家長；家長可以移除自己
create or replace function public.remove_guardian(p_player_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user_id is distinct from auth.uid() and not private.manages_player(p_player_id) then raise exception 'not coach'; end if;
  delete from public.player_guardians where player_id = p_player_id and user_id = p_user_id;
end;
$$;

-- 解除我與這位球員的所有綁定（本人或家長）
create or replace function public.unlink_me(p_player_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.player_guardians where player_id = p_player_id and user_id = auth.uid();
  update public.players set user_id = null where id = p_player_id and user_id = auth.uid();
end;
$$;

-- 名單上要顯示的關係：這個俱樂部成員是哪些（屬於本俱樂部的）球員的本人或家長。只有成員能查
create or replace function public.club_member_links(p_club_id uuid)
returns table (user_id uuid, player_id uuid, kind text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.id, 'self'
  from public.players p join public.club_members m on m.user_id = p.user_id and m.club_id = p_club_id
  where private.is_member(p_club_id) and p.merged_into is null
    and exists (select 1 from private.player_clubs(p.id) c where private.managing_club(c) = p_club_id)
  union all
  select g.user_id, g.player_id, 'guardian'
  from public.player_guardians g join public.club_members m on m.user_id = g.user_id and m.club_id = p_club_id
  where private.is_member(p_club_id)
    and exists (select 1 from private.player_clubs(g.player_id) c where private.managing_club(c) = p_club_id);
$$;

-- 家長表不再開放直接寫入
drop policy guardians_insert on public.player_guardians;
drop policy guardians_delete on public.player_guardians;
revoke insert, update, delete on public.player_guardians from authenticated, anon;

revoke all on function private.member_of_player_club(uuid, uuid) from public, anon;
revoke all on function private.assert_can_link(uuid, uuid) from public, anon, authenticated;
grant execute on function private.member_of_player_club(uuid, uuid) to authenticated;
revoke all on function public.link_player_user(uuid, uuid) from public, anon;
revoke all on function public.add_guardian(uuid, uuid) from public, anon;
revoke all on function public.remove_guardian(uuid, uuid) from public, anon;
revoke all on function public.unlink_me(uuid) from public, anon;
revoke all on function public.club_member_links(uuid) from public, anon;
grant execute on function public.club_member_links(uuid) to authenticated;
grant execute on function public.link_player_user(uuid, uuid) to authenticated;
grant execute on function public.add_guardian(uuid, uuid) to authenticated;
grant execute on function public.remove_guardian(uuid, uuid) to authenticated;
grant execute on function public.unlink_me(uuid) to authenticated;
