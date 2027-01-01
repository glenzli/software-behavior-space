#!/bin/sh
set -eu
cd "$(dirname "$0")"
node verify-seal.mjs
node qualify-cpp-portable.mjs
node verify-cpp-ledger-portable.mjs
