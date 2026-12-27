-- 公告「需要確認已讀」：收件人自己按「我已讀」才算；管理員與教練看得到誰讀了、誰還沒讀。

alter table public.announcements add column needs_ack boolean not null default false;

create table public.announcement_reads (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);
create index announcement_reads_user_idx on public.announcement_reads (user_id);
alter table public.announcement_reads enable row level security;
-- 只讀得到自己的；寫入走 confirm_announcement_read，統計走 announcement_read_report
create policy announcement_reads_read on public.announcement_reads for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.announcement_reads from anon, authenticated;
grant select on public.announcement_reads to authenticated;

-- 要確認的人：跟通知同一套收件規則，扣掉發文的人；公告發布之後才加入俱樂部的人不算
create or replace function private.announcement_recipients(p_id uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select u from public.announcements a
  cross join lateral private.notify_audience(a.club_id, array(select team_id from public.announcement_teams where announcement_id = a.id)) u
  join public.club_members m on m.club_id = a.club_id and m.user_id = u and m.joined_at <= a.created_at
  where a.id = p_id and a.needs_ack and u is distinct from a.author_id;
$$;
revoke all on function private.announcement_recipients(uuid) from public, anon, authenticated;

create or replace function public.confirm_announcement_read(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.announcement_recipients(p_id) u where u = auth.uid()) then raise exception 'not a recipient'; end if;
  insert into public.announcement_reads (announcement_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
end;
$$;

-- 需要我確認的公告，包含已經確認的（read_at 不是 null），新的在前
create or replace function public.my_announcement_reads(p_club_id uuid)
returns table (announcement_id uuid, title text, read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.title, r.read_at
  from public.announcements a
  left join public.announcement_reads r on r.announcement_id = a.id and r.user_id = auth.uid()
  where a.club_id = p_club_id and a.needs_ack and private.is_member(p_club_id)
    and exists (select 1 from private.announcement_recipients(a.id) u where u = auth.uid())
  order by a.created_at desc;
$$;

-- 已讀統計：每位收件人一列，還沒讀的 read_at 是 null
create or replace function public.announcement_read_report(p_id uuid)
returns table (user_id uuid, name text, read_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_coach((select a.club_id from public.announcements a where a.id = p_id)) then raise exception 'not coach'; end if;
  return query
    select u, coalesce(p.display_name, ''), r.read_at
    from private.announcement_recipients(p_id) u
    left join public.profiles p on p.user_id = u
    left join public.announcement_reads r on r.announcement_id = p_id and r.user_id = u
    order by 2;
end;
$$;

-- 新版多一個「需要確認已讀」
create or replace function public.save_announcement(
  p_id uuid, p_club_id uuid, p_title text, p_body text, p_pinned boolean, p_team_ids uuid[], p_image_path text, p_needs_ack boolean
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
    insert into public.announcements (club_id, author_id, title, body, pinned, image_path, needs_ack)
      values (p_club_id, auth.uid(), btrim(p_title), coalesce(btrim(p_body), ''), coalesce(p_pinned, false), p_image_path, coalesce(p_needs_ack, false))
      returning id into v_id;
  else
    update public.announcements
      set title = btrim(p_title), body = coalesce(btrim(p_body), ''), pinned = coalesce(p_pinned, false),
          image_path = p_image_path, needs_ack = coalesce(p_needs_ack, false), updated_at = now()
      where id = v_id and club_id = p_club_id;
    if not found then raise exception 'not found'; end if;
    delete from public.announcement_teams where announcement_id = v_id;
  end if;
  insert into public.announcement_teams (announcement_id, team_id)
    select v_id, t from unnest(coalesce(p_team_ids, '{}')) t on conflict do nothing;
  return v_id;
end;
$$;

-- 舊版 App 用的七個參數版本：改成呼叫新版，沿用原本的「需要確認」
create or replace function public.save_announcement(
  p_id uuid, p_club_id uuid, p_title text, p_body text, p_pinned boolean, p_team_ids uuid[], p_image_path text
) returns uuid
language sql security definer set search_path = '' as $$
  select public.save_announcement(p_id, p_club_id, p_title, p_body, p_pinned, p_team_ids, p_image_path,
    (select needs_ack from public.announcements where id = p_id and club_id = p_club_id));
$$;

revoke all on function public.confirm_announcement_read(uuid), public.my_announcement_reads(uuid), public.announcement_read_report(uuid),
  public.save_announcement(uuid, uuid, text, text, boolean, uuid[], text, boolean) from public, anon;
grant execute on function public.confirm_announcement_read(uuid), public.my_announcement_reads(uuid), public.announcement_read_report(uuid),
  public.save_announcement(uuid, uuid, text, text, boolean, uuid[], text, boolean) to authenticated;
