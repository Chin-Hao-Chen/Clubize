#!/usr/bin/env bash
# Runs the migrations, the seed and the RLS tests against a throwaway database on a plain
# PostgreSQL 15+ server (no Supabase CLI or Docker needed).
#   PGHOST=localhost PGPORT=5432 PGUSER=postgres supabase/tests/run-local.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="${TEST_DB:-clubize_test}"
PSQL=(psql -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -d postgres -c "drop database if exists $DB" -c "create database $DB"
"${PSQL[@]}" -d "$DB" -f supabase/tests/supabase-shim.sql
for f in supabase/migrations/*.sql; do "${PSQL[@]}" -d "$DB" -f "$f"; done
"${PSQL[@]}" -d "$DB" -f supabase/seed.sql
"${PSQL[@]}" -d "$DB" -f supabase/tests/rls_test.sql
