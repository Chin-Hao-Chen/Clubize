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
  ('00000000-0000-4000-8000-0000000000ff', 'club-admin@example.com');

insert into public.clubs (id, slug, name, short_name) values
  ('00000000-0000-4000-8000-000000000002', 'other', 'Other Club', 'OC');
insert into public.teams (id, club_id, abbr, name) values
  ('00000000-0000-4000-8901-000000000001', '00000000-0000-4000-8000-000000000002', 'U12', '{"en":"U12"}');
insert into public.players (id, club_id, team_id, first_name, last_name) values
  ('00000000-0000-4000-8902-000000000001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8901-000000000001', 'Other', 'Kid');
insert into public.player_private (player_id, club_id, birth_date) values
  ('00000000-0000-4000-8002-000000000001', '00000000-0000-4000-8000-000000000001', '2015-04-01'),
  ('00000000-0000-4000-8902-000000000001', '00000000-0000-4000-8000-000000000002', '2015-05-01');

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
select pg_temp.check((select count(*) from public.clubs) = 2, 'anon sees active clubs');
select pg_temp.check((select count(*) from public.teams where club_id = :club1) = 4, 'anon sees public team list');
select pg_temp.check((select count(*) from public.players) = 0, 'anon cannot see any players');
select pg_temp.check((select count(*) from public.posts where visibility = 'public') = 3, 'anon sees public posts');
select pg_temp.check(not exists (select 1 from public.posts where id = :u12_notice), 'anon cannot see team notice');
select pg_temp.check(not exists (select 1 from public.events where visibility = 'team'), 'anon cannot see team-only events');
select pg_temp.fails($$insert into public.posts (club_id, title, body) values ('00000000-0000-4000-8000-000000000001', '{"en":"x"}', '{"en":"x"}')$$, 'anon cannot write posts');
select pg_temp.fails($$select public.set_rsvp('00000000-0000-4000-8003-000000000003', '00000000-0000-4000-8002-000000000001', 'going')$$, 'anon cannot RSVP');
rollback;

-- ── Parent of Luca and U12 coach (user A) ───────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa"}', true);
select pg_temp.check((select count(*) from public.players where club_id = :club1) = 19, 'A sees club 1 roster');
select pg_temp.check((select count(*) from public.players where club_id <> :club1) = 0, 'A cannot see club 2 players');
select pg_temp.check(exists (select 1 from public.posts where id = :u12_notice), 'A sees U12 notice');
select pg_temp.check((select count(*) from public.player_private where player_id = :luca) = 1, 'A sees own child private data');
select pg_temp.check((select count(*) from public.player_private where player_id = :noah) = 0, 'staff sees Noah private row only if it exists (none seeded)');
select pg_temp.check((select count(*) from public.player_private) = 1, 'A cannot see other club private data');
select pg_temp.check((select count(*) from public.attendance where event_id = :u12_game) = 6, 'A as U12 coach sees all U12 replies');
select public.set_rsvp(:u12_game, :luca, 'absent', 'sick');
select pg_temp.check((select status = 'absent' and reason = 'sick' from public.attendance where event_id = :u12_game and player_id = :luca), 'A can RSVP for Luca');
select public.set_rsvp(:u12_game, :luca, 'going', 'sick');
select pg_temp.check((select reason is null from public.attendance where event_id = :u12_game and player_id = :luca), 'reason is cleared when going');
select pg_temp.check((select going = 5 and absent = 1 and maybe = 1 and no_reply = 3 and total = 10 from public.attendance_summary(:u12_game)), 'A gets attendance summary');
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
select pg_temp.check((select count(*) from public.player_private) = 0, 'B cannot see Luca''s private data');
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
select pg_temp.check((select total = 3 from public.attendance_summary(:u18_game)), 'C gets U18 summary');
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
select pg_temp.check((select count(*) from public.players where club_id = :club1) = 19, 'E sees roster after joining');
select pg_temp.check((select count(*) from public.attendance) = 0 or (select bool_and(player_id = :noah) from public.attendance), 'E sees only linked child attendance');
rollback;

-- ── Club admin ──────────────────────────────────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000ff"}', true);
insert into public.posts (club_id, title, body) values (:club1, '{"en":"Club news"}', '{"en":"x"}');
select pg_temp.check((select total = 10 from public.attendance_summary(:u12_game)), 'club admin gets any team summary');
select pg_temp.check((select count(*) from public.players where club_id <> :club1) = 0, 'club admin cannot see other clubs');
rollback;

-- ── Integrity across clubs (as owner, bypassing RLS) ────────────────────────
select pg_temp.fails($$insert into public.players (club_id, team_id, first_name, last_name) values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8001-000000000001', 'X', 'Y')$$, 'a player cannot point at another club''s team');
select pg_temp.fails($$insert into public.attendance (event_id, player_id, club_id) values ('00000000-0000-4000-8903-000000000001', '00000000-0000-4000-8002-000000000001', '00000000-0000-4000-8000-000000000002')$$, 'attendance cannot mix clubs');
select pg_temp.fails($$insert into public.posts (club_id, title, body) values ('00000000-0000-4000-8000-000000000001', '{"fr":"sans anglais"}', '{"en":"x"}')$$, 'localized text needs English');

\echo 'All RLS tests passed.'
