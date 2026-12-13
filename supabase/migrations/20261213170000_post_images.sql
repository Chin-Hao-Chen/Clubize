-- Photos on news posts.
--
-- Files live in the private Storage bucket "post-images" under <club id>/<random id>.jpg.
-- Whoever can see a post can see its photo: the read policy below asks the posts table, so
-- the posts' own row level security decides (team-only post → team-only photo).
-- Club admins and coaches upload; the app shrinks photos to at most 1600 px before uploading.
--
-- Swiss rules: a photo is a personal datum of everyone recognisable on it. A post can only
-- carry a photo when the author confirms that the people shown agreed (for minors, their
-- parents) – stored as image_consent.

alter table public.posts
  add column image_path text check (image_path is null or image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  add column image_consent boolean not null default false;
alter table public.posts add constraint posts_image_in_club
  check (image_path is null or split_part(image_path, '/', 1) = club_id::text);
alter table public.posts add constraint posts_image_consent
  check (image_path is null or image_consent);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Club admins and coaches of any team in the club may add photos for it.
create function public.can_post_in_club(p_club text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.club_members m
    where m.club_id::text = p_club and m.user_id = (select auth.uid()) and m.role = 'club_admin'
  ) or exists (
    select 1 from public.team_staff s where s.club_id::text = p_club and s.user_id = (select auth.uid())
  )
$$;
revoke execute on function public.can_post_in_club from public, anon;
grant execute on function public.can_post_in_club to authenticated;

create policy post_images_read on storage.objects for select to anon, authenticated using (
  bucket_id = 'post-images' and (
    exists (select 1 from public.posts p where p.image_path = storage.objects.name)
    or owner_id = (select auth.uid())::text
  )
);

create policy post_images_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'post-images' and public.can_post_in_club((storage.foldername(name))[1])
);

create policy post_images_delete on storage.objects for delete to authenticated using (
  bucket_id = 'post-images' and (
    owner_id = (select auth.uid())::text
    or exists (
      select 1 from public.club_members m
      where m.club_id::text = split_part(storage.objects.name, '/', 1)
        and m.user_id = (select auth.uid()) and m.role = 'club_admin'
    )
  )
);
