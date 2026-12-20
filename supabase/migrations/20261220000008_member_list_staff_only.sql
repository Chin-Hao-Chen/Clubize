-- 成員名單只給管理員與教練：家長、球員（一般成員）只讀得到自己那一筆
drop policy club_members_read on public.club_members;
create policy club_members_read on public.club_members for select to authenticated
  using (user_id = auth.uid() or private.can_coach(club_id));

-- 名單上的關係同理：一般成員只拿得到自己的綁定
create or replace function public.club_member_links(p_club_id uuid)
returns table (user_id uuid, player_id uuid, kind text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.id, 'self'
  from public.players p join public.club_members m on m.user_id = p.user_id and m.club_id = p_club_id
  where (private.can_coach(p_club_id) or (private.is_member(p_club_id) and p.user_id = auth.uid()))
    and p.merged_into is null
    and exists (select 1 from private.player_clubs(p.id) c where private.managing_club(c) = p_club_id)
  union all
  select g.user_id, g.player_id, 'guardian'
  from public.player_guardians g join public.club_members m on m.user_id = g.user_id and m.club_id = p_club_id
  where (private.can_coach(p_club_id) or (private.is_member(p_club_id) and g.user_id = auth.uid()))
    and exists (select 1 from private.player_clubs(g.player_id) c where private.managing_club(c) = p_club_id);
$$;
