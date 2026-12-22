-- 邀請碼與 QR code 一律以「成員」加入，權限進來後再調整。
-- 教練職員可以在「成員」與「教練職員」之間調整、指派負責球隊；管理員相關的更改仍只有管理員能做。

-- 已發出的邀請也改成成員；資料表不再接受其他身分
update public.invites set role = 'member' where role <> 'member';
alter table public.invites drop constraint invites_role_check;
alter table public.invites add constraint invites_role_check check (role = 'member');
alter table public.invites alter column role set default 'member';

-- p_role 只為了相容舊版 App 而保留：檢查格式，但不使用
create or replace function public.create_invite(p_club_id uuid, p_role text default 'member') returns public.invites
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
        values (v_code, p_club_id, 'member', auth.uid()) returning * into v_row;
      return v_row;
    exception when unique_violation then
    end;
  end loop;
end;
$$;

create or replace function public.set_member_role(p_club_id uuid, p_user_id uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- 同一個俱樂部的身分變更依序執行，避免兩位管理員同時降級後沒有管理員
  perform 1 from public.clubs where id = p_club_id for update;
  if not private.can_coach(p_club_id) then raise exception 'not coach'; end if;
  if p_role is null or p_role not in ('admin', 'staff', 'member') then raise exception 'invalid role'; end if;
  if not private.is_admin(p_club_id) and (
    p_role = 'admin'
    or exists (select 1 from public.club_members where club_id = p_club_id and user_id = p_user_id and role = 'admin')
  ) then raise exception 'not admin'; end if;
  update public.club_members set role = p_role where club_id = p_club_id and user_id = p_user_id;
  perform private.assert_has_admin(p_club_id);
end;
$$;

-- 管理員與教練職員都能設定；對象必須是這個俱樂部的教練職員或管理員
create or replace function public.set_team_staff(p_team_id uuid, p_user_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid := private.team_club(p_team_id);
begin
  if v_club is null or not private.can_coach(v_club) then raise exception 'not coach'; end if;
  if p_on then
    if not exists (select 1 from public.club_members where club_id = v_club and user_id = p_user_id and role in ('admin', 'staff')) then
      raise exception 'not staff';
    end if;
    insert into public.team_staff (team_id, user_id) values (p_team_id, p_user_id) on conflict do nothing;
  else
    delete from public.team_staff where team_id = p_team_id and user_id = p_user_id;
  end if;
end;
$$;
