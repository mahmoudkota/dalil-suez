#!/usr/bin/env bash
# Build from the database, refuse to deploy anything else, then publish to Surge.
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$DIR"

out="$(node build.mjs 2>&1)"
echo "$out"

if ! grep -q 'source=supabase' <<<"$out"; then
  echo "REFUSING TO DEPLOY: this build did not come from the database." >&2
  exit 1
fi
if grep -q 'ALLOW_BUNDLED=1' <<<"$out"; then
  echo "REFUSING TO DEPLOY: build used bundled data." >&2
  exit 1
fi

rm -f dist/CNAME
cd /tmp && npx --yes surge "$DIR/dist" dalil-suez.surge.sh
