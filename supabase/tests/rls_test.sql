-- RLS and RPC permission tests. Run after the migrations and seed.sql:
--   supabase/tests/run-local.sh            (plain PostgreSQL, no Docker needed)
-- Every check raises an exception on failure, so psql -v ON_ERROR_STOP=1 exits non-zero.
\set QUIET on
\o /dev/null
set client_min_messages = warning;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- Club 1 is the seeded Demo Baseball Club. Club 2 is a second, unrelated club.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000aa', 'parent-luca-coach-u12@example.com'),
  ('00000000-0000-4000-8000-0000000000bb', 'parent-noah@example.com'),
  ('00000000-0000-4000-8000-0000000000cc', 'coach-u18@example.com'),
  ('00000000-0000-4000-8000-0000000000dd', 'parent-other-club@example.com'),
  ('00000000-0000-4000-8000-0000000000ee', 'outsider@example.com'),
  ('00000000-0000-4000-8000-0000000000ff', 'club-admin@example.com'),
  ('00000000-0000-4000-8000-000000000011', 'teen-player@example.com');

insert into public.clubs (id, slug, name, short_name) values
  ('00000000-0000-4000-8000-000000000002', 'other', 'Other Club', 'OC');
insert into public.teams (id, club_id, abbr, name) values
  ('00000000-0000-4000-8901-000000000001', '00000000-0000-4000-8000-000000000002', 'U12', '{"en":"U12"}');
insert into public.players (id, club_id, team_id, first_name, last_name) values
  ('00000000-0000-4000-8902-000000000001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8901-000000000001', 'Other', 'Kid');
insert into public.player_private (player_id, club_id, birth_date) values
  ('00000000-0000-4000-8002-000000000001', '00000000-0000-4000-8000-000000000001', '2015-04-01'),
  ('00000000-0000-4000-8902-000000000001', '00000000-0000-4000-8000-000000000002', '2015-05-01')
  on conflict (player_id) do update set birth_date = excluded.birth_date;

insert into public.guardians (player_id, user_id, club_id) values
  ('00000000-0000-4000-8002-000000000001', '00000000-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8002-000000000002', '00000000-0000-4000-8000-0000000000bb', '00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8902-000000000001', '00000000-0000-4000-8000-0000000000dd', '00000000-0000-4000-8000-000000000002');
insert into public.team_staff (team_id, user_id, club_id, role) values
  ('00000000-0000-4000-8001-000000000001', '00000000-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-000000000001', 'coach'),
  ('00000000-0000-4000-8001-000000000002', '00000000-0000-4000-8000-0000000000cc', '00000000-0000-4000-8000-000000000001', 'head_coach');
insert into public.club_members (club_id, user_id, role) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000ff', 'club_admin');
insert into public.notifications (club_id, user_id, title) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000aa', '{"en":"For A"}'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000bb', '{"en":"For B"}');
insert into public.events (id, club_id, team_id, type, visibility, title, starts_at) values
  ('00000000-0000-4000-8903-000000000001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8901-000000000001',
   'practice', 'team', '{"en":"Other club practice"}', now() + interval '2 days');
insert into public.invite_codes (code, club_id, team_id, role) values
  ('U12PARENT', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8001-000000000001', 'parent');

-- ── Helpers ─────────────────────────────────────────────────────────────────
create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAILED: %', label; end if;
  raise notice 'ok: %', label;
end $$;

create function pg_temp.fails(stmt text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok: % (%)', label, sqlerrm;
    return;
  end;
  raise exception 'FAILED (statement succeeded): %', label;
end $$;

-- Ids used below
\set club1 '''00000000-0000-4000-8000-000000000001'''
\set u12 '''00000000-0000-4000-8001-000000000001'''
\set luca '''00000000-0000-4000-8002-000000000001'''
\set noah '''00000000-0000-4000-8002-000000000002'''
\set lars_u18 '''00000000-0000-4000-8002-000000000021'''
\set u12_game '''00000000-0000-4000-8003-000000000003'''
\set u18_game '''00000000-0000-4000-8003-000000000004'''
\set u12_notice '''00000000-0000-4000-8004-000000000001'''

set client_min_messages = notice;

-- ── Anonymous visitor ───────────────────────────────────────────────────────
begin;
set local role anon;
select pg_temp.check((select count(*) from public.clubs) = 3, 'anon sees active clubs');
select pg_temp.check((select count(*) from public.teams where club_id = :club1) = 5, 'anon sees public team list');
select pg_temp.check((select count(*) from public.players) = 0, 'anon cannot see any players');
select pg_temp.check((select count(*) from public.posts where visibility = 'public' and club_id = :club1) = 3, 'anon sees public posts');
select pg_temp.check(not exists (select 1 from public.posts where id = :u12_notice), 'anon cannot see team notice');
select pg_temp.check(not exists (select 1 from public.events where visibility = 'team'), 'anon cannot see team-only events');
select pg_temp.fails($$insert into public.posts (club_id, title, body) values ('00000000-0000-4000-8000-000000000001', '{"en":"x"}', '{"en":"x"}')$$, 'anon cannot write posts');
select pg_temp.fails($$select public.set_rsvp('00000000-0000-4000-8003-000000000003', '00000000-0000-4000-8002-000000000001', 'going')$$, 'anon cannot RSVP');
rollback;

-- ── Parent of Luca and U12 coach (user A) ───────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
select pg_temp.check((select count(*) from public.players where club_id = :club1) = 70, 'A sees club 1 roster');
select pg_temp.check((select count(*) from public.players where club_id <> :club1) = 0, 'A cannot see club 2 players');
select pg_temp.check(exists (select 1 from public.posts where id = :u12_notice), 'A sees U12 notice');
select pg_temp.check((select count(*) from public.player_private where player_id = :luca) = 1, 'A sees own child private data');
select pg_temp.check((select count(*) from public.player_private where player_id = :noah) = 1, 'U12 coach sees Noah''s private data');
select pg_temp.check((select count(*) from public.player_private) = 14, 'A sees private data of U12 only');
select pg_temp.check((select count(*) from public.player_private where club_id <> :club1) = 0, 'A cannot see other club private data');
select pg_temp.check((select count(*) from public.attendance where event_id = :u12_game) = 6, 'A as U12 coach sees all U12 replies');
select public.set_rsvp(:u12_game, :luca, 'absent', 'sick');
select pg_temp.check((select status = 'absent' and reason = 'sick' from public.attendance where event_id = :u12_game and player_id = :luca), 'A can RSVP for Luca');
select public.set_rsvp(:u12_game, :luca, 'going', 'sick');
select pg_temp.check((select reason is null from public.attendance where event_id = :u12_game and player_id = :luca), 'reason is cleared when going');
select pg_temp.check((select going = 5 and absent = 1 and maybe = 1 and no_reply = 7 and total = 14 from public.attendance_summary(:u12_game)), 'A gets attendance summary');
select public.set_check_in(:u12_game, :noah, true);
select pg_temp.check((select checked_in from public.attendance where event_id = :u12_game and player_id = :noah), 'A can check in a U12 player');
select pg_temp.fails($$select public.set_check_in('00000000-0000-4000-8003-000000000004', '00000000-0000-4000-8002-000000000021', true)$$, 'A cannot check in U18 player');
select pg_temp.fails($$select public.set_rsvp('00000000-0000-4000-8003-000000000004', '00000000-0000-4000-8002-000000000001', 'going')$$, 'cannot RSVP a player for another team''s event');
select pg_temp.check((select count(*) from public.notifications) = 1, 'A sees only own notifications');
update public.notifications set read_at = now();
select pg_temp.check((select read_at is not null from public.notifications), 'A can mark own notification read');
select pg_temp.fails($$update public.notifications set title = '{"en":"hacked"}'$$, 'A cannot rewrite notification text');
insert into public.post_reads (post_id, user_id, club_id) values (:u12_notice, '00000000-0000-4000-8000-0000000000aa', :club1);
select pg_temp.check((select read_by = 1 and audience = 2 from public.post_read_receipt(:u12_notice)), 'A gets read receipt for U12 notice');
select pg_temp.fails($$insert into public.post_reads (post_id, user_id, club_id) values ('00000000-0000-4000-8004-000000000001', '00000000-0000-4000-8000-0000000000bb', '00000000-0000-4000-8000-000000000001')$$, 'A cannot mark a post read for someone else');
insert into public.posts (club_id, team_id, kind, visibility, title, body) values (:club1, :u12, 'notice', 'team', '{"en":"Coach post"}', '{"en":"x"}');
select pg_temp.fails($$insert into public.posts (club_id, team_id, title, body) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8001-000000000002', '{"en":"x"}', '{"en":"x"}')$$, 'A cannot post for U18');
select pg_temp.fails($$insert into public.posts (club_id, title, body) values ('00000000-0000-4000-8000-000000000001', '{"en":"x"}', '{"en":"x"}')$$, 'A (not club admin) cannot post club-wide');
rollback;

-- ── Parent of Noah only (user B) ────────────────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000bb"}', true);
select pg_temp.check(exists (select 1 from public.posts where id = :u12_notice), 'B sees U12 notice');
select pg_temp.check((select count(*) from public.attendance) = 2 and (select bool_and(player_id = :noah) from public.attendance), 'B sees only Noah''s attendance');
select pg_temp.check((select count(*) from public.player_private) = 1 and (select bool_and(player_id = :noah) from public.player_private), 'B sees only Noah''s private data');
select public.set_rsvp(:u12_game, :noah, 'maybe');
select pg_temp.fails($$select public.set_rsvp('00000000-0000-4000-8003-000000000003', '00000000-0000-4000-8002-000000000001', 'absent', 'sick')$$, 'B cannot RSVP for Luca');
select pg_temp.fails($$select * from public.attendance_summary('00000000-0000-4000-8003-000000000003')$$, 'B (parent) cannot get coach summary');
select pg_temp.fails($$select * from public.post_read_receipt('00000000-0000-4000-8004-000000000001')$$, 'B cannot get read receipts');
select pg_temp.fails($$select public.set_check_in('00000000-0000-4000-8003-000000000003', '00000000-0000-4000-8002-000000000002', true)$$, 'B cannot check in');
select pg_temp.check((select count(*) from public.notifications) = 1 and (select title->>'en' from public.notifications) = 'For B', 'B sees only own notification');
update public.players set jersey_number = '99' where id = :noah;
select pg_temp.check((select jersey_number from public.players where id = :noah) = '1', 'B cannot edit the roster');
rollback;

-- ── U18 coach (user C) ──────────────────────────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000cc"}', true);
select pg_temp.check(not exists (select 1 from public.posts where id = :u12_notice), 'C cannot see U12 team notice');
select pg_temp.check((select count(*) from public.attendance where event_id = :u12_game) = 0, 'C cannot see U12 attendance');
select pg_temp.fails($$select * from public.attendance_summary('00000000-0000-4000-8003-000000000003')$$, 'C cannot get U12 summary');
select pg_temp.check((select total = 14 from public.attendance_summary(:u18_game)), 'C gets U18 summary');
select public.set_check_in(:u18_game, :lars_u18, true);
rollback;

-- ── Parent in another club (user D) ─────────────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000dd"}', true);
select pg_temp.check((select count(*) from public.players) = 1, 'D sees only own club roster');
select pg_temp.check((select count(*) from public.player_private) = 1, 'D sees only own child private data');
select pg_temp.check(not exists (select 1 from public.posts where id = :u12_notice), 'D cannot see club 1 team notice');
select pg_temp.check((select count(*) from public.season_stats) = 0, 'D cannot see club 1 stats');
select pg_temp.check(exists (select 1 from public.events where title->>'en' = 'Other club practice'), 'D sees own team event');
select pg_temp.fails($$select public.set_rsvp('00000000-0000-4000-8003-000000000003', '00000000-0000-4000-8002-000000000001', 'going')$$, 'D cannot RSVP in club 1');
select pg_temp.fails($$insert into public.players (club_id, team_id, first_name, last_name) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8001-000000000001', 'X', 'Y')$$, 'D cannot add players to club 1');
rollback;

-- ── Outsider with an invite code (user E) ───────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ee"}', true);
select pg_temp.check((select count(*) from public.players) = 0, 'E sees no players before joining');
select pg_temp.fails($$select public.redeem_invite('U12PARENT')$$, 'parent code requires choosing a player');
select pg_temp.fails($$select public.redeem_invite('U12PARENT', '00000000-0000-4000-8002-000000000021')$$, 'parent code rejects a player of another team');
select pg_temp.fails($$select public.redeem_invite('NOPE00')$$, 'unknown code is rejected');
select public.redeem_invite('u12parent', :noah);
select pg_temp.check((select count(*) from public.players where club_id = :club1) = 70, 'E sees roster after joining');
select pg_temp.check((select count(*) from public.attendance) = 0 or (select bool_and(player_id = :noah) from public.attendance), 'E sees only linked child attendance');
rollback;

-- ── Club admin ──────────────────────────────────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ff"}', true);
insert into public.posts (club_id, title, body) values (:club1, '{"en":"Club news"}', '{"en":"x"}');
select pg_temp.check((select total = 14 from public.attendance_summary(:u12_game)), 'club admin gets any team summary');
select pg_temp.check((select count(*) from public.players where club_id <> :club1) = 0, 'club admin cannot see other clubs');
rollback;

-- ── Join requests: parent (user E) approved by the U12 coach (user A) ──────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ee"}', true);
select pg_temp.check((select access from public.my_access() where club_id = :club1) = 'none', 'E starts with no access');
select pg_temp.fails($$select public.request_join('00000000-0000-4000-8000-000000000001', 'parent', 'Eva Muster', '')$$, 'request needs privacy consent');
select pg_temp.fails($$select public.request_join('00000000-0000-4000-8000-000000000001', 'parent', 'Eva Muster', '2026-12', null)$$, 'parent request needs a team');
select public.request_join(:club1, 'parent', 'Eva Muster', '2026-12', :u12, null, 'Mia', 'Muster', '2016-03-01');
select pg_temp.check((select access from public.my_access() where club_id = :club1) = 'pending', 'E is pending');
select pg_temp.check((select privacy_version = '2026-12' and display_name = 'Eva Muster' from public.profiles where id = '00000000-0000-4000-8000-0000000000ee'), 'consent and name are recorded');
select pg_temp.check((select count(*) from public.players) = 0, 'pending E still sees no players');
select pg_temp.fails($$select public.approve_join((select id from public.join_requests limit 1))$$, 'E cannot approve own request');
select pg_temp.fails($$insert into public.join_requests (club_id, user_id, role, full_name) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000ee', 'staff', 'Sneaky')$$, 'no direct writes to join requests');
-- B (a U12 parent, not staff) does not see it
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000bb"}', true);
select pg_temp.check((select count(*) from public.join_requests) = 0, 'B cannot see join requests');
-- C coaches U18: neither sees nor decides U12 requests
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000cc"}', true);
select pg_temp.check((select count(*) from public.join_requests) = 0, 'U18 coach cannot see U12 requests');
-- A coaches U12
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
select pg_temp.check((select count(*) from public.notifications where link_type = 'join_request') = 1, 'U12 coach is notified of the request');
select pg_temp.fails($$select public.approve_join((select id from public.join_requests where full_name = 'Eva Muster'), null, 'coach', true)$$, 'coach cannot make a club admin');
select public.approve_join((select id from public.join_requests where full_name = 'Eva Muster'));
select pg_temp.check((select status = 'approved' and player_id is not null from public.join_requests where full_name = 'Eva Muster'), 'request approved and linked');
select pg_temp.check((select count(*) from public.players where first_name = 'Mia' and last_name = 'Muster' and team_id = :u12) = 1, 'child added to U12');
select pg_temp.check((select birth_date = '2016-03-01' from public.player_private p join public.players x on x.id = p.player_id where x.last_name = 'Muster'), 'child birth date kept private');
select pg_temp.fails($$select public.reject_join((select id from public.join_requests where full_name = 'Eva Muster'))$$, 'decided request cannot be decided again');
-- E is now in
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ee"}', true);
select pg_temp.check((select access from public.my_access() where club_id = :club1) = 'member', 'E is a member after approval');
select pg_temp.check((select count(*) from public.guardians where user_id = '00000000-0000-4000-8000-0000000000ee') = 1, 'E is guardian of Mia');
select pg_temp.check((select count(*) from public.notifications where title->>'en' like 'Welcome%') = 1, 'E is told about the approval');
select pg_temp.fails($$select public.request_join('00000000-0000-4000-8000-000000000001', 'parent', 'Eva', '2026-12', '00000000-0000-4000-8001-000000000001', null, 'A', 'B')$$, 'members cannot request again');
-- E adds two more children; both wait at the same time
select public.request_child(:club1, :u12, 'Leo', 'Muster', '2014-06-01');
select public.request_child(:club1, :u12, 'Ida', 'Muster');
select pg_temp.check((select count(*) from public.join_requests where status = 'pending' and role = 'parent') = 2, 'a parent can ask for several children at once');
select pg_temp.check((select access from public.my_access() where club_id = :club1) = 'member', 'E stays a member while children wait');
select pg_temp.fails($$select public.request_child('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8001-000000000001', 'leo', 'muster')$$, 'the same child cannot be asked for twice');
select pg_temp.fails($$select public.request_child('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8001-000000000001', 'Mia', 'Muster')$$, 'a child already linked cannot be asked for again');
select pg_temp.fails($$select public.request_child('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8901-000000000001', 'Leo', 'Muster')$$, 'children only in a club you belong to');
select public.cancel_join_request((select id from public.join_requests where child_first_name = 'Ida'));
-- A (U12 coach) approves Leo
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
select public.approve_join((select id from public.join_requests where child_first_name = 'Leo'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ee"}', true);
select pg_temp.check((select count(*) from public.guardians where user_id = '00000000-0000-4000-8000-0000000000ee') = 2, 'E is parent of Mia and Leo');
select pg_temp.check((select count(*) from public.join_requests where status = 'pending') = 0, 'cancelled request is gone');
-- A coach cannot approve their own child request; a club admin can decide it
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
select public.request_child(:club1, :u12, 'Max', 'Coach');
select pg_temp.fails($$select public.approve_join((select id from public.join_requests where child_first_name = 'Max'))$$, 'coaches cannot approve their own child');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ff"}', true);
select public.approve_join((select id from public.join_requests where child_first_name = 'Max'));
select pg_temp.check((select count(*) from public.guardians where user_id = '00000000-0000-4000-8000-0000000000aa') = 2, 'club admin approves the coach''s child');
-- Not members: no child requests
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000dd"}', true);
select pg_temp.fails($$select public.request_child('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8001-000000000001', 'X', 'Y')$$, 'outsiders cannot add children');
rollback;

-- ── Join requests: staff only by club admins, players by age ───────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ee"}', true);
select public.request_join(:club1, 'staff', 'Eva Coach', '2026-12', :u12);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000011"}', true);
select pg_temp.fails($$select public.request_join('00000000-0000-4000-8000-000000000001', 'player', 'Tim Jung', '2026-12', '00000000-0000-4000-8001-000000000001', (current_date - interval '12 years')::date)$$, 'under-14 players cannot have their own account');
select public.request_join(:club1, 'player', 'Tim Teen', '2026-12', :u12, (current_date - interval '15 years')::date);
select pg_temp.check((select count(*) from public.join_requests) = 1, 'applicant sees only own request');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
select pg_temp.check((select count(*) from public.join_requests where status = 'pending') = 1, 'coach sees player request but not staff request');
select pg_temp.fails($$select public.approve_join((select r.id from public.join_requests r where r.role = 'staff'))$$, 'coach cannot approve staff');
select public.reject_join((select id from public.join_requests where full_name = 'Tim Teen'), 'Please come to a practice first');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000011"}', true);
select pg_temp.check((select access = 'rejected' and decision_note like 'Please%' from public.my_access() where club_id = :club1), 'player sees the rejection and note');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ff"}', true);
select pg_temp.check((select count(*) from public.join_requests where status = 'pending') = 1, 'club admin sees staff request');
select public.approve_join((select id from public.join_requests where full_name = 'Eva Coach'), null, 'head_coach');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ee"}', true);
select pg_temp.check((select role = 'head_coach' from public.team_staff where user_id = '00000000-0000-4000-8000-0000000000ee'), 'approved staff coaches U12');
insert into public.events (club_id, team_id, type, visibility, title, starts_at)
values (:club1, :u12, 'practice', 'team', '{"en":"Extra practice"}', now() + interval '3 days');
rollback;

-- ── Fans ────────────────────────────────────────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ee"}', true);
select public.follow_club(:club1, '2026-12');
select pg_temp.check((select access from public.my_access() where club_id = :club1) = 'fan', 'E follows as a fan');
select pg_temp.check((select count(*) from public.players) = 0, 'fans see no roster');
select pg_temp.check(not exists (select 1 from public.posts where id = :u12_notice), 'fans cannot see team notices');
rollback;

-- ── Creating and changing the schedule notifies the team ───────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
insert into public.events (id, club_id, team_id, type, visibility, title, starts_at)
values ('00000000-0000-4000-8003-0000000000f1', :club1, :u12, 'practice', 'team', '{"en":"Extra practice"}', now() + interval '3 days');
select pg_temp.check((select created_by = '00000000-0000-4000-8000-0000000000aa' from public.events where id = '00000000-0000-4000-8003-0000000000f1'), 'created_by is filled in');
select pg_temp.check((select count(*) from public.notifications where link_id = '00000000-0000-4000-8003-0000000000f1') = 0, 'the author is not notified');
select pg_temp.fails($$insert into public.events (club_id, type, title, starts_at) values ('00000000-0000-4000-8000-000000000001', 'event', '{"en":"x"}', now())$$, 'coach cannot add club-wide events');
update public.events set starts_at = starts_at + interval '1 hour' where id = '00000000-0000-4000-8003-0000000000f1';
update public.events set status = 'cancelled' where id = '00000000-0000-4000-8003-0000000000f1';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000bb"}', true);
select pg_temp.check((select count(*) from public.notifications where link_id = '00000000-0000-4000-8003-0000000000f1') = 3, 'U12 parent gets new, changed and cancelled');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000cc"}', true);
select pg_temp.check((select count(*) from public.notifications where link_id = '00000000-0000-4000-8003-0000000000f1') = 0, 'U18 coach is not notified');
update public.events set title = '{"en":"hijacked"}' where id = '00000000-0000-4000-8003-0000000000f1';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ff"}', true);
select pg_temp.check((select title->>'en' from public.events where id = '00000000-0000-4000-8003-0000000000f1') = 'Extra practice', 'U18 coach cannot edit U12 events');
insert into public.posts (club_id, kind, visibility, title, body) values (:club1, 'news', 'public', '{"en":"Club party"}', '{"en":"x"}');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000cc"}', true);
select pg_temp.check((select count(*) from public.notifications where title->>'en' = 'Club party') = 1, 'club-wide post reaches all members');
rollback;

-- ── Push notifications ──────────────────────────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000bb"}', true);
select pg_temp.fails($$select public.register_push_token('not-a-token', 'ios')$$, 'push token format is checked');
select public.register_push_token('ExponentPushToken[bbb]', 'ios');
select public.set_my_locale('de');
select pg_temp.fails($$insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[x]', '00000000-0000-4000-8000-0000000000aa', 'ios')$$, 'no direct writes to push tokens');
select pg_temp.fails($$select public.push_messages(array[]::uuid[])$$, 'clients cannot build push messages');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
select public.register_push_token('ExponentPushToken[aaa]', 'android');
select pg_temp.check((select count(*) from public.push_tokens) = 1, 'A sees only own push token');
insert into public.events (club_id, team_id, type, visibility, title, starts_at)
values (:club1, :u12, 'practice', 'team', '{"en":"Push practice","de":"Push-Training"}', now() + interval '3 days');
reset role;
select pg_temp.check((select count(*) from net.test_requests) = 1, 'one batched push request for the new event');
select pg_temp.check((select r.body @> '[{"to":"ExponentPushToken[bbb]","title":"Push-Training","channelId":"default"}]' from net.test_requests r), 'B gets the push in German');
select pg_temp.check((select not r.body::text like '%ExponentPushToken[aaa]%' from net.test_requests r), 'the author gets no push');
select pg_temp.check((select r.body -> 0 -> 'data' ->> 'linkType' = 'event' from net.test_requests r), 'push opens the event');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000bb"}', true);
select public.unregister_push_token('ExponentPushToken[bbb]');
select pg_temp.check((select count(*) from public.push_tokens) = 0, 'B can remove own token');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
select public.register_push_token('ExponentPushToken[bbb]', 'ios');
select pg_temp.check((select count(*) from public.push_tokens) = 2, 'a shared phone moves to the new user');
-- B signed out offline: the token stayed theirs. The next user on the phone releases it.
select public.register_push_token('ExponentPushToken[ccc]', 'ios');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000bb"}', true);
select public.register_push_token('ExponentPushToken[ccc]', 'ios');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
select public.release_push_token('ExponentPushToken[ccc]');
reset role;
select pg_temp.check(not exists (select 1 from public.push_tokens where token = 'ExponentPushToken[ccc]'), 'the next user releases a token left behind');
set local role authenticated;
select public.release_push_token('ExponentPushToken[bbb]');
reset role;
select pg_temp.check(exists (select 1 from public.push_tokens where token = 'ExponentPushToken[bbb]'), 'releasing never removes your own registration');
set local role anon;
select pg_temp.fails($$select public.release_push_token('ExponentPushToken[bbb]')$$, 'guests cannot release push tokens');
rollback;

-- Old tokens of phones that stopped opening the app are pruned.
begin;
insert into public.push_tokens (token, user_id, platform, updated_at) values
  ('ExponentPushToken[old]', '00000000-0000-4000-8000-0000000000aa', 'ios', now() - interval '200 days'),
  ('ExponentPushToken[new]', '00000000-0000-4000-8000-0000000000aa', 'ios', now());
select public.prune_push_tokens();
select pg_temp.check((select array_agg(token order by token) from public.push_tokens) = array['ExponentPushToken[new]'], 'stale push tokens are pruned');
set local role authenticated;
select pg_temp.fails($$select public.prune_push_tokens()$$, 'clients cannot prune push tokens');
rollback;

-- ── Hardening: what guests may call or write ───────────────────────────────
begin;
set local role anon;
select pg_temp.fails($$select public.is_minor('00000000-0000-4000-8002-000000000001')$$, 'guests cannot ask whether a player is a minor');
select pg_temp.fails($$select public.shares_club('00000000-0000-4000-8000-0000000000aa')$$, 'guests cannot probe who shares a club');
select pg_temp.fails($$select public.can_manage_player('00000000-0000-4000-8002-000000000001')$$, 'guests cannot call can_manage_player');
select pg_temp.fails($$select public.team_of_player('00000000-0000-4000-8002-000000000001')$$, 'guests cannot look up a player''s team');
select pg_temp.check(not has_table_privilege('anon', 'public.sports', 'insert'), 'guests have no write grant on sports');
select pg_temp.check(not has_table_privilege('anon', 'public.judo_profiles', 'update'), 'guests have no write grant on judo profiles');
-- Guests still see public posts and events (the policies they use keep working).
select pg_temp.check((select count(*) from public.posts) > 0, 'guests still read public posts');
select pg_temp.check((select count(*) from public.events) > 0, 'guests still read public events');
rollback;
begin;
select pg_temp.check(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('club_datetime', 'uuid_or_null', 'is_localized', 'season_of', 'judo_grade_rank')
    and not coalesce(p.proconfig, '{}') @> array['search_path=""']
), 'helper functions have a fixed search_path');
rollback;

-- ── Post photos ─────────────────────────────────────────────────────────────
\set img '''00000000-0000-4000-8000-000000000001/11111111-1111-4111-8111-111111111111.jpg'''
\set img_team '''00000000-0000-4000-8000-000000000001/22222222-2222-4222-8222-222222222222.jpg'''
begin;
set local role authenticated;
-- A (U12 coach) uploads two photos and uses them on a public post and a team-only notice
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
insert into storage.objects (bucket_id, name) values ('post-images', :img), ('post-images', :img_team);
select pg_temp.fails($$insert into storage.objects (bucket_id, name) values ('post-images', '00000000-0000-4000-8000-000000000002/33333333-3333-4333-8333-333333333333.jpg')$$, 'coach cannot upload into another club');
select pg_temp.fails($$insert into public.posts (club_id, team_id, kind, visibility, title, body, image_path) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8001-000000000001', 'report', 'public', '{"en":"x"}', '{"en":"x"}', '00000000-0000-4000-8000-000000000001/11111111-1111-4111-8111-111111111111.jpg')$$, 'a photo needs the consent confirmation');
select pg_temp.fails($$insert into public.posts (club_id, team_id, kind, visibility, title, body, image_path, image_consent) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8001-000000000001', 'report', 'public', '{"en":"x"}', '{"en":"x"}', '00000000-0000-4000-8000-000000000002/11111111-1111-4111-8111-111111111111.jpg', true)$$, 'a photo must be in the post''s club folder');
insert into public.posts (club_id, team_id, kind, visibility, title, body, image_path, image_consent)
values (:club1, :u12, 'report', 'public', '{"en":"Photo report"}', '{"en":"x"}', :img, true),
       (:club1, :u12, 'notice', 'team', '{"en":"Team photo"}', '{"en":"x"}', :img_team, true);
-- B: other parent in U12 sees both
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000bb"}', true);
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'post-images') = 2, 'U12 parent sees both photos');
select pg_temp.fails($$insert into storage.objects (bucket_id, name) values ('post-images', '00000000-0000-4000-8000-000000000001/44444444-4444-4444-8444-444444444444.jpg')$$, 'parents cannot upload');
delete from storage.objects where name = '00000000-0000-4000-8000-000000000001/11111111-1111-4111-8111-111111111111.jpg';
-- C: U18 coach sees only the public one
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000cc"}', true);
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'post-images') = 1, 'parent could not delete; U18 coach sees only the public photo');
-- anon sees only the public one
set local role anon;
select pg_temp.check((select array_agg(name) from storage.objects) = array[:img], 'anon sees only the public post photo');
rollback;

-- ── Profile photos ──────────────────────────────────────────────────────────
-- Luca (minor, parent A) and Lars (U18; make him an adult with his own account, user E)
\set luca_photo '''00000000-0000-4000-8000-000000000001/players/00000000-0000-4000-8002-000000000001/55555555-5555-4555-8555-555555555555.jpg'''
begin;
update public.players set user_id = '00000000-0000-4000-8000-0000000000ee' where id = :lars_u18;
insert into public.player_private (player_id, club_id, birth_date) values (:lars_u18, :club1, current_date - interval '19 years')
  on conflict (player_id) do update set birth_date = excluded.birth_date;
-- make B a guardian of Luca too, and the U18 coach C cannot touch U12 photos
insert into public.guardians (player_id, user_id, club_id) values (:luca, '00000000-0000-4000-8000-0000000000bb', :club1);
set local role authenticated;
-- A is U12 coach and Luca's parent; use club admin F as the uploading coach for clarity
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ff"}', true);
insert into storage.objects (bucket_id, name) values ('avatars', :luca_photo);
select pg_temp.fails($$update public.players set photo_path = '00000000-0000-4000-8000-000000000001/players/00000000-0000-4000-8002-000000000001/55555555-5555-4555-8555-555555555555.jpg', photo_status = 'approved' where id = '00000000-0000-4000-8002-000000000001'$$, 'photo columns cannot be written directly');
select public.set_player_photo(:luca, :luca_photo);
select pg_temp.check((select photo_status = 'pending' from public.players where id = :luca), 'minor''s photo waits for a parent');
select pg_temp.fails($$select public.set_player_photo('00000000-0000-4000-8002-000000000002', '00000000-0000-4000-8000-000000000001/players/00000000-0000-4000-8002-000000000001/55555555-5555-4555-8555-555555555555.jpg')$$, 'photo must be in the player''s own folder');
-- C (U18 coach): cannot upload for U12, cannot see the pending photo
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000cc"}', true);
select pg_temp.fails($$insert into storage.objects (bucket_id, name) values ('avatars', '00000000-0000-4000-8000-000000000001/players/00000000-0000-4000-8002-000000000001/66666666-6666-4666-8666-666666666666.jpg')$$, 'U18 coach cannot upload a U12 photo');
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'avatars') = 0, 'pending photo is hidden from other coaches');
select pg_temp.fails($$select public.decide_player_photo('00000000-0000-4000-8002-000000000001', true)$$, 'only parents decide');
-- B (parent of Luca): is notified, sees it, agrees
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000bb"}', true);
select pg_temp.check((select count(*) from public.notifications where link_type = 'player' and link_id = :luca) = 1, 'parent is asked to agree');
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'avatars') = 1, 'parent sees the pending photo');
select public.decide_player_photo(:luca, true);
set local role anon;
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'avatars') = 1, 'approved photo is visible to fans');
set local role authenticated;
-- B changes their mind: declining removes the photo
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000bb"}', true);
select pg_temp.check(public.decide_player_photo(:luca, false) = :luca_photo, 'declining returns the file to delete');
select pg_temp.check((select photo_path is null and photo_status = 'declined' from public.players where id = :luca), 'declined photo is gone');
set local role anon;
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'avatars') = 0, 'declined photo is not shown');
set local role authenticated;
-- Adult player: shown right away, and he can remove it
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000cc"}', true);
select public.set_player_photo(:lars_u18, '00000000-0000-4000-8000-000000000001/players/00000000-0000-4000-8002-000000000021/77777777-7777-4777-8777-777777777777.jpg');
select pg_temp.check((select photo_status = 'approved' from public.players where id = :lars_u18), 'adult player''s photo shows right away');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ee"}', true);
select public.remove_player_photo(:lars_u18);
select pg_temp.check((select photo_path is null from public.players where id = :lars_u18), 'adult player removes own photo');
-- Own avatar of a coach: own folder only, visible to club members
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000cc"}', true);
insert into storage.objects (bucket_id, name) values ('avatars', 'users/00000000-0000-4000-8000-0000000000cc/88888888-8888-4888-8888-888888888888.jpg');
select pg_temp.fails($$insert into storage.objects (bucket_id, name) values ('avatars', 'users/00000000-0000-4000-8000-0000000000aa/88888888-8888-4888-8888-888888888888.jpg')$$, 'cannot upload into someone else''s folder');
select public.set_my_avatar('users/00000000-0000-4000-8000-0000000000cc/88888888-8888-4888-8888-888888888888.jpg');
select pg_temp.fails($$update public.profiles set avatar_path = null$$, 'avatar column only changes through set_my_avatar');
rollback;

-- ── Multi-sport and judo ────────────────────────────────────────────────────
\set judo_club '''00000000-0000-4000-8100-000000000001'''
\set kids '''00000000-0000-4000-8101-000000000001'''
\set squad '''00000000-0000-4000-8101-000000000004'''
\set lena '''00000000-0000-4000-8102-000000000001'''
\set aiko '''00000000-0000-4000-8102-000000000010'''
\set nils '''00000000-0000-4000-8102-000000000031'''
begin;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000021', 'judo-coach-kids@example.com'),
  ('00000000-0000-4000-8000-000000000022', 'judo-parent-lena@example.com'),
  ('00000000-0000-4000-8000-000000000023', 'judo-parent-other@example.com');
insert into public.team_staff (team_id, user_id, club_id) values (:kids, '00000000-0000-4000-8000-000000000021', :judo_club);
insert into public.guardians (player_id, user_id, club_id) values
  (:lena, '00000000-0000-4000-8000-000000000022', :judo_club),
  ('00000000-0000-4000-8102-000000000002', '00000000-0000-4000-8000-000000000023', :judo_club),
  (:nils, '00000000-0000-4000-8000-000000000023', :judo_club);
-- Sports (as owner)
select pg_temp.check((select sports = array['judo'] from public.clubs where id = :judo_club), 'judo club offers judo');
select pg_temp.check((select bool_and(sport = 'judo') from public.teams where club_id = :judo_club), 'judo groups are judo');
insert into public.teams (id, club_id, abbr, name) values ('00000000-0000-4000-8101-000000000099', :judo_club, 'X', '{"en":"New group"}');
select pg_temp.check((select sport = 'judo' from public.teams where id = '00000000-0000-4000-8101-000000000099'), 'a new team gets the club''s main sport');
select pg_temp.fails($$insert into public.teams (club_id, abbr, name, sport) values ('00000000-0000-4000-8100-000000000001', 'B', '{"en":"B"}', 'baseball')$$, 'a team''s sport must be offered by the club');
select pg_temp.fails($$update public.clubs set sports = array['baseball'] where id = '00000000-0000-4000-8100-000000000001'$$, 'a sport in use cannot be removed');
select pg_temp.fails($$update public.clubs set sports = array['curling'] where id = '00000000-0000-4000-8000-000000000002'$$, 'unknown sports are rejected');
update public.clubs set sports = array['judo', 'baseball'] where id = :judo_club;
select pg_temp.check((select count(*) from public.teams where club_id = :judo_club) = 6, 'club can add a second sport');
update public.judo_profiles set licence_expires_on = current_date + 30 where player_id = :nils;
set local role authenticated;
-- Parent of Lena: sees belts and Lena's progress, not other children's licences, cannot write
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000022"}', true);
select pg_temp.check((select count(*) from public.judo_grades where club_id = :judo_club) > 10, 'members see belts');
select pg_temp.check((select count(*) from public.judo_profiles) = 1, 'parent sees only own child''s licence');
select pg_temp.check((select sessions = 27 and grade = '6kyu' and next_grade = '5kyu' and min_sessions = 30 and not eligible from public.judo_progress(null, :lena)), 'progress counts classes since the last grade');
select pg_temp.check((select sessions from public.judo_progress(null, :aiko)) = 0, 'parent sees no classes of other children');
select pg_temp.fails($$insert into public.judo_grades (player_id, club_id, grade, awarded_on) values ('00000000-0000-4000-8102-000000000001', '00000000-0000-4000-8100-000000000001', '5kyu', current_date)$$, 'parents cannot award belts');
update public.judo_profiles set licence_number = 'X' where player_id = :lena;
select pg_temp.check((select licence_number is null from public.judo_profiles where player_id = :lena), 'parents cannot edit licences');
-- Kids coach: sees the whole group, awards a belt, cannot touch the competition squad
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000021"}', true);
select pg_temp.check((select count(*) from public.judo_progress(:kids)) = 10, 'coach sees the group''s progress');
select pg_temp.check((select eligible from public.judo_progress(:kids) where player_id = :aiko), 'coach sees who is ready for the grading');
insert into public.judo_grades (player_id, club_id, grade, awarded_on, examiner) values (:aiko, :judo_club, '5kyu', current_date, 'Test');
select pg_temp.check((select grade = '5kyu' and sessions = 0 and next_grade = '4kyu' from public.judo_progress(null, :aiko)), 'a new grade restarts the count');
select pg_temp.fails($$insert into public.judo_grades (player_id, club_id, grade, awarded_on) values ('00000000-0000-4000-8102-000000000031', '00000000-0000-4000-8100-000000000001', '1dan', current_date)$$, 'coach of another group cannot award belts');
select pg_temp.fails($$insert into public.judo_grade_rules (club_id, grade, min_age) values ('00000000-0000-4000-8100-000000000001', '2dan', 20)$$, 'only club admins set grading rules');
select pg_temp.fails($$insert into public.judo_grades (player_id, club_id, grade, awarded_on) values ('00000000-0000-4000-8102-000000000002', '00000000-0000-4000-8100-000000000001', '7kyu', current_date)$$, 'unknown grades are rejected');
-- Baseball members cannot see judo data
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
select pg_temp.check((select count(*) from public.judo_grades) = 0, 'other clubs see no belts');
reset role;
-- Licence reminder (daily job): Nils (30 days) gets one, sent to the squad's staff and family
select pg_temp.check(public.notify_licence_expiry() = 1, 'licence reminder for licences running out in 30 days');
select pg_temp.check((select count(*) from public.notifications where link_type = 'player' and link_id = :nils and user_id = '00000000-0000-4000-8000-000000000023') = 1, 'the parent gets the licence reminder');
rollback;

-- ── Team management ─────────────────────────────────────────────────────────
begin;
update public.profiles set display_name = 'Carla Coach' where id = '00000000-0000-4000-8000-0000000000cc';
set local role authenticated;
-- Coach A (not a club admin) cannot manage teams
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
select pg_temp.fails($$select public.start_new_season('00000000-0000-4000-8001-000000000001', 2030)$$, 'coaches cannot start a new season');
select pg_temp.fails($$select public.set_club_sports('00000000-0000-4000-8000-000000000001', array['baseball','judo'])$$, 'coaches cannot change the club''s sports');
select pg_temp.check((select count(*) from public.staff_candidates(:club1)) = 0, 'coaches get no list of people');
select pg_temp.check((select count(*) from public.team_staff_list(:u12)) = 1, 'members see who coaches a team');
update public.teams set archived_at = now() where id = :u12;
select pg_temp.check((select archived_at is null from public.teams where id = :u12), 'coaches cannot archive teams');
-- Club admin F
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ff"}', true);
select pg_temp.check((select count(*) from public.staff_candidates(:club1)) >= 3, 'club admin sees people who could coach');
insert into public.teams (club_id, abbr, name, level, age_group) values (:club1, 'U10', '{"en":"U10"}', 'youth', 'U10');
select pg_temp.check((select sport = 'baseball' from public.teams where club_id = :club1 and abbr = 'U10'), 'club admin adds a team in the main sport');
insert into public.team_staff (team_id, user_id, club_id, role)
  select id, '00000000-0000-4000-8000-0000000000cc', :club1, 'head_coach' from public.teams where club_id = :club1 and abbr = 'U10';
select pg_temp.check((select head_coach_name = 'Carla Coach' from public.teams where club_id = :club1 and abbr = 'U10'), 'head coach name follows the assigned coach');
update public.players set team_id = (select id from public.teams where club_id = :club1 and abbr = 'U10') where id = :noah;
select pg_temp.check((select t.abbr = 'U10' from public.players p join public.teams t on t.id = p.team_id where p.id = :noah), 'club admin moves a player up');
select public.start_new_season(:u12, 2030) as new_u12 \gset
select pg_temp.check((select archived_at is not null from public.teams where id = :u12), 'old season is archived');
select pg_temp.check((select season = 2030 and sport = 'baseball' and abbr = 'U12' from public.teams where id = :'new_u12'), 'new season copies the team');
select pg_temp.check((select count(*) from public.players where team_id = :'new_u12') = 13, 'players move to the new season');
select pg_temp.check((select count(*) from public.team_staff where team_id = :'new_u12') = 1, 'coaches move to the new season');
select pg_temp.check((select count(*) from public.events where team_id = :u12) > 0, 'old season keeps its games');
select public.set_club_sports(:club1, array['baseball', 'judo']);
select pg_temp.check((select sports = array['baseball','judo'] from public.clubs where id = :club1), 'club admin adds a sport');
rollback;

-- ── Several roles per account ───────────────────────────────────────────────
begin;
set local role authenticated;
-- Parent B (not an admin) cannot give roles
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000bb"}', true);
select pg_temp.check((select count(*) from public.club_people(:club1)) = 0, 'non-admins get no list of people');
select pg_temp.fails($$select public.set_club_admin('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000bb', true)$$, 'a parent cannot make themself club admin');
select pg_temp.fails($$select public.set_guardian('00000000-0000-4000-8002-000000000003', '00000000-0000-4000-8000-0000000000bb', true)$$, 'a parent cannot link themself to another child');
-- Club admin F
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ff"}', true);
-- Parent B also becomes club admin and keeps the parent role
select public.set_club_admin(:club1, '00000000-0000-4000-8000-0000000000bb', true);
select pg_temp.check((select is_admin and jsonb_array_length(children) = 1 from public.club_people(:club1) where user_id = '00000000-0000-4000-8000-0000000000bb'), 'a parent can also be club admin');
select pg_temp.check((select count(*) from public.guardians where user_id = '00000000-0000-4000-8000-0000000000bb') = 1, 'becoming admin keeps the child link');
-- Admin F also becomes a parent of Luca and a coach of U12
select public.set_guardian(:luca, '00000000-0000-4000-8000-0000000000ff', true);
insert into public.team_staff (team_id, user_id, club_id, role) values (:u12, '00000000-0000-4000-8000-0000000000ff', :club1, 'coach');
select pg_temp.check((select is_admin and jsonb_array_length(children) = 1 and jsonb_array_length(staff) = 1 from public.club_people(:club1) where user_id = '00000000-0000-4000-8000-0000000000ff'), 'admin + parent + coach at once');
select pg_temp.fails($$select public.set_guardian('00000000-0000-4000-8002-000000000001', '00000000-0000-4000-8000-0000000000dd', true)$$, 'roles only go to people in the club');
select pg_temp.fails($$select public.set_guardian('00000000-0000-4000-8902-000000000001', '00000000-0000-4000-8000-0000000000ff', true)$$, 'no roles in another club');
select pg_temp.fails($$select public.set_player_account('00000000-0000-4000-8002-000000000001', '00000000-0000-4000-8000-0000000000bb')$$, 'children under the minimum age get no own account');
select public.set_player_account(:lars_u18, '00000000-0000-4000-8000-0000000000bb');
select pg_temp.check((select user_id = '00000000-0000-4000-8000-0000000000bb' from public.players where id = :lars_u18), 'club admin links a player''s own account');
select public.set_player_account(:lars_u18, null);
select public.set_guardian(:luca, '00000000-0000-4000-8000-0000000000ff', false);
select pg_temp.check((select jsonb_array_length(children) = 0 from public.club_people(:club1) where user_id = '00000000-0000-4000-8000-0000000000ff'), 'club admin removes a parent role');
-- The last admin stays
select public.set_club_admin(:club1, '00000000-0000-4000-8000-0000000000bb', false);
select pg_temp.fails($$select public.set_club_admin('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000ff', false)$$, 'the last club admin cannot step down');
select pg_temp.fails($$delete from public.club_members where club_id = '00000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-4000-8000-0000000000ff'$$, 'the last club admin cannot be removed');
rollback;

-- ── Integrity across clubs (as owner, bypassing RLS) ────────────────────────
select pg_temp.fails($$insert into public.players (club_id, team_id, first_name, last_name) values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8001-000000000001', 'X', 'Y')$$, 'a player cannot point at another club''s team');
select pg_temp.fails($$insert into public.attendance (event_id, player_id, club_id) values ('00000000-0000-4000-8903-000000000001', '00000000-0000-4000-8002-000000000001', '00000000-0000-4000-8000-000000000002')$$, 'attendance cannot mix clubs');
select pg_temp.fails($$insert into public.posts (club_id, title, body) values ('00000000-0000-4000-8000-000000000001', '{"fr":"sans anglais"}', '{"en":"x"}')$$, 'localized text needs English');

\echo 'All RLS tests passed.'
