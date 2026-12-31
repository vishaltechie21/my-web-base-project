#!/usr/bin/env bash
# Runs the Factory database checks, and the HRMS departments one, on a throwaway local Postgres.
# It never touches Supabase. Needs the Postgres server programs (15 or newer).
#
#   npm run test:factory-db
#   KEEP=1 PORT=5599 npm run test:factory-db   leaves the database running for a look
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MIGRATIONS="$ROOT/Server/supabase/migrations"
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$BIN/initdb" ] || { echo "Postgres server programs not found. Set PG_BIN to their folder."; exit 1; }
PORT="${PORT:-5598}"
DIR="$(mktemp -d /tmp/factory-db.XXXXXX)"

# Postgres refuses to run as root.
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$DIR"
cleanup() { [ -n "${KEEP:-}" ] && { echo "Left running: psql -h $DIR -p $PORT -U postgres"; return; }
  run "$BIN/pg_ctl -D $DIR/data stop -m immediate >/dev/null 2>&1" || true; rm -rf "$DIR"; }
trap cleanup EXIT

run "$BIN/initdb -D $DIR/data -A trust -U postgres >/dev/null"
run "$BIN/pg_ctl -D $DIR/data -o '-p $PORT -k $DIR -c listen_addresses=${LISTEN:-}' -l $DIR/log -w start >/dev/null"
SQL=(psql -h "$DIR" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q -At)

"${SQL[@]}" -f "$ROOT/Server/supabase/tests/factory_base.sql"
for file in 090 095 096; do "${SQL[@]}" -f "$MIGRATIONS"/${file}_*.sql 2>&1 | { grep -v NOTICE || true; }; done
{ "${SQL[@]}" -f "$MIGRATIONS"/107_factory_core.sql 2>&1 || true; } | grep 'Run 099_accounts_cross_module_links.sql first' >/dev/null \
  && echo "ok  107 says which file is missing" || { echo "FAIL 107 without 099"; exit 1; }
for file in 099 107 108 109 110 111 112 113 107 108 109 110 111 112 113; do "${SQL[@]}" -f "$MIGRATIONS"/${file}_*.sql 2>&1 | { grep -v NOTICE || true; }; done
"${SQL[@]}" -f "$ROOT/Server/supabase/tests/factory_scenarios.sql" -f "$ROOT/Server/supabase/tests/factory_production.sql" \
  -f "$ROOT/Server/supabase/tests/factory_job_work.sql" -f "$ROOT/Server/supabase/tests/factory_wages.sql" \
  -f "$ROOT/Server/supabase/tests/factory_dispatch.sql" 2>&1 | sed 's/^psql:.*NOTICE:  //' | grep -E '^(ok|FAIL)|ERROR'
[ "${PIPESTATUS[0]}" = 0 ] || exit 1

# HRMS departments: an old database, the migration twice, then what it must look like.
MIGRATION="$(ls "$MIGRATIONS"/114_*.sql)"
"${SQL[@]}" -f "$ROOT/Server/supabase/tests/hrms_departments_old.sql" -f "$MIGRATION" -f "$MIGRATION" \
  -f "$ROOT/Server/supabase/tests/hrms_departments.sql" 2>&1 | sed 's/^psql:.*NOTICE:  //' | grep -E '^(ok|FAIL)|ERROR'
[ "${PIPESTATUS[0]}" = 0 ] || exit 1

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
