# Minimal source-qualified effect-requirement CLI

This stage is an integration-facing, read-only local command around the sealed
Rust/C++ effect-role dispatcher. It provides a concrete typed requirement
request, exact source/scope/effect/obligation/proof references, a conditional
answer or explicit UNKNOWN, and a narrowly admitted local-probe plan. It
complements the generic SBS Driver29 receipt gateway and Theory27 obligations;
it does not implement a new universal solver, Python frontend or production
application feature.

## Run

    node requirement-cli.mjs catalog
    node requirement-cli.mjs check --request example-requests.json

The command checks the fixed dispatcher archive manifest and every file, then
runs its independent offline replay (which in turn pins and replays the three
actual language-source archives). It does not trust self-asserted checker names,
arbitrary source receipts, caller-provided proof JSON, or previously cached
judgments. One process can resolve a batch of up to 128 requests without replay
for each individual row. There is no compiler, native binary, network, package
install or Git operation. The only executed scripts are from known exact
sealed archives. On admission/replay error the CLI reports UNKNOWN and releases
no proof; malformed requests are UNKNOWN. Successful qualified result remains
conditional rather than whole-product acceptance.

Default fixed source archive locations are in catalog.json, source-archives.json
and the earlier exact dispatcher seal. To move them, set
`SBS_EFFECT_DISPATCH_ROOT` to the parent of the dispatcher archive and
`SBS_EFFECT_ARCHIVES_ROOT` to the parent of the three source archives; preserve
their exact directory basenames. Pins remain immutable. No arbitrary source
archive admission is implemented.

## Typed request

Catalog lists the nine exact source receipts (real original, actual deliberate
source mutant, and real unsupported source slice for each of the three
patterns), full distinct source pins and independently authored exact scopes.
The local property IDs, obligation refs and statements are exposed separately.
A user/tool can select a practical requirement, e.g. "within a fixed resource
epoch the terminal take happens at most once", with these exact fields:

    {
      "format": "sbs.effect-requirement/1",
      "sourceReceipt": "<catalog source node ID>",
      "sourcePin": { "<full exact source pin tuple from catalog>": "..." },
      "scopeRef": "<catalog semantic scope digest>",
      "scope": { "<explicit independently declared scope from catalog>": "..." },
      "property": "COUNT_UPPER",
      "role": "success_take",
      "unit": "call",
      "H": "ALL_FINITE",
      "upper": 1,
      "validityMode": "SNAPSHOT"
    }

Source pin includes revision label, logical source path, full exact source
bytes hash, any companion header hash, slice hash, AST hash, sealed source
archive manifest hash and exact source receipt ID. This does not imply current
checkout provenance of a mutable repository. Optional independent
`obligationRef` and exact `statement` are matched against the resolved
registered obligation; disagreement produces UNKNOWN. Caller property/role
and exact scope select the registered independent obligation, not a checker.
The output includes independent source, effect, obligation and proof IDs plus
catalog manifest/bundle/replay pins and canonical request digest; a local
PROVED_CONDITIONAL means only the exact admitted scope.

COUNT_UPPER supports these Theory27 role/unit pairs with the exact registered
upper=1 and H=ALL_FINITE or nonnegative finite integer:
- fixed Rust Mutex/Option Paint: success_take / call;
- fixed Shadow Arc<AtomicU8>: successful terminal CAS / microstep;
- serialized C++ job: terminal-or-fail consumption / call.

Original local count proof applies all finite H. The CAS A→A mutant yields
two admissible Completed microsteps on one unchanged fixed allocation; it
refutes the at-most-one count for H>=2 or ALL_FINITE, not shorter horizons.
The current CLI deliberately returns UNKNOWN for an unregistered bound or
shorter counterexample horizon, rather than impersonate general Theory27
threshold solving. Non-count local obligations require ALL_FINITE and exact
local unit. KEY_MATCH, STALE_FRAME, ACTUAL_REJECT_FRAME,
PRIOR_CANCEL_ORDER, NUMERIC_MONOTONE, and their exact supported roles are
separate independently selected properties. Numeric cap 10000, cross-epoch
hidden freshness, downstream publication, scheduler progress are not inferred
from these local results. Missing obligations yield explicit typed gaps.

See example-requests.json for fully materialized requests, and
example-results.json for concrete results and evidence references.

## Exact invalidation and live bytes

By default, SNAPSHOT means only the exact prior archived source, and the
result says liveBytes NOT_CHECKED. To ask whether the explicitly supplied
current file still has the same bytes, set validityMode LIVE_BYTES and call:

    node requirement-cli.mjs check --request one-request.json \
      --source-file /absolute/path/to/source.rs

For the C++ case an explicitly supplied companion header is mandatory as
`--header-file`. Flags name files to read; request JSON cannot specify a
path for the tool to read or execute. The result exposes the checked digests
but not source contents. Changed or missing bytes, any altered source/AST/
manifest/slice pin, or changed scope invalidates the attempt. A changed file
is not requalified by this CLI; it requires frontend extraction, independently
checked semantics/proof, and a newly registered/pinned receipt. Even matching
bytes do not verify checkout revision, actual runtime reachability, all other
dependencies of an evolving product or execution context. Accordingly,
LIVE_BYTES is narrower than Driver29 CURRENT_SOURCE requalification and is
not a claim of whole-current-app verification. A live check here attaches a
byte-equality receipt to the existing pinned-scope judgment only.

## Targeted observations

One optional `probe` object may request
REPRODUCE_COUNTEREXAMPLE (the independently refuted local witness), or
BOUNDED_LOCAL_OBSERVATION with an exact admitted local pre-cell. The command
may output ADMITTED_PLAN_ONLY with source+effect+scope refs, exact precondition,
expected local row, possible archived isolated-observation reference, and
execution NOT_RUN. The CAS counterexample is a two-step action plan, not the
invalid assertion that every violated one-step potential implies a complete
counterexample history. Other source variants preserve the exact witness
class. No command runs native probes, opens a target app, modifies source,
invokes an external service, or upgrades sampled observations to a proof.
A plan is conditional on constructing its pre-state under the admitted
isolated scope; real production reachability and fixture construction are
not asserted. Impossible/unsupported pre-cells, source/scope mismatch,
missing identity/causal publication contract and unqualified probes are
not admitted. For those gaps the requirement names the needed next evidence,
rather than proposing random native tests.

## Reproducible acceptance

`./offline-replay.sh` verifies all sealed local files, exact catalog replay,
all 37 recorded typed-query controls and actual source byte comparisons
(14 PROVED_CONDITIONAL, 4 REFUTED, 19 UNKNOWN; 4 concrete probe plans, 0 native
runs), and exact CLI example outputs. Real old/new Paint source and real
C++ companion-header bytes are read directly from the exact source archives.
It also preserves original vs mutant independence, rejects wrong unit,
wrong finite horizon, source and scope substitutions, wrong statement,
unregistered source/threshold, missing companion and malformed checker field;
cross-epoch identity and publication are unknown rather than false.
There is no fresh source qualification for variants outside these sealed
archives. The practical advancement is a stable adapter plus exact
invalidation, not new universal coverage.
