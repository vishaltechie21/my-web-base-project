#!/usr/bin/env bash
# Builds two throwaway local databases and checks them:
#   new   every file of supabase/migrations, twice, then the Factory checks
#   old   a database from before, brought up to date with supabase/migrations_old
# It never touches Supabase. Needs the Postgres server programs (15 or newer).
#
#   npm run test:factory-db
#   KEEP=1 PORT=5599 npm run test:factory-db   leaves the database running for a look
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MIGRATIONS="$ROOT/Server/supabase/migrations"
OLD="$ROOT/Server/supabase/migrations_old"
TESTS="$ROOT/Server/supabase/tests"
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$BIN/initdb" ] || { echo "Postgres server programs not found. Set PG_BIN to their folder."; exit 1; }
PORT="${PORT:-5598}"
DIR="$(mktemp -d /tmp/factory-db.XXXXXX)"

# Postgres refuses to run as root.
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$DIR"
cleanup() { [ -n "${KEEP:-}" ] && { echo "Left running: psql -h $DIR -p $PORT -U postgres -d new"; return; }
  run "$BIN/pg_ctl -D $DIR/data stop -m immediate >/dev/null 2>&1" || true; rm -rf "$DIR"; }
trap cleanup EXIT

run "$BIN/initdb -D $DIR/data -A trust -U postgres >/dev/null"
run "$BIN/pg_ctl -D $DIR/data -o '-p $PORT -k $DIR -c listen_addresses=${LISTEN:-}' -l $DIR/log -w start >/dev/null"
CONNECT=(psql -h "$DIR" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q -At)
quiet() { { grep -v NOTICE || true; }; }
results() { sed 's/^psql:.*NOTICE:  //' | grep -E '^(ok|FAIL)|ERROR'; }

# A new database: each file must run on its own, in order, and again without harm.
"${CONNECT[@]}" -c "CREATE DATABASE new" -c "CREATE DATABASE old"
SQL=("${CONNECT[@]}" -d new)
"${SQL[@]}" -f "$TESTS/supabase_base.sql"
for file in "$MIGRATIONS"/*.sql "$MIGRATIONS"/*.sql; do "${SQL[@]}" -f "$file" 2>&1 | quiet; done
echo "ok  all $(ls "$MIGRATIONS"/*.sql | wc -l) migration files build a new database, also when run twice"
MISSING=$("${SQL[@]}" -f "$ROOT/Server/supabase/check_migrations.sql" | grep MISSING || true)
[ -z "$MISSING" ] && echo "ok  check_migrations.sql finds nothing missing" || { echo "FAIL $MISSING"; exit 1; }
"${SQL[@]}" -c "ALTER TABLE users ALTER email DROP NOT NULL" # the checks only give people a name
"${SQL[@]}" -f "$TESTS/factory_scenarios.sql" -f "$TESTS/factory_production.sql" -f "$TESTS/factory_job_work.sql" \
  -f "$TESTS/factory_wages.sql" -f "$TESTS/factory_dispatch.sql" 2>&1 | results
[ "${PIPESTATUS[0]}" = 0 ] || exit 1

# An old database: the pending files say what is missing, and can be run twice.
SQL=("${CONNECT[@]}" -d old)
"${SQL[@]}" -f "$TESTS/supabase_base.sql" -f "$TESTS/old_base.sql"
for file in 090 095 096; do "${SQL[@]}" -f "$OLD"/${file}_*.sql 2>&1 | quiet; done
{ "${SQL[@]}" -f "$OLD"/107_factory_core.sql 2>&1 || true; } | grep 'Run 099_accounts_cross_module_links.sql first' >/dev/null \
  && echo "ok  107 says which file is missing" || { echo "FAIL 107 without 099"; exit 1; }
for file in 099 107 108 109 110 111 112 113 107 108 109 110 111 112 113; do "${SQL[@]}" -f "$OLD"/${file}_*.sql 2>&1 | quiet; done
"${SQL[@]}" -f "$TESTS/hrms_departments_old.sql" -f "$OLD"/114_*.sql -f "$OLD"/114_*.sql -f "$TESTS/hrms_departments.sql" 2>&1 | results
[ "${PIPESTATUS[0]}" = 0 ] || exit 1
SQL=("${CONNECT[@]}" -d new)

# Twenty people take 2 sq ft each from 25 at the same moment: 12 can, 8 cannot.
ORG=$("${SQL[@]}" -c "select id from users where name='F1'")
ITEM=$("${SQL[@]}" -c "select id from fac_masters where code='LEA' and organization_id='$ORG'")
PLACE=$("${SQL[@]}" -c "select id from fac_masters where code='STORE' and organization_id='$ORG'")
for _ in $(seq 20); do
  "${SQL[@]}" -c "SELECT status FROM fn_fac_post_document('$ORG', NULL, jsonb_build_object('kind','material_issue','prefix','MI','request_key',gen_random_uuid()), jsonb_build_array(jsonb_build_object('item_id','$ITEM','place_id','$PLACE','any_lot',true,'qty',-2)))" >/dev/null 2>&1 &
done; wait
LEFT=$("${SQL[@]}" -c "select sum(qty)::float from fac_stock where item_id='$ITEM' and place_id='$PLACE'")
[ "$LEFT" = 1 ] && echo "ok  twenty people at once never oversell" || { echo "FAIL twenty at once left $LEFT, expected 1"; exit 1; }
echo "All Factory database checks passed."
