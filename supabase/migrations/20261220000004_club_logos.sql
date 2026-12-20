-- 俱樂部 logo：存在公開的 club-logos 儲存空間，路徑為「俱樂部 id/檔名」。
-- logo 本來就是對外顯示的（之後聯賽 App、對手球隊也會用），所以用公開網址；只有該俱樂部管理員能上傳與刪除。

alter table public.clubs add column logo_path text
  check (char_length(logo_path) <= 200 and private.path_club(logo_path) = id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-logos', 'club-logos', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy club_logos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'club-logos' and private.is_admin(private.path_club(name)));
create policy club_logos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'club-logos' and private.is_admin(private.path_club(name)));
-- 刪除檔案時 Storage 也要求能讀到該檔
create policy club_logos_read on storage.objects for select to authenticated
  using (bucket_id = 'club-logos' and private.is_admin(private.path_club(name)));
