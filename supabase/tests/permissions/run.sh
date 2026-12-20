#!/usr/bin/env bash
# 權限測試：在一個空的本機 Postgres（16 以上）重建資料庫、套用所有遷移，然後以各種角色檢查能做與不能做的事。
# 用法：PGHOST=... PGUSER=postgres bash supabase/tests/permissions/run.sh
set -euo pipefail
cd "$(dirname "$0")"
DB=${TEST_DB:-perm_test}
psql -q -c "drop database if exists $DB" -c "create database $DB"
P="psql -d $DB -q -v ON_ERROR_STOP=1"
$P -f stub.sql
for f in ../../migrations/*.sql; do sed 's/^create extension if not exists pg_net.*$//' "$f" | $P; done
$P -c "grant select, insert, update, delete on all tables in schema public to anon, authenticated;"
$P -f seed.sql
$P -f seed_shared.sql

$P -f seed_games.sql
# 種子資料觸發的通知不算在測試裡
$P -c "delete from public.notifications"
TEST_DB=$DB bash checks_people.sh
TEST_DB=$DB bash checks_games.sh
TEST_DB=$DB bash checks.sh
TEST_DB=$DB bash checks_scoring.sh
TEST_DB=$DB bash checks_calendar.sh
TEST_DB=$DB bash checks_notifications.sh
