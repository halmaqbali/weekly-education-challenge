#!/usr/bin/env bash
# Starts a throwaway Postgres, applies the Supabase stub, migrations and seed.
# Prints the connection string. Used by `npm run test:db`.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
PGDATA_DIR="$ROOT/.tmp/pgdata"
PORT="${TEST_PG_PORT:-54329}"
mkdir -p "$ROOT/.tmp"
# Postgres refuses to run as root; use the postgres system account if needed.
AS=()
if [ "$(id -u)" = "0" ]; then AS=(runuser -u postgres --); chown postgres "$ROOT/.tmp"; fi
if [ ! -d "$PGDATA_DIR" ]; then
  "${AS[@]}" "$PGBIN/initdb" -D "$PGDATA_DIR" -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
fi
if ! "${AS[@]}" "$PGBIN/pg_ctl" -D "$PGDATA_DIR" status >/dev/null 2>&1; then
  "${AS[@]}" "$PGBIN/pg_ctl" -D "$PGDATA_DIR" -o "-p $PORT -k $ROOT/.tmp" -l "$ROOT/.tmp/pg.log" -w start >/dev/null
fi
PSQL=(psql -h "$ROOT/.tmp" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -d postgres -c "drop database if exists quiz_test" -c "create database quiz_test encoding 'UTF8' lc_collate 'C.UTF-8' lc_ctype 'C.UTF-8' template template0" >/dev/null
"${PSQL[@]}" -d quiz_test -f "$ROOT/tests/db/supabase-stub.sql" >/dev/null
for f in "$ROOT"/supabase/migrations/*.sql; do "${PSQL[@]}" -d quiz_test -f "$f" >/dev/null; done
"${PSQL[@]}" -d quiz_test -f "$ROOT/supabase/seed.sql" >/dev/null
echo "postgresql://postgres@localhost:$PORT/quiz_test?host=$ROOT/.tmp"
