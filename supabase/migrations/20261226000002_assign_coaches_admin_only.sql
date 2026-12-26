-- 只有管理員能指派或移除負責教練（負責教練能改該隊縮寫，不能讓教練自己指派自己）。
-- 對象仍必須是這個俱樂部的教練職員或管理員；已經指派的不變。
create or replace function public.set_team_staff(p_team_id uuid, p_user_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid := private.team_club(p_team_id);
begin
  if v_club is null or not private.is_admin(v_club) then raise exception 'not admin'; end if;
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
