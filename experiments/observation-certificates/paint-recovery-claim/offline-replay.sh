#!/bin/sh
set -eu
cd "$(dirname "$0")"
node verify-seal.mjs
node qualify-portable.mjs
node verify-ledger-portable.mjs
