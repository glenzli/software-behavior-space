#!/bin/sh
set -eu
[ "${SBS_EXCLUSIVE_COMPILER_GRANTED:-}" = yes ] || { echo 'No compiler grant' >&2; exit 2; }
case "${1:-}" in
  ast) python3 resource_gate.py clang-ast /usr/bin/clang++ -std=c++20 -fsyntax-only -Xclang -ast-dump=json -Xclang -ast-dump-filter=desktop ast-wrapper.cpp;;
  probe) python3 resource_gate.py clang-probe /usr/bin/clang++ -std=c++20 -O0 probe.cpp -o probe; ./probe > probe-result.json;;
  *) echo 'Specify separately granted ast OR probe; do not run both by default.' >&2; exit 2;;
esac
