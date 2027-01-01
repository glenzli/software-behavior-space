#!/bin/sh
set -eu
[ "${SBS_EXCLUSIVE_COMPILER_GRANTED:-}" = yes ] || { echo 'No compiler grant; do not rebuild.' >&2; exit 2; }
D="${SBS_SYN_PINNED_DEPS:-$HOME/lab/code-formalization/runs/compile/rust/syntax-6VpxuZ/target/debug/deps}"
R="${SBS_PINNED_RUSTC:-$HOME/.rustup/toolchains/1.96.0-aarch64-apple-darwin/bin/rustc}"
verify_hash(){ [ "$(shasum -a256 "$1"|cut -d' ' -f1)" = "$2" ]; }
verify_hash parser-effect.rs 6a881cddeac2f9aad6b2e951d60d2819a853e62b4c5adfb703df3f7f9bc87424
verify_hash probe.rs 8bf0ebeaa165179c827d15e0ba0121d87273c08326ea6d5bd3632400766bd0fd
verify_hash "$R" c5922366bfe3d6d028a65d626f4e629b3adad066995cf0b60c8a4b617bba5ffe
verify_hash "$D/libsyn-bf9167207a3f3e2a.rlib" 186e0baf9aab325e2f1398920d5b1bb8bba12fabc65f788d44b0b12ac310a9b1
verify_hash "$D/libproc_macro2-af5786532c2b0296.rlib" c4812bb9725f2c98ca2c29f510072ba44a925c0a683c35d2cfda2fc19152796e
verify_hash "$D/libquote-3702957853326538.rlib" b86beee7bd3596d5884b23b6a728438ecc8855f8314b0bc26d08cdfad979ad18
verify_hash "$D/libunicode_ident-99534d6fa76c63e8.rlib" 1f967e278458d6e437ef4413273a244cdd80ae8e1014edba92d1d0be61042344
python3 resource_gate.py rustc-parser nice -n 12 "$R" --edition=2021 --crate-name sbs_effect_parser -C debuginfo=0 -C codegen-units=1 -L "dependency=$D" --extern "syn=$D/libsyn-bf9167207a3f3e2a.rlib" --extern "proc_macro2=$D/libproc_macro2-af5786532c2b0296.rlib" --extern "quote=$D/libquote-3702957853326538.rlib" parser-effect.rs -o effect-parser
python3 resource_gate.py rustc-probe nice -n 12 "$R" --edition=2021 --crate-name sbs_paint_probe -C debuginfo=0 -C codegen-units=1 probe.rs -o probe
# No compiler runs below; exact probe and static proof replay.
./probe > probe-result.json
node qualify.mjs > result.json
node verify-ledger.mjs > ledger-result.json
