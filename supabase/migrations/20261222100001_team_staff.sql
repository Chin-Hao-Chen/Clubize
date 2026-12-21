-- 每隊負責教練：只用來在球隊頁與首頁顯示「誰帶這一隊」，權限仍以俱樂部層級（admin／staff）為準。
create table public.team_staff (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
alter table public.team_staff enable row level security;
revoke insert, update, delete on public.team_staff from anon, authenticated;

create policy team_staff_read on public.team_staff for select to authenticated
  using (private.is_member(private.team_club(team_id)));

-- 只有管理員能設定；對象必須是這個俱樂部的教練職員或管理員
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
revoke all on function public.set_team_staff(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_team_staff(uuid, uuid, boolean) to authenticated;

-- 離開俱樂部或降為一般成員時，自動不再是負責教練
create or replace function private.clear_team_staff() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.team_staff s using public.teams t
  where s.team_id = t.id and t.club_id = old.club_id and s.user_id = old.user_id;
  return null;
end;
$$;
create trigger club_members_clear_team_staff_on_delete after delete on public.club_members
  for each row execute function private.clear_team_staff();
create trigger club_members_clear_team_staff_on_demote after update of role on public.club_members
  for each row when (new.role = 'member' and old.role <> 'member') execute function private.clear_team_staff();
