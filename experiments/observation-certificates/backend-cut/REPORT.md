# SBS optional relation backend: actual cut, distinction of budgets

## Actual callers, not a blanket rewrite

The measured native candidate is an exact Boolean relation power. Current
`src/behavior/powers.mjs` is used directly by the archived behavior
study and the user-facing `npm run sbs -- behavior store` query
(`experiments/behavior/query.mjs`, dispatch `scripts/sbs.mjs` and
`experiments/behavior/show.mjs`). The latter performs:

1. Validate decimal exact length and nonempty declared choice set.
2. `erase(program,schema)`: execute restricted compiler IR over symbolic
   shape state, qualify pure observation/actions, build reachable graph
   and check its quotient. Unknown source/hidden inspection exits here.
3. Filter the same named choices in both graphs; compute exact powers on
   full and quotient graph.
4. Query quotient predecessors for its Boolean observation, lift result
   onto graph states, derive sufficient conjunctions and remove redundant
   terms, independently assert projected full relation == quotient
   relation at every start, then summarize.

The currently archived query actually has **48 shapes and 24 classes**;
not the 505-state prior Rust microbenchmark. The full 240-state store
study and other histories call relation power too, but are not this
request's graph. The existing general `src/region/solve.mjs` path is
different: graph input normalization, reverse terminal-BFS for bad and
unknown, describe distances, partition search over 2^F observation
subsets, and certificate. It does **not** call relation power. Neither
the compiler, state extraction, source qualification, arbitrary
constraints nor the independent certificate checker is made native by
this proposal.

## Mathematical simplification before language migration

For deterministic partial labeled machines M,Q and onto map q,
`checkQuotient` establishes equal observations, equal legal action labels,
equal return values, and for each legal action the target commutes with q.
Restricting to the same label subset A preserves this exact condition.
For every finite word w over A and any concrete start x, prove by
induction on |w|:

- At length zero x and q(x) are the respective destinations.
- If concrete action a is legal from x then the same a is legal from
  q(x), the outputs agree and q(T_a(x))=T'_a(q(x)).
- Conversely any legal quotient action a at q(x) lifts from this *same*
  concrete x, not merely some representative; apply the induction to
  the actual resulting concrete state.

Thus all allowed words of exactly k steps have exactly the projected
quotient endpoint image: q[R_A^k(x)] = S_A^k(q(x)). The equality includes
empty images, k=0, and any integer k≥0. Since the endpoint goal factors
through q, may/must/unreachable predicates lift exactly (must requires a
nonempty image). This is universal under the checked one-step law, not
an extrapolation from finite sample runs. It applies to the *current*
source query's labeled graph and source model assumptions, not to
unqualified runtime behavior.

The full graph power in this query is used solely for an explicit
all-start dual-model cross-check; no output field depends directly on
it. Once the quotient certificate and exact solver are independently
accepted, a private proof-based candidate can replace the full+compact
computation with only compact, still retaining exact source-qualified
map proof and checks. This should not be removed in a backend rollout
while the new solver's correctness is being established. No claim that
deleting a cross-check proves a candidate native engine correct.

The executable candidate in `run.mjs` injects the actual pinned query
function body (unchanged in the primary comparison), a simulated
wire relation engine with independently structured column/MSB algorithm,
and the actual archived source IR. Four exact user-shaped queries
(3/all, 10^12/all, 1/S, 3/BTa) match original full query outputs, including
formulas, counts, product counts, and initial result. The separate
quotient-only source-body transformation is strictly limited to replacing
two pinned exact anchors, rechecking quotient before execution and
omitting the redundant full-power comparison; it too matches all four
outputs and computes one 24-class relation instead of two 48/24.
A private altered quotient observation is rejected before backend is
called. No accepted timing result for this smaller graph exists in this
round; all claims are structural or exact output parity.

## Narrow backend semantics and proof boundary

At a **trusted compiler-generated internal data** cut, use explicit
normalized relation input (dense state indices, finite adjacency,
arbitrary exact exponent within admitted native envelope). Do not send
source code, arbitrary JS callback, state values, action labels, goals
or mutable JS object references to kernel. Retain exact JS original
public `power(machine,length)` as fallback; current prototype uses
plain trusted data only and does not promise arbitrary getters, Proxies,
mutation/coercion behavior equivalence. Unsupported general JS call
must not be coerced into an admitted source-qualified relation.
For the current query, rows are clean objects produced by reachable
and filtered rows; source qualification is upstream.

Use original measured protocol with all-zero goal field; kernel returns
full packed relation and product count, labels for empty target used
only as format sanity check. This avoids accidentally fixing the
goal before arbitrary subsequent `predecessors(goal)` calls. JS facade
retains original rows, invokes the predicate once each in source order,
computes may/must/unreachable on packed rows; `from(i)` returns fresh
ascending array, rejecting invalid i. Exact length, product count,
word padding, target bounds and no-vacuous-must retained. Multiple
goals against one relation require no recomputation of powers.
Initial source edge records/labels retained for proof and fallback.

The prototype checks request/output shape, header/reserved fields,
exact product count, bit bounds, zero-goal labels. Shape validation and
hash binding alone do not prove matrix correctness. In dual-mode
admission, compare candidate **all rows** with JS baseline exact
computation. Original JS full computation is deliberately retained
for that conformance check, so this is not an accelerated execution
mode. A separate verified native semantics proof or efficient
independent relation-product certificate would be needed before
accepting un-crosschecked native results as mathematical assertions.
An artifact/version conformance receipt is not a proof of every future
execution. Independently check each claimed region use of the power
result at its own qualification level. A malicious result including a
structurally legal wrong row is specifically tested and rejected.

No production migration now. Suggested decision categories:
- SOURCE_UNKNOWN: existing `erase` refusal from source semantics; no
  backend invocation, no invented graph or safety result.
- BACKEND_UNADMITTED: native normalized domain/exponent bound or
  unsupported normalized shape; exact JS fallback when allowed. Invalid
  inputs still produce original errors. The 1026-bit example uses
  original JS fallback rather than truncation.
- BACKEND_FAILURE: timeout, unavailable engine, malformed or wrong output,
  version mismatch; retain audit receipt, exact JS fallback if available,
  never convert incorrect matrix to a behavior claim.
- REFERENCE_VERIFICATION_UNAVAILABLE / no fallback: no mathematical
  answer from prototype, distinguish computational budget/unavailable
  from a source proof failure. Caller must return explicit computation
  unavailable/unknown or original error rather than dereference null.
- BACKEND_OUTPUT_EXACTLY_CROSSCHECKED: candidate is exact for this
  request; keep source/graph identity, backend identity, solver version,
  request/output hashes and proof kind in eventual real receipt.

The actual query is synchronous. A per-call subprocess sync bridge
would impose process/serialization cost; persistent asynchronous worker
changes caller shape, and native module requires a separately reviewed
FFI/deployment contract. The current experiment compiles neither.
Choose representation first, admit measured batch throughput/latency
for exact same work, and keep fallback. Prototype `mockWire` is
pure JS independent column oracle, not Rust execution.

Independent exact shortest-path certificate in region solver is a
different promising backend boundary: two complete distance+first-action
arrays, for bad and unknown, with pass edges only for continuation.
Existing independent checker verifies all Bellman recurrence cells,
terminal reachability and witness strict descent; to preserve *byte*
identical output also require the first satisfying action in original
source ordering (checker currently accepts any valid shortest witness).
Missing edges normalize to typed unknown; never discard them as absent
normal transitions. Keep projection/check in JS initially. Region
partition search O(n·2^F) plus per-partition field work and certificate
checking can dominate; changing shortest-path language cannot eliminate
that combinatorial burden. No new distance benchmark in this round.

## Conditional performance budget (not actual CLI timing)

Using accepted historical relation kernel measurements and separate
existing region performance archive, `budget.py` computes arithmetic:

Let T be old total time, K the **actually replaced** inner kernel time,
s its speed ratio (if measured on same workload), H net extra transport/
normalization/proof/dispatch costs. Then
T_new = T - K + K/s + H.
Speedup = 1/[1-f+f/s+h], f=K/T, h=H/T.
Benefit iff H < K(1-1/s). To achieve ≥2× with s≈22.146 and H=0 requires
f≥0.52364, more than half of total runtime. Even infinite kernel
acceleration cannot exceed 1/(1-f) when costs unaffected.

Same already-measured scopes, pure product-loop break-even extra cost:
- sparse n256: 0.923667 ms
- dense repeated n256: 0.562917 ms
- actual source-qualified normal Shadow n505: 14.241082 ms.

Full independent Python column oracle in the existing benchmark was
20.480/80.426/113.747 ms; if added per call where no corresponding
verification cost was present before, it destroys these particular pure
kernel gains. For exact replay this is acceptable; for a truly fast
verified backend, efficient proof/validation economics must be measured.
Same Python oracle may be reused across exact pinned queries from a
trusted prior proof cache, but that can also avoid recomputing power
entirely. Do not treat a successful fixture test as a proof certificate.
All ratios from prior measurements only, not a language-general law.

Actual existing region archive (1275 states, 4 actions, 64 subsets)
first request/build/solve/check = 0.362/129.980/40.508/32.015 ms,
total 202.865 ms. Entire solve represents 19.97% of this pipeline. Even
the deliberately impossible optimistic scenario of 22.146× acceleration
of **all solve** gives only ~1.236× total; if solve vanished entirely,
~1.250× ceiling. Actual relation power backend changes **none** of this
path. Its 5.838ms recorded distance sweep is classification from already
computed distances over 100 horizons, not a BFS kernel measurement.
No Rust rate transferred to region. Actual user CLI current 48/24
query's K/T is unknown, and per-call spawn/validation may exceed useful
work. Need a fresh explicit exclusive timing authorization before
using optional `--profile --approved-timing-window`; no timing evidence
from current round supplied. One short preliminary profile completed
before receipt of parent contention instruction was expressly excluded
and is not part of this seal, as it is not valid uncontended evidence.

Start with structural algorithm changes (qualify and check quotient,
reuse relation across goals), then choose native kernel only when exact
pipeline measurements show sufficient f and acceptable H. Do not
rewrite SBS broadly based on the earlier 22× result.
