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

## Database

```
supabase/
  migrations/20261213000000_phase1_schema.sql   tables, RLS policies, RPCs
  seed.sql                                      demo club (generated — npm run db:seed)
  dev/setup-all.sql                             migrations + seed in one file for the SQL Editor (generated)
  dev/link-demo-user.sql                        makes your account the demo parent/coach (dev only)
  tests/rls_test.sql                            permission tests
```

Set up a new development project (no database password needed):

1. Supabase → **SQL Editor** → paste `supabase/dev/setup-all.sql` (schema + demo club) → Run.
2. Development only: Supabase → **Authentication → Sign In / Providers → Email** → turn off **Confirm email**, so new accounts can sign in right away. (Turn it back on, with custom SMTP, before launch.)
3. In the app tap **Create account** with your e-mail and a password, then in the SQL Editor run `supabase/dev/link-demo-user.sql` with your address in place of `you@example.com`. You are now Luca Meier's parent and a U12 coach in the demo club.

Later schema changes are new files in `supabase/migrations/` (`supabase db push`, or paste them into the SQL Editor).

How clubs stay apart:

- Every club-owned table has `club_id`, and composite foreign keys `(id, club_id)` stop a row from pointing at another club's team, player or event.
- RLS: players, stats and team-only posts are visible to members of that club only; attendance and private player details (birthday, contacts) only to the player's guardians and team staff; notifications only to their owner, who can change nothing but `read_at`.
- Replies and check-ins go through `set_rsvp` / `set_check_in`, which check the caller's role. Coaches' counts come from `attendance_summary` and `post_read_receipt`.
- Accounts can be deleted from inside the app (`delete_my_account`, App Store rule 5.1.1(v)).

Run the permission tests against any PostgreSQL 15+ server (no Docker needed):

```bash
PGHOST=localhost PGUSER=postgres npm run db:test
```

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
src/theme/          colours and the light/dark/system provider
```

Times are always shown in club time (Europe/Zurich) whatever the phone's time zone. News and notices can be stored in several languages; when a translation is missing the English text is shown with an "English only" note.
