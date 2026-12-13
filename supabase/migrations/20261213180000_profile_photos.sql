-- Profile photos of players, coaches and club staff.
--
--   • Coaches (team staff) and club admins upload a player's photo.
--   • Swiss rules: a photo of a minor (under 18, or birth date unknown) is only shown once a
--     parent agrees in the app. If the parent declines, the photo is removed and never shown.
--     Photos of adult players are shown right away; the player can remove theirs at any time.
--   • Once agreed, a player photo can be shown to everyone, fans included.
--   • Coaches and staff upload their own photo in Me; members of their clubs can see it.
--
-- Files live in the private Storage bucket "avatars":
--   <club id>/players/<player id>/<random>.jpg   player photos
--   users/<user id>/<random>.jpg                 own photos of coaches and staff

create type public.photo_status as enum ('pending', 'approved', 'declined');

alter table public.players drop column public_photo_url;
alter table public.players
  add column photo_path text,
  add column photo_status public.photo_status,
  add column photo_decided_by uuid references auth.users (id) on delete set null,
  add column photo_decided_at timestamptz,
  add constraint players_photo_path check (
    photo_path is null or (
      split_part(photo_path, '/', 1) = club_id::text and split_part(photo_path, '/', 2) = 'players'
      and split_part(photo_path, '/', 3) = id::text and photo_path ~ '/[0-9a-f-]{36}\.jpg$')),
  add constraint players_photo_status check ((photo_path is null) = (photo_status is null or photo_status = 'declined'));

alter table public.profiles
  add column avatar_path text check (avatar_path is null or avatar_path ~ '^users/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$');

-- Photo columns only change through the RPCs below, so the parents' decision can't be skipped.
revoke insert, update on public.players from authenticated;
grant insert (id, club_id, team_id, user_id, first_name, last_name, jersey_number, position, bats, throws, joined_year)
  on public.players to authenticated;
grant update (team_id, user_id, first_name, last_name, jersey_number, position, bats, throws, joined_year)
  on public.players to authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name, locale) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create function public.uuid_or_null(p text) returns uuid
language plpgsql immutable as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;

-- Under 18 in Swiss terms, or no birth date known (then treat as a minor to be safe).
create function public.is_minor(p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select extract(year from age(current_date, pp.birth_date)) < 18
    from public.player_private pp where pp.player_id = p_player and pp.birth_date is not null
  ), true)
$$;

-- A parent of the player, or the adult player themself: who decides about the photo.
create function public.can_consent_photo(p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.guardians g where g.player_id = p_player and g.user_id = (select auth.uid()))
      or exists (select 1 from public.players p where p.id = p_player and p.user_id = (select auth.uid()))
$$;

-- Do the signed-in user and p_user belong to a common club?
create function public.shares_club(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.club_members a join public.club_members b on a.club_id = b.club_id
    where a.user_id = (select auth.uid()) and b.user_id = p_user
  )
$$;

-- Who may see a file in the avatars bucket.
create function public.can_view_avatar(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when split_part(p_name, '/', 1) = 'users' then
      split_part(p_name, '/', 2) = (select auth.uid())::text
      or public.shares_club(public.uuid_or_null(split_part(p_name, '/', 2)))
    else exists (
      select 1 from public.players p
      where p.photo_path = p_name
        and (p.photo_status = 'approved' or public.can_manage_player(p.id))
    )
  end
$$;

create function public.can_upload_avatar(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when split_part(p_name, '/', 1) = 'users' then split_part(p_name, '/', 2) = (select auth.uid())::text
    when split_part(p_name, '/', 2) = 'players' then exists (
      select 1 from public.players p
      where p.id = public.uuid_or_null(split_part(p_name, '/', 3))
        and p.club_id::text = split_part(p_name, '/', 1)
        and public.is_team_staff(p.team_id)
    )
    else false
  end
$$;

create function public.can_delete_avatar(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when split_part(p_name, '/', 1) = 'users' then split_part(p_name, '/', 2) = (select auth.uid())::text
    else public.can_manage_player(public.uuid_or_null(split_part(p_name, '/', 3)))
  end
$$;

create policy avatars_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'avatars' and public.can_view_avatar(name));
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and public.can_upload_avatar(name));
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and public.can_delete_avatar(name));

-- Notifications can open a player page.
alter table public.notifications drop constraint notifications_link_type_check;
alter table public.notifications add constraint notifications_link_type_check
  check (link_type in ('event', 'post', 'join_request', 'player'));

-- Coach uploads a player photo. Returns the replaced file's path so the app can delete it.
create function public.set_player_photo(p_player uuid, p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_player public.players;
  v_old text;
  v_minor boolean := public.is_minor(p_player);
  v_parents uuid[];
begin
  select * into v_player from public.players where id = p_player for update;
  if v_player.id is null then raise exception 'player not found' using errcode = 'P0002'; end if;
  if not public.is_team_staff(v_player.team_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if split_part(p_path, '/', 1) <> v_player.club_id::text or split_part(p_path, '/', 3) <> p_player::text then
    raise exception 'photo is not in this player''s folder' using errcode = '22023';
  end if;
  v_old := v_player.photo_path;

  update public.players
  set photo_path = p_path,
      photo_status = case when v_minor then 'pending' else 'approved' end::public.photo_status,
      photo_decided_by = null, photo_decided_at = null
  where id = p_player;

  if v_minor then
    v_parents := array(select user_id from public.guardians where player_id = p_player);
    perform public.notify_users(
      v_player.club_id, v_parents, 'general',
      jsonb_build_object(
        'en', 'New photo of ' || v_player.first_name || ': may it be shown?',
        'fr', 'Nouvelle photo de ' || v_player.first_name || ' : peut-elle être affichée ?',
        'de', 'Neues Foto von ' || v_player.first_name || ': darf es gezeigt werden?',
        'ja', v_player.first_name || 'の新しい写真：表示してもよいですか？'),
      '{"en":"It stays hidden until you agree.","fr":"Elle reste cachée jusqu''à votre accord.","de":"Es bleibt verborgen, bis du zustimmst.","ja":"同意するまで表示されません。"}'::jsonb,
      'player', p_player);
  end if;
  return v_old;
end;
$$;

-- Parent (or adult player) agrees or declines. Declining removes the photo.
create function public.decide_player_photo(p_player uuid, p_approve boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  if not public.can_consent_photo(p_player) then raise exception 'not allowed' using errcode = '42501'; end if;
  select photo_path into v_old from public.players where id = p_player for update;
  if v_old is null then raise exception 'no photo to decide on' using errcode = 'P0002'; end if;
  update public.players
  set photo_status = case when p_approve then 'approved' else 'declined' end::public.photo_status,
      photo_path = case when p_approve then photo_path end,
      photo_decided_by = (select auth.uid()), photo_decided_at = now()
  where id = p_player;
  return case when p_approve then null else v_old end;
end;
$$;

-- Coach, parent or the player removes the photo.
create function public.remove_player_photo(p_player uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  if not public.can_manage_player(p_player) then raise exception 'not allowed' using errcode = '42501'; end if;
  select photo_path into v_old from public.players where id = p_player for update;
  update public.players set photo_path = null, photo_status = null, photo_decided_by = null, photo_decided_at = null
  where id = p_player;
  return v_old;
end;
$$;

-- Own photo of a coach or staff member (null removes it).
create function public.set_my_avatar(p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  if (select auth.uid()) is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_path is not null and split_part(p_path, '/', 2) <> (select auth.uid())::text then
    raise exception 'photo is not in your folder' using errcode = '22023';
  end if;
  select avatar_path into v_old from public.profiles where id = (select auth.uid());
  update public.profiles set avatar_path = p_path where id = (select auth.uid());
  return v_old;
end;
$$;

-- Photos of staff for the people who share a club with them (profiles itself stays private).
create function public.staff_avatars(p_club uuid) returns table (user_id uuid, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select pr.id, pr.avatar_path from public.profiles pr
  where pr.avatar_path is not null and public.is_club_member(p_club)
    and (exists (select 1 from public.team_staff s where s.user_id = pr.id and s.club_id = p_club)
      or exists (select 1 from public.club_members m where m.user_id = pr.id and m.club_id = p_club and m.role = 'club_admin'))
$$;

revoke execute on function public.is_minor, public.can_consent_photo, public.shares_club, public.can_view_avatar,
  public.can_upload_avatar, public.can_delete_avatar from public;
grant execute on function public.can_view_avatar to anon, authenticated;
grant execute on function public.is_minor, public.can_consent_photo, public.shares_club,
  public.can_upload_avatar, public.can_delete_avatar to authenticated;
revoke execute on function public.set_player_photo, public.decide_player_photo, public.remove_player_photo,
  public.set_my_avatar, public.staff_avatars from public, anon;
grant execute on function public.set_player_photo, public.decide_player_photo, public.remove_player_photo,
  public.set_my_avatar, public.staff_avatars to authenticated;
