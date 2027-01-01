# Portable relation-power benchmark — bounded measured result

All three cases accepted under the separately authorized exclusive micro
window. No compile was performed; the binary is the previously accepted
one-fixture direct build. No denied time -l/kernel clock/RSS information
was queried. RSS unavailable. These are observed timing samples on one
host during one run, not deterministic timing hashes or a global estimate
for SBS. The original input and exact normalized outputs are preserved.
No app runtime, Git, or network was used.

All four modes (original JS, exactly instrumented JS, compact JS, Rust)
match an independent MSB/column Boolean-product oracle byte-for-byte for
each case and each observed process output. Both algorithms use LSB
binary powering and duplicate-left-row caching; representation and
implementation differ. The original JS's `power_ms` includes broader
work than the isolated product loop and is not used as the kernel
numerator. Each cold process includes setup, process scheduling, module/
launcher/stdio and a single computation; the binary's very first
launch after compilation earlier took 2187.82ms and is separately
disclosed, not a sample in this already-admitted-binary comparison.
Each warm process retains five in-process iterations after discarding
its first; only final warm output is emitted/verified (all intermediate
iterations compute/encode the same assigned workload). A separate
admission pass was excluded from the timing samples.

## Exact relation product phase: retained warm medians (ms)

| Case | States | Listed edges | Compact JS | Rust | Ratio JS/Rust |
|---|---:|---:|---:|---:|---:|
| Synthetic sparse ring | 256 | 256 | 1.149667 | 0.226000 | 5.09× |
| Synthetic dense repeated blocks | 256 | 32768 | 0.645500 | 0.082583 | 7.82× |
| Previously qualified Shadow normal subrelation | 505 | 3530 | 14.914541 | 0.673459 | 22.15× |

All length17, six products. On the actual scoped case, min–max:
compact JS 14.708209–15.966917 ms, Rust 0.637917–0.699625 ms.
Dense repeated input is faster than the sparse ring because there are
only two unique row images and both kernels reuse duplicate rows. This
is direct evidence that graph shape and quotient/cache opportunities,
not edge count alone, affect performance.

## Matching normalized output and adapter boundary

Retained warm median of within-iteration phases (relation setup/build,
machine-wrapper construction where applicable, product loop, output
materialization + serialization; excludes input parse and process/IPC):

| Case | Compact JS (ms) | Rust (ms) | Ratio |
|---|---:|---:|---:|
| Sparse | 1.784250 | 0.229250 | 7.78× |
| Dense repeated | 7.744959 | 0.165917 | 46.68× |
| Scoped Shadow | 16.799459 | 0.692292 | 24.27× |

On scoped Shadow the noncompact instrumented JS phase sum 30.785832ms,
vs 16.799459ms compact JS, demonstrates substantial unnecessary public
list→packed output materialization overhead; optimization is possible
in JS as well. Rust's packed rows are already directly encodable; do not
attribute the entire normalized-output ratio to language alone.

Median cold direct process wall (compact JS→Rust) 46.354→5.483ms
(sparse), 59.652→5.944ms (dense), 64.793→5.552ms (actual scoped).
These walls are a whole benchmark adapter measurement, not full SBS
verification or isolated IPC. Separate independent oracle verification
20.480/80.426/113.747ms; not included in these candidate ratios.
The full source extraction, model construction, requirements refinement,
region projection, evidence checking, and application behavior are
not timed by this benchmark. No inference about overall production
performance or memory.

## Authority and recommendation

The qualified Shadow graph is the exact normal-return relation restricted
to 505 canonical structurally admissible records, not observed product
states. It forgets action names and excludes five typed terminal edges.
All normal successors remain in the chosen scope, checked mechanically;
no safety/liveness or actual UI assurance follows from this projection.
Its source file and archived 808-state/5656-edge source receipt were
exactly pinned before this generation.

The proof justifies a candidate optional Rust relation-product backend
behind a small typed normalized boundary, retaining JS orchestration,
source qualification, source-side evidence checks and independent
result validation. It does not justify rewriting SBS in Rust. First
profile whole qualified query pipelines under equal obligations; consider
direct packed representation in JS too, and compare batched calls to
persistent-process/FFI overhead rather than extrapolating per-call
microbenchmarks. A distance/region solver benchmark remains separate
and has not been performed in this round.
