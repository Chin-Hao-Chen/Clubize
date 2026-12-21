-- 請假原因只給球員本人、家長、教練與管理員看。
-- 一般成員改用 event_attendance()：看得到每個人的出席狀態與點名，但原因是 null。

-- 我是不是這位球員本人或家長
create or replace function private.answers_for(p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.players where id = p_player and user_id = auth.uid())
      or exists (select 1 from public.player_guardians where player_id = p_player and user_id = auth.uid());
$$;
revoke all on function private.answers_for(uuid) from public, anon;
grant execute on function private.answers_for(uuid) to authenticated;

drop policy attendance_read on public.attendance;
create policy attendance_read on public.attendance for select to authenticated
  using (private.can_coach(private.event_club(event_id)) or private.answers_for(player_id));

create or replace function public.event_attendance(p_event_id uuid)
returns table (player_id uuid, rsvp text, reason text, checked_in boolean)
language sql stable security definer set search_path = '' as $$
  select a.player_id, a.rsvp,
         case when private.can_coach(private.event_club(a.event_id)) or private.answers_for(a.player_id) then a.reason end,
         a.checked_in
  from public.attendance a
  where a.event_id = p_event_id and private.is_member(private.event_club(p_event_id));
$$;
revoke all on function public.event_attendance(uuid) from public, anon;
grant execute on function public.event_attendance(uuid) to authenticated;
