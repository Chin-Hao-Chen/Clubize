-- Sign-up by role, approval by the club, fans, and coach/admin editing of the schedule and posts.
--
-- Who does what (all inside one club; platform staff are never involved):
--   • Fans can browse public content without an account. A fan account (for the shop later)
--     needs no approval.
--   • Club staff, parents and players create an account and send a join request.
--   • Club admins approve or reject every request. Coaches (team staff) approve or reject
--     parents and players of their own team. Only club admins approve club staff.
--   • Club admins create events and posts for the whole club or any team; coaches only for their team.
--
-- Swiss rules (revised Federal Act on Data Protection, nDSG/revFADP, in force since 1 Sept 2023):
--   • Data stays in the club's Supabase project in Zurich (eu-central-2).
--   • Every account records when it accepted which version of the club's privacy notice.
--   • There is no fixed age of consent in Swiss law; it depends on the child's capacity of
--     judgement. Clubs set a minimum age for a player's own account (default 14). Younger
--     players are added by a parent, who manages their data.
--   • Join requests only ask for what the club needs to recognise the person (data minimisation).

-- ─────────────────────────────────────────────────────────────────────────────
-- Settings and profile fields
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.clubs
  add column min_own_account_age int not null default 14 check (min_own_account_age between 10 and 18),
  add column privacy_contact text;

alter table public.profiles
  add column privacy_version text,
  add column privacy_accepted_at timestamptz;

-- Rows written from the app record who wrote them.
alter table public.events alter column created_by set default auth.uid();
alter table public.posts alter column author_id set default auth.uid();

-- Notifications can now point at the approvals screen.
alter table public.notifications drop constraint notifications_link_type_check;
alter table public.notifications add constraint notifications_link_type_check
  check (link_type in ('event', 'post', 'join_request'));

-- ─────────────────────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────────────────────
create type public.join_role as enum ('staff', 'parent', 'player');
create type public.join_status as enum ('pending', 'approved', 'rejected');

create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.join_role not null,
  -- Parents and players pick their team; staff may name the team they help with.
  team_id uuid,
  full_name text not null check (length(btrim(full_name)) between 2 and 120),
  email text,
  -- Players: their own date of birth (checked against the club's minimum age).
  birth_date date,
  -- Parents: the child they want to be linked to.
  child_first_name text check (child_first_name is null or length(btrim(child_first_name)) between 1 and 60),
  child_last_name text check (child_last_name is null or length(btrim(child_last_name)) between 1 and 60),
  child_birth_date date,
  message text check (message is null or length(message) <= 500),
  status public.join_status not null default 'pending',
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or length(decision_note) <= 500),
  player_id uuid,
  created_at timestamptz not null default now(),
  foreign key (team_id, club_id) references public.teams (id, club_id) on delete cascade,
  check (role = 'staff' or team_id is not null),
  check (role <> 'parent' or (child_first_name is not null and child_last_name is not null)),
  check (role <> 'player' or birth_date is not null)
);
create unique index join_requests_one_pending on public.join_requests (club_id, user_id) where status = 'pending';
create index on public.join_requests (club_id, status);
create index on public.join_requests (team_id);

-- Fans with an account: they follow a club, nothing more (no roster, no private data).
create table public.club_fans (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (club_id, user_id)
);
create index on public.club_fans (user_id);

grant select on public.join_requests, public.club_fans to authenticated;
revoke all on public.join_requests, public.club_fans from anon;
revoke insert, update, delete on public.join_requests, public.club_fans from authenticated;

alter table public.join_requests enable row level security;
alter table public.club_fans enable row level security;

-- Can the signed-in user decide on this request?
create function public.can_decide_join(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.join_requests r
    where r.id = p_request and (
      public.is_club_admin(r.club_id)
      or (r.role <> 'staff' and r.team_id is not null and public.is_team_staff(r.team_id))
    )
  )
$$;

create policy join_requests_select on public.join_requests for select to authenticated using (
  user_id = (select auth.uid())
  or public.is_club_admin(club_id)
  or (role <> 'staff' and team_id is not null and public.is_team_staff(team_id))
);

create policy club_fans_select on public.club_fans for select to authenticated using (
  user_id = (select auth.uid()) or public.is_club_admin(club_id)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Notifications (written by triggers; clients can only mark them read)
-- ─────────────────────────────────────────────────────────────────────────────

-- Accounts that follow a team (staff, guardians, players with an account), or the whole club.
create function public.audience_of(p_club uuid, p_team uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.user_id from public.club_members m where m.club_id = p_club and p_team is null
  union
  select s.user_id from public.team_staff s where s.club_id = p_club and (p_team is null or s.team_id = p_team)
  union
  select g.user_id from public.guardians g join public.players p on p.id = g.player_id
  where g.club_id = p_club and (p_team is null or p.team_id = p_team)
  union
  select p.user_id from public.players p
  where p.club_id = p_club and p.user_id is not null and (p_team is null or p.team_id = p_team)
$$;

create function public.notify_users(
  p_club uuid, p_users uuid[], p_kind public.notification_kind, p_title jsonb, p_body jsonb, p_link_type text, p_link uuid
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (club_id, user_id, kind, title, body, link_type, link_id)
  select p_club, u, p_kind, p_title, p_body, p_link_type, p_link
  from unnest(p_users) u
  where u is not null and u is distinct from (select auth.uid())
$$;

-- Swiss date and time (20.12.2026 10:00) in club time.
create function public.club_datetime(ts timestamptz) returns text
language sql immutable as $$
  select to_char(ts at time zone 'Europe/Zurich', 'DD.MM.YYYY HH24:MI')
$$;

create function public.on_event_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_users uuid[];
  v_when text := public.club_datetime(new.starts_at);
  v_body jsonb;
  v_kind public.notification_kind;
begin
  if new.visibility = 'public' and new.team_id is null then
    v_users := array(select public.audience_of(new.club_id, null));
  else
    v_users := array(select public.audience_of(new.club_id, new.team_id));
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'scheduled' then return new; end if;
    v_kind := case when new.team_id is not null then 'rsvp_request' else 'general' end;
    v_body := jsonb_build_object(
      'en', 'New on the schedule · ' || v_when,
      'fr', 'Nouveau au calendrier · ' || v_when,
      'de', 'Neu im Kalender · ' || v_when,
      'ja', '新しい予定 · ' || v_when);
  elsif new.status = 'cancelled' and old.status <> 'cancelled' then
    v_kind := 'schedule_change';
    v_body := jsonb_build_object(
      'en', 'Cancelled · ' || v_when,
      'fr', 'Annulé · ' || v_when,
      'de', 'Abgesagt · ' || v_when,
      'ja', '中止 · ' || v_when);
  elsif new.status = 'scheduled' and (
    new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at
    or new.meet_at is distinct from old.meet_at or new.location_name is distinct from old.location_name
    or new.location_address is distinct from old.location_address or old.status <> 'scheduled'
  ) then
    v_kind := 'schedule_change';
    v_body := jsonb_build_object(
      'en', 'Time or place changed · ' || v_when,
      'fr', 'Horaire ou lieu modifié · ' || v_when,
      'de', 'Zeit oder Ort geändert · ' || v_when,
      'ja', '日時または場所が変更されました · ' || v_when);
  else
    return new;
  end if;

  perform public.notify_users(new.club_id, v_users, v_kind, new.title, v_body, 'event', new.id);
  return new;
end;
$$;

create trigger events_notify after insert or update on public.events
  for each row execute function public.on_event_change();

create function public.on_post_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_users uuid[];
begin
  -- Posts scheduled for later are announced by a job in a later phase.
  if new.published_at > now() + interval '5 minutes' then return new; end if;
  v_users := array(select public.audience_of(new.club_id, new.team_id));
  perform public.notify_users(
    new.club_id, v_users,
    case when new.kind = 'notice' or new.requires_ack then 'notice' else 'general' end::public.notification_kind,
    new.title,
    case when new.requires_ack then jsonb_build_object(
      'en', 'New notice: please confirm you''ve read it',
      'fr', 'Nouvel avis : merci de confirmer la lecture',
      'de', 'Neue Mitteilung: bitte Lesen bestätigen',
      'ja', '新しいお知らせ：既読の確認をお願いします')
    else jsonb_build_object('en', 'New post', 'fr', 'Nouvelle publication', 'de', 'Neuer Beitrag', 'ja', '新しい投稿') end,
    'post', new.id);
  return new;
end;
$$;

create trigger posts_notify after insert on public.posts
  for each row execute function public.on_post_insert();

create function public.on_join_request() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_users uuid[];
  v_role jsonb := case new.role
    when 'staff' then '{"en":"club staff","fr":"staff du club","de":"Vereinsmitarbeit","ja":"クラブスタッフ"}'::jsonb
    when 'parent' then '{"en":"parent","fr":"parent","de":"Elternteil","ja":"保護者"}'::jsonb
    else '{"en":"player","fr":"joueur·euse","de":"Spieler/in","ja":"選手"}'::jsonb end;
begin
  v_users := array(
    select m.user_id from public.club_members m where m.club_id = new.club_id and m.role = 'club_admin'
    union
    select s.user_id from public.team_staff s where new.role <> 'staff' and s.team_id = new.team_id
  );
  perform public.notify_users(
    new.club_id, v_users, 'general',
    jsonb_build_object(
      'en', 'Join request: ' || new.full_name,
      'fr', 'Demande d''adhésion : ' || new.full_name,
      'de', 'Beitrittsanfrage: ' || new.full_name,
      'ja', '参加申請：' || new.full_name),
    jsonb_build_object(
      'en', 'Wants to join as ' || (v_role ->> 'en'),
      'fr', 'Souhaite rejoindre en tant que ' || (v_role ->> 'fr'),
      'de', 'Möchte beitreten als ' || (v_role ->> 'de'),
      'ja', (v_role ->> 'ja') || 'として参加を希望'),
    'join_request', new.id);
  return new;
end;
$$;

create trigger join_requests_notify after insert on public.join_requests
  for each row execute function public.on_join_request();

-- ─────────────────────────────────────────────────────────────────────────────
-- RPCs
-- ─────────────────────────────────────────────────────────────────────────────

-- The signed-in user's standing with every club they can see: member, pending, fan, rejected or none.
create function public.my_access() returns table (
  club_id uuid, club_name text, access text,
  request_id uuid, request_role public.join_role, request_team uuid, decision_note text
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name,
    case
      when public.is_club_member(c.id) then 'member'
      when r.status = 'pending' then 'pending'
      when f.user_id is not null then 'fan'
      when r.status = 'rejected' then 'rejected'
      else 'none'
    end,
    r.id, r.role, r.team_id, r.decision_note
  from public.clubs c
  left join lateral (
    select * from public.join_requests jr
    where jr.club_id = c.id and jr.user_id = (select auth.uid())
    order by jr.created_at desc limit 1
  ) r on true
  left join public.club_fans f on f.club_id = c.id and f.user_id = (select auth.uid())
  where c.status = 'active' or public.is_club_member(c.id)
  order by c.name
$$;

create function public.record_privacy_consent(p_version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if coalesce(btrim(p_version), '') = '' then raise exception 'privacy notice version missing' using errcode = '22023'; end if;
  update public.profiles set privacy_version = p_version, privacy_accepted_at = now() where id = (select auth.uid());
end;
$$;

-- Ask to join a club as staff, parent or player. Replaces an earlier pending request.
create function public.request_join(
  p_club uuid,
  p_role public.join_role,
  p_full_name text,
  p_privacy_version text,
  p_team uuid default null,
  p_birth_date date default null,
  p_child_first_name text default null,
  p_child_last_name text default null,
  p_child_birth_date date default null,
  p_message text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_club public.clubs;
  v_id uuid;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into v_club from public.clubs where id = p_club and status = 'active';
  if v_club.id is null then raise exception 'club not found' using errcode = 'P0002'; end if;
  if public.is_club_member(p_club) then raise exception 'already a member' using errcode = '23505'; end if;
  if p_team is not null and not exists (select 1 from public.teams where id = p_team and club_id = p_club) then
    raise exception 'team not found' using errcode = 'P0002';
  end if;
  if p_role = 'player' then
    if p_birth_date is null or p_birth_date > current_date then
      raise exception 'birth date required' using errcode = '22023';
    end if;
    if extract(year from age(current_date, p_birth_date)) < v_club.min_own_account_age then
      raise exception 'under_min_age:%', v_club.min_own_account_age using errcode = '22023';
    end if;
  end if;
  if p_role = 'parent' and p_child_birth_date is not null and p_child_birth_date > current_date then
    raise exception 'birth date in the future' using errcode = '22023';
  end if;

  perform public.record_privacy_consent(p_privacy_version);
  update public.profiles set display_name = btrim(p_full_name) where id = v_uid;
  delete from public.join_requests where club_id = p_club and user_id = v_uid and status = 'pending';

  insert into public.join_requests (
    club_id, user_id, role, team_id, full_name, email, birth_date,
    child_first_name, child_last_name, child_birth_date, message
  ) values (
    p_club, v_uid, p_role, p_team, btrim(p_full_name), (select email from auth.users where id = v_uid),
    case when p_role = 'player' then p_birth_date end,
    case when p_role = 'parent' then nullif(btrim(p_child_first_name), '') end,
    case when p_role = 'parent' then nullif(btrim(p_child_last_name), '') end,
    case when p_role = 'parent' then p_child_birth_date end,
    nullif(btrim(p_message), '')
  ) returning id into v_id;
  return v_id;
end;
$$;

create function public.cancel_join_request(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.join_requests
  where id = p_request and user_id = (select auth.uid()) and status = 'pending';
end;
$$;

-- Follow a club as a fan (no approval needed). Fans see public content only.
create function public.follow_club(p_club uuid, p_privacy_version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from public.clubs where id = p_club and status = 'active') then
    raise exception 'club not found' using errcode = 'P0002';
  end if;
  perform public.record_privacy_consent(p_privacy_version);
  insert into public.club_fans (club_id, user_id) values (p_club, (select auth.uid())) on conflict do nothing;
end;
$$;

-- Approve a request.
--   parent: link to p_player (a player on the requested team) or, when null, add the child as a new player.
--   player: link the account to p_player or, when null, add a new player.
--   staff:  make them coach (p_staff_role) of the requested team, and/or club admin (club admins only).
create function public.approve_join(
  p_request uuid,
  p_player uuid default null,
  p_staff_role public.staff_role default 'coach',
  p_make_admin boolean default false,
  p_team uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_req public.join_requests;
  v_player uuid := p_player;
  v_team uuid;
  v_first text;
  v_last text;
  v_club_name text;
begin
  select * into v_req from public.join_requests where id = p_request for update;
  if v_req.id is null or v_req.status <> 'pending' then
    raise exception 'request not found or already decided' using errcode = 'P0002';
  end if;
  if not public.can_decide_join(p_request) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_make_admin and not public.is_club_admin(v_req.club_id) then
    raise exception 'only club admins can add club admins' using errcode = '42501';
  end if;
  -- Club admins may move a request to another team of the club; coaches keep it in their team.
  v_team := coalesce(case when public.is_club_admin(v_req.club_id) then p_team end, v_req.team_id);
  if v_team is not null and not exists (select 1 from public.teams where id = v_team and club_id = v_req.club_id) then
    raise exception 'team not found' using errcode = 'P0002';
  end if;

  insert into public.club_members (club_id, user_id, role)
  values (v_req.club_id, v_req.user_id, case when p_make_admin then 'club_admin' else 'member' end::public.club_role)
  on conflict (club_id, user_id) do update
    set role = case when p_make_admin then 'club_admin'::public.club_role else public.club_members.role end;

  if v_req.role = 'staff' then
    if v_team is not null then
      insert into public.team_staff (team_id, user_id, club_id, role)
      values (v_team, v_req.user_id, v_req.club_id, p_staff_role)
      on conflict (team_id, user_id) do update set role = excluded.role;
    end if;
  else
    if v_player is not null then
      if not exists (select 1 from public.players where id = v_player and team_id = v_team) then
        raise exception 'choose a player on this team' using errcode = '22023';
      end if;
    else
      if v_req.role = 'parent' then
        v_first := v_req.child_first_name; v_last := v_req.child_last_name;
      else
        v_first := split_part(v_req.full_name, ' ', 1);
        v_last := coalesce(nullif(btrim(substr(v_req.full_name, length(split_part(v_req.full_name, ' ', 1)) + 1)), ''), '–');
      end if;
      insert into public.players (club_id, team_id, first_name, last_name, joined_year)
      values (v_req.club_id, v_team, v_first, v_last, extract(year from now())::int)
      returning id into v_player;
      insert into public.player_private (player_id, club_id, birth_date)
      values (v_player, v_req.club_id, case when v_req.role = 'parent' then v_req.child_birth_date else v_req.birth_date end);
    end if;

    if v_req.role = 'parent' then
      insert into public.guardians (player_id, user_id, club_id)
      values (v_player, v_req.user_id, v_req.club_id) on conflict do nothing;
    else
      update public.players set user_id = v_req.user_id where id = v_player and (user_id is null or user_id = v_req.user_id);
      if not found then raise exception 'this player already has an account' using errcode = '23505'; end if;
      insert into public.player_private (player_id, club_id, birth_date)
      values (v_player, v_req.club_id, v_req.birth_date)
      on conflict (player_id) do update set birth_date = coalesce(public.player_private.birth_date, excluded.birth_date);
    end if;
  end if;

  update public.join_requests
  set status = 'approved', decided_by = (select auth.uid()), decided_at = now(), player_id = v_player, team_id = v_team
  where id = p_request;

  select name into v_club_name from public.clubs where id = v_req.club_id;
  perform public.notify_users(
    v_req.club_id, array[v_req.user_id], 'general',
    jsonb_build_object('en', 'Welcome to ' || v_club_name, 'fr', 'Bienvenue au ' || v_club_name,
                       'de', 'Willkommen bei ' || v_club_name, 'ja', v_club_name || 'へようこそ'),
    '{"en":"Your request to join was approved.","fr":"Votre demande d''adhésion a été acceptée.","de":"Deine Beitrittsanfrage wurde angenommen.","ja":"参加申請が承認されました。"}'::jsonb,
    null, null);
end;
$$;

create function public.reject_join(p_request uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_decide_join(p_request) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.join_requests
  set status = 'rejected', decided_by = (select auth.uid()), decided_at = now(),
      decision_note = nullif(btrim(p_note), '')
  where id = p_request and status = 'pending';
  if not found then raise exception 'request not found or already decided' using errcode = 'P0002'; end if;
end;
$$;

revoke execute on function public.audience_of, public.notify_users, public.on_event_change,
  public.on_post_insert, public.on_join_request from public, anon, authenticated;
revoke execute on function public.my_access, public.record_privacy_consent, public.request_join,
  public.cancel_join_request, public.follow_club, public.approve_join, public.reject_join,
  public.can_decide_join from public, anon;
grant execute on function public.my_access, public.record_privacy_consent, public.request_join,
  public.cancel_join_request, public.follow_club, public.approve_join, public.reject_join,
  public.can_decide_join to authenticated;
