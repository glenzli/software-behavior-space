# Replaceable SBS kernels: matched JS/Rust benchmark preparation (not a measurement)

Round 22. **Status: READY for root-approved exclusive resource window.
Rust has NOT been compiled or executed. Performance fixtures have NOT been
generated. No speedup or RSS conclusion is claimed at this stage.**
Private directory, no source-repo edits, app, Git, network or user data.

## Actual sources and two narrow replacement boundaries

Exact source and region transitive imports are pinned in pins.json, from
the current code-formalization checkout. Original public source power()
in src/behavior/powers.mjs performs exponentiation of the finite Boolean
relation using arbitrary-width BigInt row masks, map from one-hot bits to
index, low-bit iteration, and per-product duplicate-left-row cache.
It computes paths of **exactly** length n, not up to length n.
Power zero returns identity (still builds/validates the original edge
relation). Goals distinguish may (nonempty intersection), must (nonempty
image all in goal), and unreachable (empty image; must not vacuous).
Products equal popcount(n)+bit_length(n)-1 if n>0, otherwise zero.

A candidate Rust std-only packed u64 matrix implements the same LSB
binary exponentiation and same per-product cache policy; borrowed input
row slices are cache keys, output masks are reused for repeated rows.
This is representation replacement, not changing the mathematical
question, replacing it with truncated words, dropping starts, or using
a fundamentally different optimized algorithm and calling it language
speed. Packed masks contain ceil(N/64) little-endian u64 words. High padding
must be zero. Full row images and each start's goal flags retained. We
also preserve source product count. Public API from(i) sorts target IDs
by bit index; compact output represents the same full set, not an
approximation.

Second kernel: normalized rows' incoming pass edges + shortest bad and
unknown terminal distances from src/region/solve.mjs. Source treats absent
terminal as null, terminal cost 1, pass as one extra hop to an attainable
terminal; first witness is **the earliest action in original row order**
satisfying distance, not arbitrary BFS-discovery action. Inputs are the
normalized action-ordered graph, including synthesized unknown edges for
missing actions at the full graph layer. Rust core produces d=0 for
unreachable, first=-1, otherwise distance/action index. No region
projection or certificate semantics rewritten.

## Normalized transport protocol

All integer fields little endian; this is an intentionally finite
benchmark adapter, not full coercion compatibility with JS public API.

Power input:
- 8-byte ASCII SBSPOW01
- u32 state count N (1..2048), u32 exponent limb count E (0..16)
- E u64 exponent limbs little-endian order; zero encoded E=0, otherwise
  top limb nonzero; exact nonnegative up to 1024 bits.
- for each row, u32 degree followed by that many u32 destination indices
  (duplicates and zero degree allowed; every destination<N; total<=4M).
- ceil(N/64) u64 target bits, zero high padding.

Power output:
- ASCII SBSRES01, u32 N, u32 stride, u32 products, u32 reserved=0;
- N*stride u64 row masks in row-major order;
- N bytes of flags (bit0 may, bit1 must, bit2 unreachable, mutually
  constrained). Check uses all rows, flags and product count.

Distance input:
- ASCII SBSDST01, u32 N (1..10000), u32 A (1..128), N*A<=400000;
- for every normalized action in row order, u8 kind (0 pass,1 bad,2 unknown),
  u32 destination index (<N on pass; 0xffffffff on terminal).
Distance output:
- ASCII SBSDRO01, u32 N, then for each state four i32:
  bad distance, bad first-action index, unknown distance, unknown first.
  Distances 0/first -1 represent unreachable.

Inputs have exact size/canonicality checks and a 48 MiB Rust read envelope.
No guarantee for arbitrary JS strings/coercions, unsafe Number exponents,
NaN, malformed objects, unsupported size, overflow or invalid external
formats; a future production JS adapter must keep original validation/error
semantics or explicitly restrict its admitted domain. No live integration
performed.

## Strict independent oracles

oracle.py does not run either implementation's same composition procedure:
it transposes the right relation into column bitsets, computes each output
Boolean entry via row/column intersection, and scans remaining exponent
bits **MSB first**, starting from the leading base rather than the original
LSB square-and-compose loop. Exact associativity of relation product and
the same exponent justify equality. All output masks, padding, products
and goal flags are compared, not just hashes/counts. The output can also
be compared byte-for-byte with public original source output. The oracle
may be slow, deliberately timed separately and run once per fixture;
never compare unchecked performance cases.

For distance the independent checker uses the exact local Bellman
recurrence on supplied labels, and earliest row-order supporting action.
At a finite positive distance d, the support either is terminal at d=1
or a pass to d-1. Strict descent produces a terminal word of length d;
conversely scanning any terminal word backward gives the label no greater
than its length. A zero label cannot have any terminal or pass to finite
label, so the zero set is closed and no finite terminal word exists.
These two implications prove exact unreachable and shortest distances
for the normalized graph; checking all N*A edges is independent of BFS
queue order or implementation. This is an exact distance certificate,
not a whole app/implementation correctness claim.

The full region profile independently checks original region.check on
the constructed certificate and compares it against original solve().
It hashes normalized distance output so a Rust normalized-core run can
be tied to exactly the same raw graph/profile.

## Timing design scrutinized before measurement

JS bench modes:
- original: the exact public power imported from pinned source, materialize
  all from(i) arrays and predecessors, encode normalized result.
- instrumented: same source with only timestamp markers/hidden raw
  return; still materialize via public methods. Isolates source setup
  (bits/index), adjacency↔BigInt build, relation exponent loop.
- compact: same instrumented source, encode raw BigInt rows into packed
  output directly; still uses actual predecessor API. This separates API
  array conversion from actual compute. No altered composition policy.
- distance: the exact private shortest+supportsDistance source slice
  with original incomingEdges; same normalized inputs.
- region-profile: actual graphInput/queryInput, incoming edges, exact
  shortest, describeDistances, projectDistances, regionCertificate,
  serialization, original check and original full solve separately.
  Region's supporting imports pinned; no reimplementation of projection.

Rust runner repeats setup/build/kernel/materialization/serialization
and outputs full result; one parse/stdio transaction. JS can repeat same
within one process. For fair compute compare instrumented/compact kernel
phase to Rust kernel phase, also original public source end-to-end vs
Rust candidate; they answer different design questions. Timing records:
- process startup + pipe/wall, peak RSS from macOS /usr/bin/time -l
  (whole process, includes runtime/build/heap/output, not kernel peak);
- actual input read/parse, JS machine-object construction, JS module
  load, identity-index setup and relation/adjacency build;
- kernel (per product + full exponent), result materialization,
  serialization and pipe write;
- cold repetitions (alternating seeded execution order), and 1st vs
  later in-process warm sample medians; complete output still checked
  against the independently verified golden output each time;
- independent oracle time and full-region verification time separately.
Cold wall minus internal phase times is not asserted pure IPC: it also
contains process/runtime startup/scheduling/overhead. The production
in-process / FFI or persistent worker transport would need its own
measurements. No language speed assertion from timing BigInt alone.

Declared fixture-plan.json contains deterministic sparse ring, sparse
random, blocked duplicate-row-cache, dense-random and band relations;
64/256/1024 states, and 2^40+17 exponents at bounded smaller widths;
normalized distance fixtures up to 4096 states x 8 actions;
full region variants vary 2/6/10 fields at controlled row counts. All
normalized fixture bytes generated once per selected case and SHA bound
to results. Heavy exact oracle sizes capped by plan; no performance
fixture generated yet. Sampling runner --case filter also limits fixture
generation. Future root can select smallest subset under current window.
Do not confuse total safety verification with these kernels.

Static reason to profile whole region instead of guessing:
- shortest/incoming are O(N+A_edges) with a bounded queue,
  then first-witness scan O(actions*N).
- projectDistances enumerates 2^F subsets, partitions all N rows each
  time, with column extraction/code-key work proportional to observed
  columns and condition/witness generation. Upper bound on the principal
  work is O(N F 2^F) absent extra output terms. Current input bounds are
  F<=12, N*2^F<=1,048,576, edges<=400000, conditions<=10000.
  unsafe table alone allocates exactly 4*N*2^F bytes (<=4 MiB);
  containers/certificate and verifier also cost beyond this.
- independent full region checker enumerates the projection/minimality
  obligations as well; data normalization, JSON hashing and output
  can dominate. A faster BFS cannot eliminate exponential projection
  work, and moving everything into another language cannot change that
  combinatorial lower-scale behavior without algorithmic restructuring.
- relation power's work depends on input-row duplicate patterns and
  bit densities. Sparse permutations may keep low-bit iteration cheap;
  dense saturation may give many duplicate masks and cache reuse; the
  different BigInt/hash/native packed representation may favor different
  cases. Packed fixed rows reserve storage for zero bits too. No observed
  crossover/peak-memory advantage yet.

## Already completed lightweight evidence, and next command after approval

small.py ran only actual existing JS originals/instrumented/compact
and tiny independent Python oracle (no Rust). 8 power and 2 normalized
distance fixtures matched exactly, including N=65/70 word boundary,
duplicate/missing edges, zero length/empty edge relation, and exponent
2^130+17 with 133 products. All ten mutated output probes were rejected.
Two tiny full-region profiles (9 and 64 states) produced byte-bound
normalized distance matching the independently checked distance result,
full original solve equality and original check=true. The non-timing
results are byte-identical in two replays; this is **not** Rust evidence
nor a speed benchmark. Nothing has called rustc, cargo or main app.
The std-only Rust source is prepared/reviewed statically; compiler or
runtime adjustment may be necessary after window begins.

Only after explicit root window:
1. python3 runner.py --approved-window --compile --verify-only --max-rss-mib 768
   Compiles just this private candidate with the installed **direct**
   ~/.rustup/toolchains/1.96.0-aarch64-apple-darwin/bin/rustc binary,
   explicit local sysroot, edition 2021, opt-level=3, /usr/bin/clang linker,
   local CommandLineTools/SDKs/MacOSX.sdk. No rustup proxy, Cargo, fetching
   dependencies or SDK acquisition; if missing, abort. Darwin arm64, Node
   v24.13.0, toolchain directory, compiler binary, linker and SDK were
   confirmed by read-only listing, not compiler execution. Rust version
   queried and recorded only after approval. Source/compiled binary hashes
   and command stored, then every small Rust result verified against
   identical JS complete outputs and oracle. Small fixture directory is
   64 KiB on disk.
2. python3 runner.py --approved-window --perf --case perf-ring-64
   --case perf-sparse-256 --case perf-dense-256 --cold 3 --warm 5
   (or root-selected cases; expand to larger only if budget permits).
   Independent Oracle is run before sampling and timed separately;
   every timed output must equal verified golden. Measurements in
   measurements-small.json / measurements-perf.json; completed cases
   checkpointed, never pretend additional cases ran.
3. Include perf-region-256-f2/f6/f10 and selected larger distance
   if appropriate to establish whether moving shortest/BFS is useful
   relative to full solve/check cost. Profile graph normalization,
   distance, projection, serialization and verifier as separate.

Runner requires explicit --approved-window before any Rust execution/large
fixture generation. It kills a dedicated launched process group on a
75ms-sampled process-tree RSS cap breach (default 768 MiB, root-selectable),
with external time -l peak RSS recorded and a 60s compile limit. Sampling
is a conservative stop control, not a hard guarantee against sub-sample
spikes; process-tree RSS sum can double-count shared pages. No claimed timing
precision from that monitor. Prior small JS-only run did not launch Rust. No compiler or heavy benchmark should start merely
because this READY artifact exists. Root determines safe exclusive
resource window and any time/memory stop. Timing output is intrinsically
nondeterministic; exact semantic outputs and hashes, raw samples and
measurement environment receipts should be sealed separately afterward.
