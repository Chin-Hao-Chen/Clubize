// Generates supabase/seed.sql and supabase/dev/link-demo-user.sql from src/data/demo.ts,
// so the in-app demo and the database seed never drift apart.
//
//   npm run db:seed
//
// Requires Node 22.18+ (runs the TypeScript demo file directly with type stripping).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const demo = await import(join(root, 'src/data/demo.ts'));

const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replaceAll("'", "''")}'`);
const j = (v) => (v === null || v === undefined ? 'null' : `${q(JSON.stringify(v))}::jsonb`);
const n = (v) => (v === null || v === undefined ? 'null' : String(v));
const b = (v) => (v === null || v === undefined ? 'null' : v ? 'true' : 'false');
const today = `(now() at time zone 'Europe/Zurich')::date`;
const at = (dayOffset, hhmm) => `((${today} + ${dayOffset}) + time '${hhmm}') at time zone 'Europe/Zurich'`;
const season = `public.season_of(now())`;
const values = (rows) => rows.map((r) => `  (${r.join(', ')})`).join(',\n');

const { judoDemo } = await import(join(root, 'src/data/demoJudo.ts'));

/** All inserts for one demo club (see DemoDataset in src/data/demo.ts). */
function seedClub(d) {
  const club = d.club;
  const parts = [];
  const add = (sql, rows) => rows.length && parts.push(`${sql}\n${values(rows)};\n`);
  add('insert into public.clubs (id, slug, name, short_name, primary_color, description, founded_year, home_field, sports) values',
    [[q(club.id), q(club.slug), q(club.name), q(club.shortName), q(club.primaryColor), j(club.description), n(club.foundedYear), q(club.homeField),
      `array[${club.sports.map(q).join(', ')}]`]]);
  add('insert into public.teams (id, club_id, sport, abbr, name, age_group, level, head_coach_name, wins, losses, sort) values',
    d.teams.map((t) => [q(t.id), q(club.id), q(t.sport ?? club.sports[0]), q(t.abbr), j(t.name), q(t.ageGroup), q(t.level), q(t.headCoach), n(t.wins), n(t.losses), n(t.sort)]));
  add('insert into public.players (id, club_id, team_id, first_name, last_name, jersey_number, position, bats, throws, joined_year) values',
    d.players.map((p) => [q(p.id), q(club.id), q(p.teamId), q(p.firstName), q(p.lastName), q(p.jerseyNumber), q(p.position), q(p.bats), q(p.throws), `${season} - ${p.joinedYearOffset}`]));
  add('insert into public.player_private (player_id, club_id, birth_date) values',
    d.players.filter((p) => p.age !== undefined).map((p) => [q(p.id), q(club.id), `${today} - ${Math.round(p.age * 365.25 + 40)}`]));
  add(`insert into public.season_stats (player_id, club_id, season,
  bat_g, ab, r, h, doubles, triples, hr, rbi, bb, hbp, sf, so, sb,
  pit_g, outs, p_h, p_r, er, p_bb, p_so, w, l, sv) values`,
    d.seasonStats.map((s) => {
      const bt = s.batting ?? {};
      const pt = s.pitching ?? {};
      const z = (v) => n(v ?? 0);
      return [q(s.playerId), q(club.id), `${season} + ${s.seasonOffset}`,
        z(bt.g), z(bt.ab), z(bt.r), z(bt.h), z(bt.doubles), z(bt.triples), z(bt.hr), z(bt.rbi), z(bt.bb), z(bt.hbp), z(bt.sf), z(bt.so), z(bt.sb),
        z(pt.g), z(pt.outs), z(pt.h), z(pt.r), z(pt.er), z(pt.bb), z(pt.so), z(pt.w), z(pt.l), z(pt.sv)];
    }));
  add(`insert into public.events (id, club_id, team_id, type, status, title, starts_at, ends_at, meet_at, meet_point,
  location_name, location_address, kit, opponent, is_home, team_score, opponent_score) values`,
    d.events.map((e) => [q(e.id), q(club.id), q(e.teamId), q(e.type), q(e.teamScore !== null ? 'final' : 'scheduled'), j(e.title),
      at(e.dayOffset, e.start), at(e.dayOffset, e.end), e.meet ? at(e.dayOffset, e.meet) : 'null', j(e.meetPoint),
      q(e.locationName), q(e.locationAddress), j(e.kit), q(e.opponent), b(e.isHome), n(e.teamScore), n(e.opponentScore)]));
  add('insert into public.attendance (event_id, player_id, club_id, status, reason, responded_at, checked_in, checked_in_at) values',
    d.attendance.map((a) => [q(a.eventId), q(a.playerId), q(club.id), q(a.status), q(a.reason), 'now()', b(!!a.checkedIn), a.checkedIn ? 'now()' : 'null']));
  add('insert into public.posts (id, club_id, team_id, kind, visibility, title, summary, body, pinned, requires_ack, published_at) values',
    d.posts.map((p) => [q(p.id), q(club.id), q(p.teamId), q(p.kind), q(p.visibility), j(p.title), j(p.summary), j(p.body), b(p.pinned), b(p.requiresAck), `now() - interval '1 hour' + make_interval(days => ${p.dayOffset})`]));
  if (d.judo) {
    add('insert into public.judo_grades (player_id, club_id, grade, awarded_on, examiner, created_by) values',
      d.judo.grades.map((g) => [q(g.playerId), q(club.id), q(g.grade), `${today} - ${g.daysAgo}`, q(g.examiner), 'null']));
    add('insert into public.judo_grade_rules (club_id, grade, min_age, min_sessions) values',
      d.judo.rules.map((r) => [q(club.id), q(r.grade), n(r.minAge), n(r.minSessions)]));
    add('insert into public.judo_profiles (player_id, club_id, weight_category, licence_number, licence_expires_on) values',
      d.judo.profiles.map((p) => [q(p.playerId), q(club.id), q(p.weightCategory), q(p.licenceNumber), p.licenceExpiresInDays === null ? 'null' : `${today} + ${p.licenceExpiresInDays}`]));
  }
  return parts.join('\n');
}

const club = demo.demoClub;
const out = [];
out.push(`-- Generated by scripts/generate-seed.mjs from src/data/demo.ts and src/data/demoJudo.ts. Do not edit by hand.
-- Fictional "Demo Baseball Club" and "Demo Judo Club"; dates are relative to the day the seed runs.
begin;

${seedClub(demo.baseballDemo)}
${seedClub(judoDemo)}
commit;
`);

const judoOnly = `-- Generated by scripts/generate-seed.mjs from src/data/demoJudo.ts. Do not edit by hand.
-- Adds the fictional "Demo Judo Club" to a development project that already has the schema
-- (run the multi-sport migration first). To open it in the app, set EXPO_PUBLIC_CLUB_SLUG=demo-judo.
begin;

${seedClub(judoDemo)}
commit;
`;

// Wipes both demo clubs (everything in them cascades) and loads them again from the current demo data.
const reset = `-- Generated by scripts/generate-seed.mjs. Do not edit by hand.
-- Rebuilds the two demo clubs ("Demo Baseball Club" and "Demo Judo Club") with the current demo data.
-- WARNING: deletes everything in those two clubs, including members, coaches and parents linked to them.
-- Other clubs and the accounts themselves (auth.users) are not touched. Development projects only.
begin;

delete from public.clubs where id in (${q(demo.baseballDemo.club.id)}, ${q(judoDemo.club.id)});

${seedClub(demo.baseballDemo)}
${seedClub(judoDemo)}
commit;
`;

const link = `-- Generated by scripts/generate-seed.mjs. Run in the Supabase SQL editor (or psql) AFTER seed.sql
-- to make an existing account the demo user: a parent of Luca (U12) and Elena Meier (U15) and a coach of U12.
-- Development projects only. Replace the e-mail address below with the account you signed in with.
begin;

create temporary table demo_target on commit drop as
  select id from auth.users where email = 'you@example.com';

insert into public.club_members (club_id, user_id)
  select ${q(club.id)}, id from demo_target on conflict do nothing;
insert into public.guardians (player_id, user_id, club_id)
  select p, id, ${q(club.id)} from demo_target, unnest(array[${demo.demoUser.childPlayerIds.map(q).join(', ')}]::uuid[]) p
  on conflict do nothing;
insert into public.team_staff (team_id, user_id, club_id, role)
  select t, id, ${q(club.id)}, 'coach' from demo_target, unnest(array[${demo.demoUser.staffTeamIds.map(q).join(', ')}]::uuid[]) t
  on conflict do nothing;
insert into public.notifications (club_id, user_id, kind, title, body, link_type, link_id, created_at, read_at)
  select ${q(club.id)}, demo_target.id, x.kind::public.notification_kind, x.title, x.body, x.link_type, x.link_id::uuid,
         now() - make_interval(mins => x.minutes_ago), case when x.read then now() end
  from demo_target, (values
${demo.demoNotifications.map((nf) => `    (${q(nf.kind)}, ${j(nf.title)}, ${j(nf.body)}, ${q(nf.link?.type)}, ${q(nf.link?.id)}, ${nf.minutesAgo}, ${b(nf.read)})`).join(',\n')}
  ) as x(kind, title, body, link_type, link_id, minutes_ago, read);

commit;
`;

writeFileSync(join(root, 'supabase/seed.sql'), out.join(''));
mkdirSync(join(root, 'supabase/dev'), { recursive: true });
writeFileSync(join(root, 'supabase/dev/link-demo-user.sql'), link);
writeFileSync(join(root, 'supabase/dev/demo-judo-club.sql'), judoOnly);
writeFileSync(join(root, 'supabase/dev/reset-demo-clubs.sql'), reset);
// One file to paste into the Supabase SQL editor for a new development project: schema + demo club.
const { readdirSync, readFileSync } = await import('node:fs');
const migrations = readdirSync(join(root, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort();
writeFileSync(
  join(root, 'supabase/dev/setup-all.sql'),
  [
    '-- Generated by scripts/generate-seed.mjs: every migration followed by seed.sql.',
    '-- For a NEW development project only: paste into Supabase → SQL Editor and run once.',
    '',
    ...migrations.map((f) => `-- ===== ${f} =====\n${readFileSync(join(root, 'supabase/migrations', f), 'utf8')}`),
    '-- ===== seed.sql =====',
    '-- New enum values (event type "grading") must be committed before the seed uses them.',
    'commit;',
    out.join(''),
  ].join('\n'),
);
console.log('Wrote supabase/seed.sql, supabase/dev/link-demo-user.sql, supabase/dev/demo-judo-club.sql, supabase/dev/reset-demo-clubs.sql and supabase/dev/setup-all.sql');
