#!/usr/bin/env bash
# Runs the database integration tests against a throwaway local Postgres.
set -euo pipefail
cd "$(dirname "$0")/.."
TEST_DATABASE_URL="$(bash scripts/test-db.sh | tail -1)"
export TEST_DATABASE_URL
npx vitest run -c vitest.db.config.ts "$@"
