# SBS relation-kernel comparison: reproducibility archive

The historical measurement is in `perf/PERF-REPORT.md`, with full raw
samples in `perf/perf-attempt.json`. See that report for methodology,
three case scopes, actual observed numbers, and limits. This artifact
is not a change to the SBS runtime or an authorization to migrate the
backend. It consists of exact pinned source, exact fixture/result bytes,
historical receipts, and a portable offline verifier. No native binary,
build cache, Python cache, app data, or user-content file is included.

## Layout and historical evidence

- `static-original/`: original 24-entry static seal, all original tiny
  JS/independent oracle fixtures and initial benchmark preparation.
  Historical `runner.py` is preserved **only for provenance, DO NOT RUN**:
  its attempt failed on a denied system-information query from
  `/usr/bin/time -l`. Do not reproduce the denied query or substitute a
  different method to retrieve that information. No successful Rust
  compilation or Rust parity was inferred from that failed wrapper.
- `portable-one/`: subsequent separately granted direct-process,
  ordinary no-system-introspection runner, static nine-entry seal, exact
  failure record `previous-denial.json`, successful
  `portable-attempt.json`, exact 70-state one-fixture bytes. RSS was
  neither measured nor enforced; it is deliberately unavailable.
- `perf/`: exact separate static nine-entry runner seal, independently
  granted three-case measured run, three normalized inputs + outputs,
  full raw observations, and postrun seal/report. No compilation in that
  measurement. All process outputs compared byte-for-byte; for in-process
  warmth, only the last output was emitted, as described in report.
- `pinned-source/`: exact six repository JS inputs, actual Shadow
  source, and pre-existing accepted limited source relation artifact;
  source code/structural records only. The upstream artifact explicitly
  does **not** claim production behavior. These snapshots make case
  reconstruction possible even after live repository drift.
- `source-snapshots.json`: exact path→SHA256 mapping.
- `ARCHIVE.sha256`: all files except this self-seal, including prior
  manifests. The child seals remain byte-for-byte unchanged.

## Offline replay (portable, no compile, no native execution)

```sh
PYTHONDONTWRITEBYTECODE=1 python3 replay_outputs.py
# Optional: also reject if live sibling repositories no longer match:
PYTHONDONTWRITEBYTECODE=1 python3 replay_outputs.py --repo-root /path/to/lab
```

This checks all archive files and nested seals; rebuilds exactly three
inputs from fixed recipes and pinned prior qualified source relation
without app execution; independently computes exact Boolean relation
power using a different column/MSB algorithm; checks output bytes,
labels, padding and product count; validates historical process-return
receipt and per-process result hashes, and recomputes warm retained
kernel medians from recorded samples. It also rechecks the independently
accepted tiny fixture. It does not rerun JS or Rust or measure new timing.
The binary's original SHA is a historical receipt identity, not proof
that a binary is present or independently rebuilt in this archive.
The record format stores outputs per process, not each intermediate
warm iteration. Hashes are identities, not proof of source semantics;
the prior independently accepted source relation is the qualification
basis for the 505-state normal-only graph, not inferred from the hash.

## Rebuild and extended runtime reproduction (not performed here)

The historical direct build used installed Rust 1.96.0 (ac68faa20
2026-05-25) on arm64 Darwin, system clang with local macOS SDK. Exact
compiler argv and SDK are in `portable-one/portable-attempt.json`.
The source digest is
`22454ef666daab549189d9afb9420c59e8dbd457a1c14c5514c3fbfc5f9b5269`.
The successful binary's historical SHA256 is
`eddb846f28b9c2b74a06285c2ffffb220454ef6af308badff7d01e9ae4639f29`.
A fresh build may differ in absolute source paths, compiler/SDK, signature
or other binary properties. Treat different binary hashes as new
qualification, not silent restoration of historical identity.

In a new explicitly approved resource window with an already-installed
toolchain (do not fetch dependencies) the relevant *build form* is:

```sh
# Set these to a local installed toolchain and SDK; not a network installer.
RUST_TOOLCHAIN=/path/to/installed/rust-toolchain
SDKROOT=/path/to/local/MacOSX.sdk
export SDKROOT
"$RUST_TOOLCHAIN/bin/rustc" --sysroot "$RUST_TOOLCHAIN" --edition=2021 \
  -C opt-level=3 -C debuginfo=0 -C linker=/usr/bin/clang \
  portable-one/kernel.rs -o /path/to/new/private/kernel-bin
```

The original sealed historical native/JS runners intentionally remain
unchanged, including their environment-specific paths and explicit
authorization flags. The original portable micro runner expects the
installed toolkit in `~/.rustup/toolchains/1.96.0-aarch64-apple-darwin`,
local SDK `/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk`, source in
`~/lab/code-formalization` and a clean private working folder with no
prior attempt/binary. The JS adapter hardcodes
`/Users/g4i/lab/code-formalization/`. The measured perf runner expects
its sibling folder named `sbs-astra62-kernel-bench-portable-0101` with
the *historically exact* accepted binary, receipt and source. It checks
the precise historical binary hash and source snapshot; **this archive
intentionally does not contain that binary**. It will correctly refuse
a missing/nonidentical binary, an old attempt, or drifted source.
The captured prior source relation path is in the historical runner and
exact snapshot under pinned-source.

To reproduce execution on another environment: prepare a **new**
private revision with the exact pinned source files, adapt only
environment locators (or use matching original paths), pin the fresh
direct-build identity and exact source/toolchain, requalify the same
tiny fixture, then the three normalized input/output pairs against
the offline oracle before sampling. Preserve the historical receipts;
do not edit their paths or hashes to assert equality with a different
build. Run only with a new explicit gate, ordinary subprocess timeouts
and no unsupported system metrics. Both runtimes must receive identical
normalized data and result requirements. New timings are new observations,
not byte-identical replay assertions; compare product-loop samples rather
than cold boot alone, include output conversion and independent proof
separately, and do not extrapolate to full SBS performance.

This archival replay is deliberately independent of installed Node/Rust,
actual app data, or a running repository. It needs only standard Python.
