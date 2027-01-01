# Source-qualified suspension frames: caller-held references, escaped values, and version coverage

Round 16. Private local experiment, no shared changes. Source cut:
`~/lab/paged-context/paged_context/engine.py`, actual
`PagedContextEngine.process_query` first suspension through
`candidate_manifests` (lines 19–39). Exact source pins in `pins.json`.
This is a finite independently declared behavior-space experiment, not a
diagnosis of production concurrency, router policy or application correctness.

## Why this is not merely another state read/write inventory

The synchronous store source already has a qualified AST lowerer (round 15).
Here the observation problem involves time and reference identity:

* `get_search_pool()` returns the **same index_pages list reference** and a
  fresh unindexed-page list containing the same Page references. The query
  builds a new outer manifest list. Both manifest properties produce fresh
  dictionaries; the AST of IndexPage.manifest additionally exposes
  `source_page_ids: self.page_ids`, a **shared mutable list**.
* The actual caller passes that list to the externally implemented
  `await self.router.broad_recall(...)`. After return it normalizes IDs, then
  iterates the original retained references and rebuilds manifests; it does
  not reacquire the owner search pool or guard a version.
* `add_index_page` appends to the live owner index list and changes member
  Page.indexed and Page.parent_index_id; `clear` rebinds owner slots instead
  of clearing old referents. Thus replacing the owner root need not destroy a
  held capability. A shallow list copy does not snapshot nested fields.

The adapter `caller.py` admits explicit AST forms for the pre, suspension and
post phases, captures source anchors and load bindings, rejects any additional
unqualified call/control, and derives per-key manifest reads/escaped aliases
from property AST. It reuses round 15's actual `PageStore` AST/typed heap IR,
including index-add, clear and search-pool; the actual add_page prefix is
qualified only for empty built-in keyword lists. It is a deliberately narrow
front end, not arbitrary Python analysis. The native harness executes an
isolated exact prefix AST, including its original logs, with actual extracted
Page/IndexPage/Store classes and a synthetic awaitable. It stops before the
second router call, runs no app, imports no app, reads no user data, and calls
no router/network/IO. The only extra native return at the cut reports the
observable candidates. All fixture IDs and values are synthetic.

## Independent design and mathematical admission

Let an initial heap be H, suspended source observation M, retained
capabilities K, normalized selected ID set A, and an independently admitted
external event-word e. The continuation returns candidate sequence C or
STALE. The target is a proposed behavior-space requirement, not inferred
from a comment or asserted as the author's intent:

1. On VALUE: the ordered candidate IDs equal the entry-offered list filtered
   by A (**membership**).
2. On VALUE: the returned full projected manifest values equal those entry
   values filtered by A (**entry frame**).
3. On VALUE: the returned full projected manifest values equal the current
   owner search-pool filtered by A (**live frame**).
4. Separately, the already communicated request's nested value remains
   unchanged across suspension (**request immutability**); rejection of a
   later continuation does not satisfy this requirement retroactively.

Entry snapshots in the observer are deep value copies, not changes to the
actual source. The current owner observation is a diagnostic on the same
finite environment, not an additional operation inserted into the original
source. STALE is a typed abstention, not VALUE, and all VALUE obligations are
inapplicable on STALE.

Two source overlays are private and are **experiments rather than proposed
production patches**:

* `freeze`: add `ips_all = list(ips_all)` before building manifests.
* `guard`: capture `self.store.version` before get_search_pool and return
  typed STALE immediately after the first await if the token differs.
  There is no such source version facility in the actual app. Two synthetic
  providers are compared: store-only bumps on owner mutators, and complete-cut
  bumps on every relevant declared event family (even an idempotent touch).
  The provider is unbounded monotone in this experiment, without ABA.

The closed bounded environment uses two concrete synthetic initial states
(two pages, with or without one index), ordinary built-in containers,
distinct stable IDs, synchronous observation inside each phase, one
controlled suspension, and words of at most two of six independently
declared possible events. The events are index addition (including marking an
old free page), page addition via empty-keyword actual method, clear via
actual method, direct Page.summary mutation, edit via escaped
IndexPage.manifest.source_page_ids alias, and irrelevant Page.content write.
Action admissibility prevents duplicate active IDs and requires relevant
record capabilities. All normalized subsets of the five named IDs are tried.
32 subsets suffice for that selection projection; this is not a claim about
arbitrary strings, custom string conversion or nonexistent caller behaviors.
No real concurrency, external capability reachability, other exceptions,
unknown scheduler, later awaits, or arbitrary router output is qualified.

Mathematical frame rule: If every externally admitted transition has
unchanged token only when the **required observation frame, retained
capability interpretation, and owner comparison** are invariant, the token
is monotone with no ABA, and there is no interleaving in the validated
continuation, then an unchanged token yields those frame equalities by
composition. A changed token makes no claim; a typed STALE abstains. This is
a conditional general rule, not an open-world native theorem. The request
may already have been changed by escaped aliases, so the separate
immutability contract requires non-escaping/deep immutable request values or
a separately proven external no-write frame *before* suspension.

For a requirements-directed version provider, each unsafe environment word
must contain at least one bumped event family; enumerate the inclusion-minimal
hitting sets of those words. This is a finite universal calculation over
admitted relation keys, not a coverage ratio or empirical estimate.

## Exact result and source replays

86 attempted state/event-word combinations (2 x (1+6+36)), 68 qualified,
18 explicitly excluded (source adapter and independent native guards agree).
32 raw subsets per qualified word, 2,176 exact request rows per mode. All
8,704 actual caller-prefix native results exactly equal the independent
finite AST/heap relation; all 86 candidate environment-stage oracles also
agree, including exclusions. Counts are scoped table cardinalities, not
production failure frequencies.

| Mode | VALUE | STALE | membership false on VALUE | entry frame false on VALUE | live frame false on VALUE | request mutated (all outcomes) |
|---|---:|---:|---:|---:|---:|---:|
| actual | 2176 | 0 | 288 | 880 | 976 | 384 |
| shallow freeze | 2176 | 0 | 0 | 752 | 1080 | 384 |
| guard with store-only version | 640 | 1536 | 0 | 240 | 0 | 384 |
| guard with complete-cut version | 192 | 1984 | 0 | 0 | 0 | 384 |

This is not simply "snapshot fixes it": shallow freeze prevents candidate
membership drift in the declared stable-ID domain but cannot freeze records
or ensure the recovered list is current. A stricter guard abstains correctly,
does not deliver more valid values, and does not fix the router's already
mutated request. Versioning owner mutators alone misses escaped/direct
record writes.

The exact unsafe-word set has 62 words. The unique inclusion-minimal family
support covering them is {add_page, append_index, clear, direct_summary,
manifest_alias}; irrelevant-content write can be excluded. Each of five has
a one-event necessity witness; the two satisfying family masks are the
minimal support and that support plus irrelevant. This is minimal for the
declared event-family version policy and both frame requirements, **not** a
minimal byte-level application version protocol. It is computable from a
requirement relation, not a manually guessed list of all state fields.
A user-facing/honest-ID assumption also changes the question: among the 272
actual rows selecting only offered IDs, membership false drops to zero but
entry/live frame still fail in 94/92 rows. Thus the structural issue is not
reliant on imagining a router inventing unknown IDs.

Targeted exact probes (full raw manifests in results.json):

* append N during suspension, router names N: actual returns N not offered;
  frozen omits N; guarded abstains.
* append N marking originally free B, router names B: even frozen list retains
  B; its parent field changes and current search pool no longer offers B.
* clear rebinds owner: old I, B remain held. Entry frame may hold while live
  frame fails; this is a genuine difference between independent requirements.
* escaped source_page_ids append changes the original request AND re-read I.
  Store-only guard returns a VALUE violating entry frame; complete guard
  abstains but cannot undo request mutation.
* direct summary edit on old A gives store-only version counterexample without
  mutating the original scalar manifest value.
* irrelevant content write leaves every required projection equal; complete-cut
  version does not bump in this event family.
* append then clear retains *old mutated* references, a mixed temporal state.

An isolated synthetic exception thrown into the first await propagates in the
original source cut; this is just one native probe, not an exception proof.
An additional unsupported callback source overlay is rejected by the front end.

## Incremental source → boundary → query receipts

Use existing generic RowCache/query_update (round 13, exact independent source
pin), without adding a domain-specific cache. Common environment boundary is
bound to actual store/manifest source pins, common caller pre-op source
anchors, declared scope and concrete evaluator. A shared stage oracle produces
both held container interpretations, entry/offered and current owner
observations plus distinct version-provider values; its every admitted row
has independent native verification. Source changes to the chosen caller
continuation do not change those shared environmental rows. Output receipts
include only their own dependency tuples (status, offered, request-after,
live projection, returned, obligation vector); no whole-model hash pretending
to be a localized dependency. Full and incrementally updated query tables are
exactly equal, including per-cell receipts:

| Change | Recomputed | Reused | Total |
|---|---:|---:|---:|
| actual → freeze | 4352 | 8704 | 13056 |
| actual → guard/store-only | 6528 | 6528 | 13056 |
| guard/store-only → same guard/complete-cut provider | 6528 | 6528 | 13056 |

In all three, shared environment observation cells and their independently
registered native stage evidence are reusable. Changed output counts differ
from dependencies needing requalification, e.g. freeze recomputes 2,176
returned cells but only 288 differ. Complete-cut provider changes 448 statuses
relative to partial provider. No claim of runtime workload reduction or broad
incremental compiler performance is based on these small table counts.

## Remaining boundary

The native source establishes retained/escaped reference topology; the
fixture proves only finite source-cut refinement for the explicitly injected
event relation. Actual router interaction, concurrency scheduling,
version/transaction provider correctness, direct alias escape completeness,
identity mutation, callbacks, cancellation, exceptions, memory pressure,
nonordinary descriptors and later archive/worker operations remain UNKNOWN.
Actual implementation may already serialize queries elsewhere; we did not
investigate or assert that a race is reachable. No project edit, app run,
network or Git action was performed.

Replay: from artifact directory,
`PYTHONDONTWRITEBYTECODE=1 python3 run.py > /tmp/replay-async-frame.json`.
Prior archived source adapters (or their original private folders) are
pin-checked. Two independent full semantic replays were byte-identical,
approximately 0.98/0.99 seconds real time on the Mac, not a production
benchmark. `MANIFEST.sha256` seals code, report, source pins and both outputs.
