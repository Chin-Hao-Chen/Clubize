-- 刪除自己的帳號（App Store 規則 5.1.1(v)）。唯一管理員要先把管理員交給別人。
-- 球員資料（成績、出席）留給球隊，只解除與這個帳號的連結。
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_club uuid;
  v_heir uuid;
begin
  if v_me is null then raise exception 'not signed in'; end if;
  -- 依序鎖住我所在的俱樂部，避免兩位管理員同時刪帳號後沒有管理員
  perform 1 from public.clubs c join public.club_members m on m.club_id = c.id where m.user_id = v_me order by c.id for update of c;
  if exists (
    select 1 from public.club_members m
    where m.user_id = v_me and m.role = 'admin'
      and not exists (select 1 from public.club_members o where o.club_id = m.club_id and o.role = 'admin' and o.user_id <> v_me)
  ) then raise exception 'last admin'; end if;

  -- 俱樂部與邀請的建立者欄位不能空白：轉給該俱樂部的另一位管理員
  for v_club in select id from public.clubs where created_by = v_me loop
    select user_id into v_heir from public.club_members where club_id = v_club and role = 'admin' and user_id <> v_me order by joined_at limit 1;
    if v_heir is null then raise exception 'last admin'; end if;
    update public.clubs set created_by = v_heir where id = v_club;
  end loop;
  for v_club in select distinct club_id from public.invites where created_by = v_me loop
    select user_id into v_heir from public.club_members where club_id = v_club and role = 'admin' and user_id <> v_me order by joined_at limit 1;
    if v_heir is null then raise exception 'last admin'; end if;
    update public.invites set created_by = v_heir where club_id = v_club and created_by = v_me;
  end loop;

  update public.players set user_id = null where user_id = v_me;
  delete from public.club_members where user_id = v_me;
  delete from public.profiles where user_id = v_me;
  -- 其餘（家長綁定、負責教練、新增小孩請求、通知……）隨 auth.users 的 on delete cascade 一起刪除
  delete from auth.users where id = v_me;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
