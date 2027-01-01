#!/bin/sh
set -eu
cd "$(dirname "$0")"
node verify-manifest.mjs
temp=$(mktemp -d)
trap 'rm -f "$temp/catalog.json" "$temp/metrics.json" "$temp/examples.json"; rmdir "$temp"' EXIT
node requirement-cli.mjs catalog >"$temp/catalog.json"
cmp catalog-result.json "$temp/catalog.json"
node exercise-cli.mjs --verify >"$temp/metrics.json"
cmp validation-metrics.json "$temp/metrics.json"
node requirement-cli.mjs check --request example-requests.json >"$temp/examples.json"
cmp example-results.json "$temp/examples.json"
printf 'PASS: pinned catalog replay, 37 query controls, exact practical CLI examples\n'
