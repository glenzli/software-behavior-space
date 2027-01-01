#!/bin/sh
set -eu
cd "$(dirname "$0")"
node verify-seal.mjs
node qualify-cas-portable.mjs
node verify-cas-ledger-portable.mjs
