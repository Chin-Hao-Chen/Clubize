-- 帳號姓名分成名字與姓氏。display_name 保留給所有讀取的地方，由資料庫合成；現有帳號的全名先放在名字。
alter table public.profiles
  add column first_name text,
  add column last_name text not null default '';
update public.profiles set first_name = btrim(display_name);
alter table public.profiles
  alter column first_name set not null,
  add constraint profiles_first_name_check check (char_length(btrim(first_name)) between 1 and 40),
  add constraint profiles_last_name_check check (char_length(last_name) <= 40),
  drop constraint profiles_display_name_check,
  add constraint profiles_display_name_check check (char_length(btrim(display_name)) between 1 and 81);

create or replace function private.sync_profile_name() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_old_app boolean;
begin
  -- 舊版 App 只寫 display_name：整個名字放進 first_name
  if tg_op = 'INSERT' then
    v_old_app := new.first_name is null;
  else
    v_old_app := new.display_name is distinct from old.display_name
      and new.first_name is not distinct from old.first_name
      and new.last_name is not distinct from old.last_name;
  end if;
  if v_old_app then
    new.first_name := new.display_name;
    new.last_name := '';
  end if;
  new.first_name := btrim(new.first_name);
  new.last_name := coalesce(btrim(new.last_name), '');
  new.display_name := btrim(new.first_name || ' ' || new.last_name);
  return new;
end;
$$;
revoke all on function private.sync_profile_name() from public, anon, authenticated;

create trigger profiles_sync_name before insert or update on public.profiles
  for each row execute function private.sync_profile_name();
