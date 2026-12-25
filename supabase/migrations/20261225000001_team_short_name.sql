-- 球隊縮寫（例如 NLA、1LG、U15）：最多 3 個字，由管理員與該隊負責教練修改。
alter table public.teams drop constraint teams_short_name_check;
alter table public.teams add constraint teams_short_name_check check (char_length(short_name) <= 3);

create or replace function public.set_team_short_name(p_team_id uuid, p_short_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_club uuid := private.team_club(p_team_id);
begin
  if v_club is null or not (
    private.is_admin(v_club)
    or (private.can_coach(v_club)
      and exists (select 1 from public.team_staff where team_id = p_team_id and user_id = auth.uid()))
  ) then raise exception 'not head coach'; end if;
  -- 空白等於清空，畫面會改顯示隊名第一個字
  update public.teams set short_name = nullif(upper(btrim(p_short_name)), '') where id = p_team_id;
end;
$$;
revoke all on function public.set_team_short_name(uuid, text) from public, anon;
grant execute on function public.set_team_short_name(uuid, text) to authenticated;
