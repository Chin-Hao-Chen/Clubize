-- 活動的集合時間與地點（舊版畫面的「集合」）。只有教練與管理員能設定，必須早於開始時間。
alter table public.events add column meet_at timestamptz;
alter table public.events add column meet_point text check (char_length(meet_point) <= 100);
alter table public.events add constraint events_meet_before_start check (meet_at is null or meet_at <= starts_at);

create or replace function public.set_event_meet(p_event_id uuid, p_meet_at timestamptz, p_meet_point text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_coach(private.event_club(p_event_id)) then raise exception 'not coach'; end if;
  update public.events set meet_at = p_meet_at, meet_point = nullif(btrim(p_meet_point), '') where id = p_event_id;
end;
$$;
revoke all on function public.set_event_meet(uuid, timestamptz, text) from public, anon;
grant execute on function public.set_event_meet(uuid, timestamptz, text) to authenticated;
