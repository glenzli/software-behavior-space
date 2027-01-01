# Python owner lifecycle: AST capabilities, alias-sensitive observers, incremental source evidence

Dot-only research 2027-01-01. Real Python tool source paged-context/paged_context/storage.py PageStore and actual model dataclasses. Scope is finite local in-memory source, not the complete engine. No user memory/page contents read or used; all fixture strings, identifiers and timestamps synthetic. No router, external model invocation, network, actual stored context, app import/build, Git, Codex or Lean. Lightweight CPython/AST only, private source overlays.

## Actual source and admitted lifecycle

PageStore.clear rebinds five owner slots to new empty collections. Actual add_index_page iterates input IndexPage.page_ids; for each existing ID obtains local alias p=self.pages_by_id[pid], assigns p.indexed=True and p.parent_index_id=index_page.id, then appends input index object into self.index_pages.

Observers differ:
- get_retrieval_candidates returns a new list of actual Page references with not p.indexed.
- get_search_pool returns the SAME index_pages list as first tuple element, and new list of Page references with p.parent_index_id is None.
- get_pages_by_ids preserves requested order and duplicates of existing map-selected object references.

In particular these are not deep-copied snapshots. An earlier returned list of references can observe later status changes or appends. The actual engine.py holds ips_all from get_search_pool across external router awaits then iterates later. That is a real source call site, but engine execution, external I/O, async/reentrant changes, real persistence and runtime ownership remain UNKNOWN.

Precise domain: actual ordinary pinned Page/IndexPage/PageStore dataclasses/owner, builtin list/dict with string keys, unique Page IDs and pages_by_id mapping to the IDENTICAL objects of pages list, no monkeypatch, subclass/descriptors, interference/reentry or resource failure. IndexPage members are ordinary strings, missing/duplicate members allowed. Status fields independently chosen structurally. Native fixture uses actual PageStore init (clear), actual add_page with empty keywords (direct append and map bind, remaining keyword loop zero-trip), explicit synthetic Page data. Old index list structural fixture, not a proven complete history. Other nonempty-keyword add_page behavior and full engine initial/reachable states unqualified.

## AST and source capability relation

Automatic restricted Python AST frontend derives actual dataclass/clear owner field types, with source-anchor hashes. Recognized typed syntax: local binding, known attribute, string-key dictionary membership/subscript, builtin list iteration, bool not, Optional[str] is None, direct record field assignment, append, fresh empty owner-slot rebind, one-generator list comprehension and tuple/implicit None return. Unknown calls/alias escape and explicit unqualified Raise refused. This is not arbitrary Python lowering or general alias analysis. Runtime type and ordinary capabilities are admission premises, not inferred from annotations alone.

Independent IR heap represents explicit reference identity, not copies. For the actual action source reads input index_page.id and member list, map membership/item and owner index_pages receiver. Actual abstract writes:
- Page.indexed via self.pages_by_id[*] referent.
- Page.parent_index_id via the same selected Page.
- Local referent append via self.index_pages.

No rebind of pages or pages_by_id in the actual index action. Clear instead has five distinct owner_rebind effects. Source-derived journal records old/new values and ordered writes separately; prior values recorded by this diagnostic observer do not imply the actual direct field assignment read those values. Native actual action verifies final poststate, alias conditions (same owned list, input index object, same Page objects/map identity, unchanged other Page fields), and normal None on each finite input. Ordinary final-state observation is not native write-order instrumentation. A separate explicitly out-of-admission diagnostic below corroborates derived journal order.

Query projection is specific: exact projected page IDs and pointwise relative object-reference alias capability, owner index list identity/IDs, not all fields returned to arbitrary consumers. Actual AST iterates self.pages, returns the same p reference and selects on not indexed or parent_none; a separate recognized observer pattern qualifies that projection. Retrieval uses ordered page IDs+indexed bits, pool uses IDs+parent-none bits+index IDs. Private filter mutation changes pool support to indexed bits. The relation is measured over declared structural states, not estimated coverage.

## Two real source edits and finite qualification

Domain: both Page IDs A,B optional (none/A/B/both), each present status indexed Bool and parent None or "old" (25 page shapes); old index list empty or ["old"] (2); new index id "new", member list lengths0..2 over A,B,missing (13). 650 exact action input records. 234 coherent prior records, indexed iff parent non-None. Actual action preserves that coherence from coherent priors by assigning both true/non-null to selected existing objects and leaving unselected status alone. Duplicate members repeat writes, missing members do nothing. This deductive local invariant isn't a guarantee of uniqueness/coherence under arbitrary external additions, aliases or scheduling.

Native source is actual PageStore and actual Page/IndexPage class definitions extracted from pinned Python source, compiled in tiny separate namespace with stdlib only, no application modules imported. Baseline all650 action rows actual CPython vs typed IR. Observer projection gives nine distinct retrieval keys and eighteen pool keys; direct native method replay on representative for every key, and IR checks equality on all concrete poststates. Direct combined source action+two observers across all650 verifies composition.

| Private source edit | Changed normalized/source method | Incremental requalified action rows | Incremental newly qualified retrieval/pool rows | Actual changes |
|---|---|---:|---:|---|
| Drop parent assignment | add_index_page | 650 | 0/0 (reuse9/18) | poststate/journal416; retrieval0; pool224 |
| Pool filter parent-none→not indexed | get_search_pool only | 0 (reuse650) | 0/18 (reuse9/new18) | action unchanged; retrieval0; pool256 |

The method AST and raw source hash re-extracted for each private overlay; exact source dependency and observer semantic keys bound, unchanged normalized+method source evidence reused with revalidated model pins. Same prior accepted source-language-neutral RowCache/query_update code SHA directly imported from C++/Rust incremental-source experiment; source grammar/alias proof stays in this adapter. Changed source action/observer key cannot use stale stage rows. Every finite composed result checked against actual full direct source sequence, full/inc exact query table hash identical. Query dependency updates across650×6 cells: action edit 1,056 affected / 2,844 reused, observer edit650 / 3,250. All values cheaply independently checked, so these are proof dependency counts, not claimed proportional time benefit.

The drop-parent variant on coherent initial A(false,None) makes retrieval hide A while pool still includes it, real source-native minimal diagnostic. Of coherent234 rows, pool changes68, total composed fields/trace128. Across all structural rows action status/journal change416, whereas pool changes224; membership alone misses some writes. The pool-filter mutation changes256 structural observation rows, but **0 of coherent234** (actual preserved flags make predicates equivalent). Actual native counterexample A(true,None) is a wider incoherent structural prior, not assumed engine-reachable. This demonstrates requirement/region-sensitive equivalence rather than generic state coverage.

## Directional native probes

1. Hold actual index_pages alias and existing candidate Page references, then index A. Old index list sees input object append; old fresh candidate list retains Page identity whose fields change; new queries exclude it. Outer list freshness does not mean deep snapshot.
2. Actual clear then rebinds all owner slots; retained old index/page aliases still hold prior objects. IR independently verifies old index referent retains prior item while new list empty and five owner-rebind events.
3. Actual get_pages_by_ids([A,missing,A]) returns identical Page object twice, missing ignored, IR same capability pattern.
4. Out-of-admission duplicate-ID native diagnostic: two distinct actual same-id Page objects added, map references last, actual indexing mutates only that object and earlier remains visible. Unique mapping/alias domain is necessary; no actual UUID collision or app occurrence asserted.
5. Repeated member [A,A] vs [A] yields identical ordinary native endpoint yet source-derived journals five vs three events (repeat writes not erased). Independent out-of-admission instrumentation patches isolated Page setter and substitutes a logging list subclass, confirms actual source repeated write/append order exactly matching IR. It corroborates ordered semantics in that diagnostic, not proof instrumentation semantics are universal or that such custom classes are admitted normally.
6. Unknown alias-escape call external(owner list) and inserted raise are refused during lowerer, not executed or marked as normal behavior.

## Measured actual low-load full vs incremental cost

Both modes validate live source pins, re-lower private edited source, compile isolated source dataclass/owner definitions, compose complete table. Full checks current650 native action rows, 9+18 observer projection rows, and independently executes650 direct source combined rows. Incremental requalifies only changed stage/new observer projections and recomposes; direct full source table separately confirms exact equality. Initial prior certificate creation excluded from both; elapsed measurements include source read/lowering/typed checks. Tiny CPython only, no app.

| Edit | Full native action/observer/direct combined rows | Incremental | Trial1 full / inc | Trial2 full / inc |
|---|---|---|---|---|
| drop parent | 650/27/650 | 650/0/0 | 178.76 / 132.62 ms | 180.30 / 131.45 ms |
| search filter | 650/27/650 | 0/18/0 | 180.73 / 93.43 ms | 180.66 / 143.74 ms |

Two actual trials, system latency variable, no universal speed benchmark or whole-app performance claim. Observer-only change avoids action requalification; second trial also illustrates noise at subsecond scales.

## Replay

    python3 -B run.py --timings /tmp/python-lifecycle-replay-time.json > /tmp/python-lifecycle-replay.json
    cmp results.json /tmp/python-lifecycle-replay.json

Actual source inventory and accepted generic evidence code pinned. Raw stage/effect/alias evidence serialized with source intervals and digests. Independent two runs byte-identical semantic JSON; floating timing outputs separate. No original app code changed, no user data accessed, no source/network/engine build or external operations.
