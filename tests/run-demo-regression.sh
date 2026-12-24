#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"/..
# Local compiler only; no download.
temp="$(mktemp -d)"
trap 'rm -rf -- "$temp"' EXIT
./node_modules/.bin/tsc lib/demo-store.ts lib/metrics.ts lib/seed.ts lib/types.ts --outDir "$temp" --module commonjs --target es2022 --skipLibCheck --strict --esModuleInterop
PANTRY_TEST_BUILD="$temp" node --test tests/demo-regression.cjs
