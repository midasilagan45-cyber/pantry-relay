#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
# Compile locally; a mocked client seam tests application request/identity
# handling, not the actual managed HTTP gateway.
temp="$(mktemp -d "$PWD/.cloud-contract.XXXXXX")"
trap 'rm -rf -- "$temp"' EXIT
./node_modules/.bin/tsc lib/cloud-store.ts lib/backend.ts lib/types.ts --outDir "$temp" --module commonjs --target es2022 --skipLibCheck --strict --esModuleInterop
PANTRY_TEST_BUILD="$temp" node --test tests/cloud-contract.cjs
