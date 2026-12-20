-- 公告的封面圖：存在私人的 announcement-images 儲存空間，路徑為「俱樂部 id/檔名」。
-- 俱樂部成員可以讀（App 用有時效的簽名網址顯示），管理員與教練可以上傳與刪除。

alter table public.announcements add column image_path text check (char_length(image_path) <= 200);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('announcement-images', 'announcement-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- 路徑第一段是俱樂部 id；格式不對就當作沒有俱樂部
create or replace function private.path_club(p_name text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return (storage.foldername(p_name))[1]::uuid;
exception when others then
  return null;
end;
$$;
grant execute on function private.path_club(text) to authenticated;
revoke all on function private.path_club(text) from public, anon;

create policy announcement_images_read on storage.objects for select to authenticated
  using (bucket_id = 'announcement-images' and private.is_member(private.path_club(name)));
create policy announcement_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'announcement-images' and private.can_coach(private.path_club(name)));
create policy announcement_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'announcement-images' and private.can_coach(private.path_club(name)));

create or replace function public.save_announcement(
  p_id uuid, p_club_id uuid, p_title text, p_body text, p_pinned boolean, p_team_ids uuid[], p_image_path text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
begin
  if not private.can_coach(p_club_id) then raise exception 'not coach'; end if;
  perform private.assert_club_teams(p_club_id, p_team_ids);
  if p_image_path is not null and private.path_club(p_image_path) is distinct from p_club_id then
    raise exception 'image not in club';
  end if;
  if v_id is null then
    insert into public.announcements (club_id, author_id, title, body, pinned, image_path)
      values (p_club_id, auth.uid(), btrim(p_title), coalesce(btrim(p_body), ''), coalesce(p_pinned, false), p_image_path)
      returning id into v_id;
  else
    update public.announcements
      set title = btrim(p_title), body = coalesce(btrim(p_body), ''), pinned = coalesce(p_pinned, false),
          image_path = p_image_path, updated_at = now()
      where id = v_id and club_id = p_club_id;
    if not found then raise exception 'not found'; end if;
    delete from public.announcement_teams where announcement_id = v_id;
  end if;
  insert into public.announcement_teams (announcement_id, team_id)
    select v_id, t from unnest(coalesce(p_team_ids, '{}')) t on conflict do nothing;
  return v_id;
end;
$$;
revoke all on function public.save_announcement(uuid, uuid, text, text, boolean, uuid[], text) from public, anon;
grant execute on function public.save_announcement(uuid, uuid, text, text, boolean, uuid[], text) to authenticated;

-- 舊版 App 用的六個參數版本：保留，改成呼叫新版並沿用原本的圖片
create or replace function public.save_announcement(
  p_id uuid, p_club_id uuid, p_title text, p_body text, p_pinned boolean, p_team_ids uuid[]
) returns uuid
language sql security definer set search_path = '' as $$
  select public.save_announcement(p_id, p_club_id, p_title, p_body, p_pinned, p_team_ids,
    (select image_path from public.announcements where id = p_id and club_id = p_club_id));
$$;
