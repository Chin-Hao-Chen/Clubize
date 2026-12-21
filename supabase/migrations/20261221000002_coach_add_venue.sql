-- 教練建活動時可以新增球場（客場、第一次去的地方）；修改、刪除俱樂部球場仍只限管理員
drop policy venues_write on public.venues;
create policy venues_insert on public.venues for insert to authenticated
  with check ((club_id is not null and private.can_coach(club_id)) or (league_id is not null and private.is_organizer(league_id)));
create policy venues_update on public.venues for update to authenticated
  using ((club_id is not null and private.is_admin(club_id)) or (league_id is not null and private.is_organizer(league_id)))
  with check ((club_id is not null and private.is_admin(club_id)) or (league_id is not null and private.is_organizer(league_id)));
create policy venues_delete on public.venues for delete to authenticated
  using ((club_id is not null and private.is_admin(club_id)) or (league_id is not null and private.is_organizer(league_id)));
