# SBS generic finite-relation query entry point

Frozen private checkpoint, 2027-01-01. No Git, shared repository writes, native/full app/compiler builds or Codex. Reuse accepted source-bound archive summaries only. This is an executable finite query kernel, not a new full-language front end, production coverage proof or benchmark.

## Reproduce

    python3 -B query_entry.py --manifest manifest.json --regression-tests --verify results.json

Two runs yielded byte-identical output. Five implementation/data files plus this note suffice, assuming prior accepted archives remain available at their known SBS paths. Generic supplied finite JSON use:

    python3 -B query_entry.py --relation your_relation.json --query your_query.json

The generic relation schema is demonstrated inline by supplied-pairs in manifest.json: meta, typed input and outcome records, named actions, distinct row IDs, action→list of suffixes, optional registered-source evidence. Supplied models explicitly state origin=supplied-finite-model and scope=supplied finite model only. Exact coverage on the declared domain is required. Partial coverage or an unavailable/wrong-cut registered source adapter returns UNKNOWN; malformed schema/unsupported operators return INVALID_INPUT. Missing action is not an empty suffix; an empty suffix is unavailable under an explicit require_nonempty query. Typed requirements are independent of the adapter. Inputs validate proper booleans (integer 1 is not true), bounded integers/u8, enums, words and event sets. All action outcomes must satisfy the requirement, not just one. Query/result relation and requirement digests are revalidated.

core.py has no application names. adapters.py imports the accepted Paint/Storybook relation constructor without executing its main or writing .pyc; directly interprets the accepted finite acyclic owned-record Rust MIR summary, validates its admitted instructions and source facet, and cross-checks reference record semantics. No claim of source extraction for arbitrary new code. query_entry.py handles typed supplied relations, registered adapter selection, certificate replay and adversarial tests.

## Minimum certificate

From the relation and requirement compute safe action sets, retaining a rejected suffix witness for each excluded action. A concrete empty action set gives NO_ACTION_IN_DECLARED_ROW. Otherwise extract incompatible cores from failed observation fibers. Every sufficient observation must hit D(K), the fields nonconstant on core K; if D(K) is empty, admitted observations insufficient. Learn constraints and optimize over positive declared weights, then verify the new policy. This is the same exact hitting characterization as the accepted refinement theorem.

Unlike the previous enumerative minimum solver, the new solver branches on an unmet hitting constraint and prunes with a lower bound formed by a pairwise-disjoint packing of unmet constraints, summing each minimum remaining field weight. A separate proof tree certifies that no set costs less than the selected feasible witness: a branch covers every field in an unmet constraint, and every pruned leaf proves cost(chosen)+packing lower bound≥incumbent optimum. Both disjointness/unmet status and all exhaustive children are mechanically checked. Recursion terminates because every branch adds a new field. This is exact, not guaranteed polynomial. Small-field regressions independently enumerate possible subsets for cross-check; the large synthetic example does not.

## Regression and third source

- Seven prior Paint/Storybook independent queries exactly replay their accepted minima/no-action results. Paint rich tie now selects hasA/hasB/layerCount (cost4,11 fibers); the equally costly memberMask alternative remains present in independent small oracle. Paint atomic error 156 empty declared rows, actual controlled old-apply reentry witness prioritized. Storybook separate return and return+clear: raw costs2/3, derived costs1/2.
- Third actual source adapter: archived fixed Rust RawFoundationDenoise.with_present owned-record structural domain, 4,096 rows. Independently queried true record policy has a single universally safe validate action and minimum policy-observation cost0 (not zero proof/support cost); output classifier selects bypassed/enabled/requestedPresent, cost3 with8 cells over full4,096 rows. Deliberately changed independent preserve-enabled-on-removal requirement yields1,024 no-action rows, aligned to accepted amount100 changed-contract witness. No native runtime, full crate or serde/product-regulatory validity asserted.
- Supplied 24 candidate fields,13 rows,12 independent pair cores: optimal cost12 by selecting the 12 weight1 members; solver total13 search nodes, final lower-bound proof 1 node using all12 disjoint constraints. 2^24=16,777,216 feature subsets *not enumerated*. This is operation-count evidence, not wall-clock or universal efficiency. Construction of explicit finite relation still enumerates its modeled rows and outcomes.
- Partial relation and missing registered adapter: UNKNOWN.
- 18 adversarial checks: source/cut promotion, runtime domain and schema, stale requirement, incomplete/forged lower tree, wrong cost/projection, nonpair three-way core, one-good-one-bad nondeterministic suffix, unavailable vs explicit safety-only vacuity, unsupported expression, etc. Triangle hitting example exercises real proof branch (minimum2,3 proof nodes) and rejects a missing child.

All minima and no-action results concern stated finite domains and scopes. Controlled fixture prefix witnesses and Rust compiler MIR/const-source evidence do not establish production replay. No callback/owner closure or native durability claim. Source-adapter registration is frozen and intentionally narrow; extending the kernel to a new real language/effect domain requires an independently valid adapter, not reinterpretation of unavailable semantics. Supplied relation origin is explicitly unverified finite model, never a production proof.
