#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
python3 vertical.py >vertical.log
node rank-check.mjs --build >rank.log
node rank-check.mjs >rank-check.log
node envelope.mjs >envelope.log
node envelope.mjs --check >envelope-check.log
