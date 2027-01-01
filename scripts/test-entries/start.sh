#!/usr/bin/env bash
# Tests the entries of HRMS, Factory, Hospital and CRM against the real server routes,
# on a throwaway local database. It never reads .env values and never touches Supabase.
#
#   npm run test:entries                        runs every case, results in test-results/entries.json
#   npm run test:entries -- hrms                one module
#   KEEP=1 npm run test:entries                 leaves the server running for tests by hand
#   PICTURES=1 npm run test:entries           and a picture of every failed case, in test-results/pictures
#   KEEP=1 UI=1 npm run test:entries            the same, with the web app on UI_PORT
#
# Needs the Postgres server programs (15 or newer). PostgREST is downloaded once.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$BIN/initdb" ] || { echo "Postgres server programs not found. Set PG_BIN to their folder."; exit 1; }
export DB_PORT="${DB_PORT:-5641}" REST_PORT="${REST_PORT:-5642}" DATA_PORT="${DATA_PORT:-5643}" API_PORT="${API_PORT:-5644}" UI_PORT="${UI_PORT:-5645}"
# These sign tokens for this throwaway database only.
export TEST_JWT_SECRET=entries-test-only TEST_DB_SECRET=entries-test-only-entries-test-only
VERSION=v12.2.12
CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/postgrest-$VERSION"
if [ ! -x "$CACHE/postgrest" ]; then
  mkdir -p "$CACHE"
  curl -fsSL --retry 3 "https://github.com/PostgREST/postgrest/releases/download/$VERSION/postgrest-$VERSION-linux-static-x86-64.tar.xz" | tar -xJ -C "$CACHE"
fi

DIR="$(mktemp -d /tmp/entries-db.XXXXXX)"
PIDS=()
# Postgres refuses to run as root.
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$DIR"
stop() {
  if [ -n "${KEEP:-}" ] && [ -n "${READY:-}" ]; then
    echo "Left running. API http://127.0.0.1:$API_PORT ${UI:+, app http://127.0.0.1:$UI_PORT}, database: psql -h $DIR -p $DB_PORT -U postgres"
    echo "Stop it with: kill ${PIDS[*]} \$(head -1 $DIR/data/postmaster.pid)"
    return
  fi
  [ ${#PIDS[@]} -gt 0 ] && kill "${PIDS[@]}" 2>/dev/null || true
  run "$BIN/pg_ctl -D $DIR/data stop -m immediate >/dev/null 2>&1" || true
  rm -rf "$DIR"
}
trap stop EXIT
wait_for() { for _ in $(seq 150); do curl -s -o /dev/null "$1" && return; sleep .2; done; echo "$2 did not start"; tail -20 "$DIR/$2.log"; exit 1; }

run "$BIN/initdb -D $DIR/data -A trust -U postgres -E UTF8 >/dev/null"
run "$BIN/pg_ctl -D $DIR/data -o '-p $DB_PORT -k $DIR -c listen_addresses= -c fsync=off' -l $DIR/db.log -w start >/dev/null"
SQL=(psql -h "$DIR" -p "$DB_PORT" -U postgres -v ON_ERROR_STOP=1 -q)
export PGOPTIONS="-c client_min_messages=error"
"${SQL[@]}" -f "$ROOT/Server/supabase/tests/supabase_base.sql"
for file in "$ROOT"/Server/supabase/migrations/*.sql; do "${SQL[@]}" -f "$file" >/dev/null; done
"${SQL[@]}" -f "$HERE/seed.sql"

cat > "$DIR/rest.conf" <<CONF
db-uri = "postgres://postgres@/postgres?host=$DIR&port=$DB_PORT"
db-schemas = "public"
db-anon-role = "anon"
db-max-rows = 1000
server-host = "127.0.0.1"
server-port = $REST_PORT
jwt-secret = "$TEST_DB_SECRET"
CONF
"$CACHE/postgrest" "$DIR/rest.conf" > "$DIR/rest.log" 2>&1 & PIDS+=($!)
cd "$ROOT/Server"
node --import tsx "$HERE/server.mts" > "$DIR/server.log" 2>&1 & PIDS+=($!)
wait_for "http://127.0.0.1:$REST_PORT/" rest
wait_for "http://127.0.0.1:$API_PORT/" server
if [ -n "${UI:-}${PICTURES:-}" ]; then
  cd "$ROOT/Client"
  VITE_SUPABASE_URL="http://127.0.0.1:$DATA_PORT" VITE_SUPABASE_ANON_KEY=entries-test VITE_API_URL="http://127.0.0.1:$API_PORT" \
    node ../node_modules/vite/bin/vite.js --port "$UI_PORT" --host 127.0.0.1 --strictPort > "$DIR/ui.log" 2>&1 & PIDS+=($!)
  wait_for "http://127.0.0.1:$UI_PORT/" ui
  cd "$ROOT/Server"
fi
READY=1
FOUND=0
node --import tsx "$HERE/run.mts" "$@" || FOUND=$?
[ -z "${PICTURES:-}" ] || node --import tsx "$HERE/pictures.mts"
exit $FOUND
