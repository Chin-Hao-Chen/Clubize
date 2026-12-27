#!/usr/bin/env bash
# 權限測試：在一個空的本機 Postgres（16 以上）重建資料庫、套用所有遷移，然後以各種角色檢查能做與不能做的事。
# 用法：PGHOST=... PGUSER=postgres bash supabase/tests/permissions/run.sh
set -euo pipefail
cd "$(dirname "$0")"
DB=${TEST_DB:-perm_test}
psql -q -c "drop database if exists $DB" -c "create database $DB"
P="psql -d $DB -q -v ON_ERROR_STOP=1"
$P -f stub.sql
# 跟 Supabase 一樣：新建的資料表預設開放給登入者，遷移裡的 revoke 才有效果
$P -c "alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;"
# 種子資料是舊版身分（球員／家長）：先套用到種子寫成時的遷移，種完再套用之後的遷移，順便測試資料搬遷
SEEDED_AT=20261220000006
apply() { sed 's/^create extension if not exists pg_net.*$//' "$1" | $P; }
for f in ../../migrations/*.sql; do [[ $(basename "$f" | cut -d_ -f1) > $SEEDED_AT ]] || apply "$f"; done
$P -f seed.sql
$P -f seed_shared.sql

$P -f seed_games.sql
for f in ../../migrations/*.sql; do [[ $(basename "$f" | cut -d_ -f1) > $SEEDED_AT ]] && apply "$f"; done
# 種子資料觸發的通知不算在測試裡
$P -c "delete from public.notifications"
TEST_DB=$DB bash checks_people.sh
TEST_DB=$DB bash checks_games.sh
TEST_DB=$DB bash checks.sh
TEST_DB=$DB bash checks_scoring.sh
TEST_DB=$DB bash checks_calendar.sh
TEST_DB=$DB bash checks_notifications.sh
TEST_DB=$DB bash checks_guardians.sh
TEST_DB=$DB bash checks_calendar_games.sh
TEST_DB=$DB bash checks_club_info.sh
TEST_DB=$DB bash checks_team_staff.sh
TEST_DB=$DB bash checks_team_short_name.sh
TEST_DB=$DB bash checks_join_as_member.sh
TEST_DB=$DB bash checks_child_requests.sh
TEST_DB=$DB bash checks_self_link.sh
TEST_DB=$DB bash checks_join_team.sh
TEST_DB=$DB bash checks_positions_description.sh
TEST_DB=$DB bash checks_announcement_reads.sh
TEST_DB=$DB bash checks_names.sh
TEST_DB=$DB bash checks_account.sh
TEST_DB=$DB bash checks_removed_functions.sh
