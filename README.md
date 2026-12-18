# Clubize

A platform app for baseball clubs: **platform → club → team**. One app in the App Store and Google Play; each club sees only its own brand, teams, news and members.

Phase 1 (this code): project skeleton, four languages, light/dark theme, Supabase schema with row level security, and the Home, News, Teams & players (season and career stats), Schedule & attendance and Notification centre screens. The Shop tab is a placeholder until phase 2 (Stripe with TWINT).

| | |
| --- | --- |
| App | Expo SDK 58 (React Native 0.88), Expo Router, TypeScript |
| Data | Supabase (PostgreSQL + Auth), Zurich region `eu-central-2` |
| Languages | English (default), Français, Deutsch, 日本語 — switched in **Me**; the phone language is used on first launch if it is one of these |
| Theme | Light / Dark / System — switched in **Me** |

## Run it

```bash
npm install
npx expo start          # press i / a, or scan the QR code with Expo Go
```

With no Supabase settings the app runs on **Demo Baseball Club**, a fictional club built into the app (`src/data/demo.ts`). The demo user is the parent of Luca Meier (U12) and an assistant coach of U12, so both the parent and the coach cards show on Home.

`.env` points the app at the club's Supabase project (Zurich). To use the demo club instead, clear the two values in `.env` and restart `npx expo start`. Sign-in is by e-mail + password or an e-mail code; Apple and Google sign-in come with the store builds.

### On a phone with Expo Go, no computer needed

Every push to `main` publishes the app to Expo Update (`.eas/workflows/expo-go-preview.yml`, branch `expo-go`). Expo Go opens it from a QR code, so the latest version can be tried without `npx expo start`.

One-time setup (all on expo.dev, in a browser):

1. Done: the expo.dev project is `clubize-76utsst4z9g6vvhhbssc` (ID `9aa6fe19-a5b3-4f00-b86a-4fe37b20a097`), set in `app.json` (`slug`, `extra.eas.projectId`, `updates.url`). The slug must stay equal to the expo.dev project's slug.
2. Project → **Settings → GitHub** → connect this repository (`chin-hao-chen/clubize`), so pushes to `main` start the workflow.
3. After the first run: project → **Updates** → branch `expo-go` → open the newest update → **Preview** shows a QR code. Scan it with the phone camera (iPhone) or inside Expo Go (Android).

`runtimeVersion` uses the `sdkVersion` policy because Expo Go only loads updates made for its own SDK. Switch it to `fingerprint` before the first TestFlight/store build.

## Database

```
supabase/
  migrations/20261213000000_phase1_schema.sql   tables, RLS policies, RPCs
  migrations/20261213120000_join_requests_and_editing.sql   sign-up by role, club approval, fans, notifications
  migrations/20261213160000_push_notifications.sql          push tokens, sending via Expo Push Service (pg_net)
  migrations/20261213170000_post_images.sql                 photos on posts (private Storage bucket post-images)
  migrations/20261213180000_profile_photos.sql              player and staff photos, parents' consent (bucket avatars)
  migrations/20261214090000_multi_sport.sql                 sports per club and team; judo belts, grading rules, licences
  migrations/20261214120000_team_management.sql             teams managed in the app: levels, seasons, archive, coaches
  migrations/20261214150000_member_roles.sql                several roles per account; club admins manage roles in the app
  migrations/20261214180000_add_children.sql                parents add more children after joining (approved like sign-ups)
  migrations/20261218090000_hardening.sql                   push token release/pruning, fewer guest grants, FK indexes
  seed.sql                                      demo clubs, baseball and judo (generated — npm run db:seed)
  dev/demo-judo-club.sql                        adds only the Demo Judo Club to an existing project (generated)
  dev/reset-demo-clubs.sql                      wipes both demo clubs and loads the current demo data again (generated)
  dev/setup-all.sql                             migrations + seed in one file for the SQL Editor (generated)
  dev/link-demo-user.sql                        makes your account the demo parent/coach (dev only)
  dev/make-club-admin.sql                       makes your account a club admin of the demo club (dev only)
  tests/rls_test.sql                            permission tests
```

Set up a new development project (no database password needed):

1. Supabase → **SQL Editor** → paste `supabase/dev/setup-all.sql` (schema + demo club) → Run.
2. Development only: Supabase → **Authentication → Sign In / Providers → Email** → turn off **Confirm email**, so new accounts can sign in right away. (Turn it back on, with custom SMTP, before launch.)
3. In the app tap **Create account** with your e-mail and a password, then in the SQL Editor run `supabase/dev/link-demo-user.sql` with your address in place of `you@example.com`. You are now the parent of Luca (U12) and Elena Meier (U15) and a U12 coach in the demo club.

Later schema changes are new files in `supabase/migrations/` (`supabase db push`, or paste them into the SQL Editor).
A project set up before the join requests arrived only needs `migrations/20261213120000_join_requests_and_editing.sql` run once in the SQL Editor.

Several sports:

- A club offers one or more sports (`clubs.sports`; the first is the main sport, set when the club is opened). Each team or training group belongs to one sport (`teams.sport`); a new team gets the club's main sport.
- Everything else is shared: members, schedule, attendance, news, approvals, push. What differs lives in `src/sports/` (event types, team record, opponents, jersey numbers, the player page sections) and in the sport's own tables. Wording follows the club's main sport through i18n context keys: in a judo club `tabs.teams` reads `tabs.teams_judo` (Groups); keys without a `_judo` variant fall back to the plain text.
- Baseball: batting and pitching stats (`season_stats`, `game_stats`).
- Judo: belts (`judo_grades`, 6. Kyu white to Dan black), the club's rules per belt (`judo_grade_rules`: minimum age and classes), weight category and Swiss Judo licence (`judo_profiles`, only the judoka, parents and the group's coaches). Classes are counted from coaches' check-ins at trainings since the last grade (`judo_progress`); coaches see who is ready for the grading, parents see how many classes are still missing. Grading exams are an event type.
- Licence reminders 30 and 7 days before expiry: enable **pg_cron** (Database → Extensions) before running the migration, or afterwards run `select cron.schedule('judo-licence-reminders', '0 7 * * *', 'select public.notify_licence_expiry()');` once.
- Demo mode has a Baseball / Judo switch on Home. In a Supabase project, `supabase/dev/demo-judo-club.sql` adds the Demo Judo Club; set `EXPO_PUBLIC_CLUB_SLUG=demo-judo` to open it. After the demo data changes, `supabase/dev/reset-demo-clubs.sql` rebuilds both demo clubs (it deletes everything in them, including linked members, so link your test accounts again afterwards).
- Adding a sport: add it to `SPORTS` in `src/data/types.ts` and `public.sports`, describe it in `src/sports/index.ts`, add its tables and player sections, and `_<sport>` wording where it differs.

Teams and groups (club admins, phone or browser: Teams → Manage):

- Add, rename and archive teams; set sport (when the club has several), level (youth, adults, recreational, competitive) and age group. Archived teams disappear from the app; their games, attendance and stats stay.
- Assign coaches and team managers from everyone in the club with an account (`staff_candidates`); the head coach shown on the team follows the assigned head coach.
- Move players to another team of the same sport (e.g. U12 up to U15).
- New season (`start_new_season`): copies the team with its coaches, optionally takes the players along and archives the old season.
- Choose the club's sports; a sport with teams can't be removed.

Several roles per account (club admins, phone or browser: Me → Members & roles, or Home → admin tools):

- One account can hold any mix of roles in the same club: club admin (`club_members.role`), coach or team manager (`team_staff`, per team), parent (`guardians`, per child) and the player's own account (`players.user_id`). A club admin who is also a parent sees the admin tools and the child's cards together; there is no switching between accounts.
- Signing up is unchanged: a parent who signs up is only a parent. Only a club admin adds another role, on the person's page under Members & roles (`club_people`, `set_club_admin`, `set_guardian`, `set_player_account`; coaches through `team_staff` as before). Removing one role keeps the others.
- Roles are only given to people already in the club. A player's own account still respects the club's minimum age.
- A club always keeps at least one club admin: the last one can't step down or be removed from the app.

Photos on posts:

- Club admins and coaches add a photo in the post editor (phone or browser). The app shrinks it to at most 1600 px as JPEG (which also drops GPS data) and uploads it to the private bucket `post-images` under `<club id>/`.
- Whoever can see a post can see its photo: the Storage read policy asks the `posts` table, so team-only posts keep their photos team-only. The app shows photos through signed URLs.
- Swiss rules: a post can only carry a photo when the author confirms that the people shown agreed (parents for children), stored in `posts.image_consent`.

Profile photos:

- Coaches and club admins add a player's photo on the player page. Photos of players under 18 (or without a known birth date) stay hidden until a parent taps "Show it"; declining deletes the photo. Adult players' photos show right away. Once shown, everyone can see the photo, fans included; parents (or the adult player) can remove it at any time.
- Coaches and staff add their own photo in Me; members of their clubs can see it.
- The photo columns can only change through `set_player_photo`, `decide_player_photo`, `remove_player_photo` and `set_my_avatar`, so the parents' decision can't be skipped.

Push notifications:

- Every row in `notifications` is also sent as a push message (Expo Push Service, via the `pg_net` extension, in batches of 100) to the recipient's phones, in the language of their profile, with the unread count as the app badge. Tapping it opens the event, post or join requests.
- Phones register a token after the user allows notifications; Me has an on/off switch, and signing out removes the phone's token.
- Push needs an installed build (development build, TestFlight or store), not Expo Go or the web. Before the first build run `npx eas-cli init` (adds the EAS project id to app.json); iOS push needs the Apple Developer Program, Android needs FCM credentials in EAS.

Sign-up and approval (all done by the club, never by platform staff):

- First launch asks: club staff, parent, player or fan. Fans can browse public news, teams and the public schedule without an account.
- Staff, parents and players create an account and send a join request (`request_join`). Club admins approve everyone; coaches approve parents and players of their own team (`approve_join` / `reject_join`). Approving a parent links or adds the child; approving staff can make them coach of a team or club admin.
- Club admins add events and posts for the whole club or any team; coaches for their own teams. New events, time/place changes, cancellations and new posts notify the team (database triggers).
- Swiss data protection (nDSG): data in Zurich, each account records which privacy notice version it accepted, players under the club's minimum age (default 14, `clubs.min_own_account_age`) are signed up by a parent, and join requests ask only what the club needs.

How clubs stay apart:

- Every club-owned table has `club_id`, and composite foreign keys `(id, club_id)` stop a row from pointing at another club's team, player or event.
- RLS: players, stats and team-only posts are visible to members of that club only; attendance and private player details (birthday, contacts) only to the player's guardians and team staff; notifications only to their owner, who can change nothing but `read_at`.
- Replies and check-ins go through `set_rsvp` / `set_check_in`, which check the caller's role. Coaches' counts come from `attendance_summary` and `post_read_receipt`.
- Accounts can be deleted from inside the app (`delete_my_account`, App Store rule 5.1.1(v)).

Run the permission tests against any PostgreSQL 15+ server (no Docker needed):

```bash
PGHOST=localhost PGUSER=postgres npm run db:test
```

## Before the first store build

- **Privacy policy URL.** `public/privacy.html` is the public privacy policy (EN, DE, FR, JA) for App Store Connect and Google Play. Fill in the operator's name, address and e-mail (the `[…]` placeholders), then publish the web build: `npx expo export -p web` and `npx eas-cli@latest deploy --prod`. The page is then at `https://<your-site>.expo.app/privacy.html`.
- **runtimeVersion.** Switch `runtimeVersion` in `app.json` from `sdkVersion` to `{ "policy": "fingerprint" }` when you make the first TestFlight/store build. It stays `sdkVersion` until then because Expo Go only loads updates made for its SDK.
- **Supabase Auth.** Turn **Confirm email** back on with custom SMTP, and turn on **Leaked password protection** (Authentication → Policies / Sign In settings; needs the Pro plan).
- **pg_cron** must stay enabled: it sends judo licence reminders and prunes push tokens of phones unused for 180 days.
- **Account deletion** is in Me, on the waiting screen and on the join form (App Store rule 5.1.1(v)).

## Checks

```bash
npm run typecheck
npm run lint
npm test            # stats maths, time zones, translations complete, demo data flow
npm run db:test     # migrations + seed + RLS tests
```

CI runs all of them on every pull request.

## Project layout

```
src/app/            screens (Expo Router): (tabs)/index, teams, schedule, shop, me; news, team, player, event, notifications
src/components/     UI building blocks
src/data/           types, repository interface, demo + Supabase implementations, React Query hooks
src/i18n/           i18next setup and en / fr / de / ja strings
src/lib/            stats (AVG, OBP, ERA…), club-time-zone dates, Supabase client
src/sports/         per-sport settings and screens (baseball stats, judo belts and licences)
src/theme/          colours and the light/dark/system provider
```

Times are always shown in club time (Europe/Zurich) whatever the phone's time zone. News and notices can be stored in several languages; when a translation is missing the English text is shown with an "English only" note.
