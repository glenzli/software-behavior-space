#!/bin/sh
set -eu
cd "$(dirname "$0")"
node verify-manifest.mjs
tmp="$(mktemp -d)"
trap 'rm -f "$tmp/structural.json" "$tmp/replay.json"; rmdir "$tmp"' EXIT
node verify-bundle.mjs >"$tmp/structural.json"
cmp structural-result.json "$tmp/structural.json"
node dispatch-study.mjs --verify >"$tmp/replay.json"
cmp result.json "$tmp/replay.json"
printf 'PASS: pinned source replays, exact effect dispatcher bundle, structural controls and mathematical receipt rederivation\n'
