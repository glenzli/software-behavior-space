# SBS Round16 — real Rust MIR frame solver in unified query driver

Private integration of accepted Round15 source/semantic checker into the Round14 multi-language driver. Prior C++/effect/Wave adapters byte-identical; prior Python/JS/C/Paint/Wave/Storybook/C++ tests all replay in the unified entrypoint. No app build, Cargo build, runtime executable, SMT, Codex, network, Git writes, shared edits or publication. The actual pinned parser/toolchain and read-only fixed Git object retrieval provide strictly scoped source evidence.

## Source and solver policy

Actual Shadow RawFoundationDenoise::with_present in crates/shadow-domain/src/recipe/raw_foundation_denoise.rs, cbc18af56eeef1a584e92fabc4081fe6d8af2423, fixed/live whole-file f151dd4a… and exact declaration e7a100ff…. Current live file matches pinned source. Historical-fixed and live-isolated facets are separately identified; changed live header is refused, fixed remains available. Controlled equivalent reorder, drop-enabled and unsupported amount write act only on privately isolated declaration bytes.

Each query reuses the accepted Round15 implementation to actually parse storage through its pinned local syn parser, derive exact isolated Copy type projection and compile method through pinned stable Rust1.96 to runtime MIR. Typed acyclic MIR CFG is freshly parsed, not inferred from cached IR. Model/amount are exact framed fields. Source identity includes actual method hash, original whole-file + storage evidence, fresh projection/MIR/IR digest, source facet, parser/toolchain and accepted checker/contract/artifact pins. This is actual storage AST and actual compiler runtime MIR, not method AST from the old syn adapter; no full crate, serde, production reachability or application native semantics proof.

A new registered owned-record frame solver policy derives the complete typed IR again from fresh MIR, checks exact frame preservation by independent compiled contract, chooses 16 bool input/action support values with multiplicity 256 for the u8 field. One singleton enum variant; complete projected structural domain of 4096 points. This is exact comparison-truth support, not elimination of authored amount from returned state. The current acceptance profile always runs all 4096 direct neutral-IR comparisons as independent validation of the weighted 16-support count, plus 64 independent Rust compile-time assertions. Query budget distinguishes 16 representatives and 4096 full comparator points; insufficient either returns UNKNOWN rather than silently reduce domain. The latter is intentionally strict for current experiment and is not mathematical necessity for every checked frame proof. Requirement grammar typed exact pre/post record and action, no unrequested effects; unsupported field/type rejects. No forced generic fallback.

## Results

| Rust query | status | exact count (equal / different) |
|---|---|---|
| fixed historical method | PROVED | 4096 / 0 |
| current live pinned method | PROVED | 4096 / 0 |
| private equivalent reorder | PROVED | 4096 / 0 |
| private drop-enabled-clear | REFUTED | 3072 / 1024 |
| private amount write | UNKNOWN | unsupported runtime MIR |
| fixed method, deliberately changed independent contract | REFUTED | 3072 / 1024 |

Both refutations return canonical valid-looking concrete prestate present=true, enabled=true, bypassed=false, amount100, singleton model, action present=false; private drop fails to clear enabled; actual original satisfies real contract but refutes changed criterion. These are negative controls, not product faults. Reordered exact source has different MIR/IR but identical agreement. Each accepted certificate has 16 representative points, each representing 256, 4096 direct IR validation points, 64 compiler constexpr semantic rows. Compiler emits MIR and metadata only, not runtime executable. Broader structural u8 values are not claims of valid Recipe values.

Combined 38-entry manifest: 12 ordinary PROVED, 8 ordinary REFUTED, 15 UNKNOWN, 1 PROVED_CONDITIONAL and 2 REFUTED_FIXTURE, preserving genuinely conditional/fixture result labels. All earlier 32-entry regressions pass. Self-test executes same actual entrypoint. Unknown scope remains unknown.

## Cache and collision tests

Fresh source/MIR extraction always precedes cache decision; accepted cached proof rechecks complete independent compiler/IR relation. Fixed/live same IR on same query ID deliberately produces distinct descriptor/query key, no collision. Equivalent source mutation cannot use old structural IR proof. Same query ID changed source/contract invalidates, returns new refutation. Resealed old proof under current source/contract hash and descriptor is rejected/recomputed. Independent checker also rejects altered frame field list, altered multiplicity, separately changed witness, wrong adapter descriptor under copied key. Duplicate query IDs rejected; wrong source pin, reps15 or full comparator budget4095, wrong frame contract are UNKNOWN. No hash-collision cryptanalytic claim: tests concern ambiguous semantic/cache identity, not SHA attacks.

## Separate timing (actual scoped measurement, not overall system superiority)

bench.py repeats exact original agreement count over the same typed isolated IR and independent contract in one warm Python process. Randomized order within 15 pairs, no precomputed result caching. Full direct IR count 4096 inputs vs frame count 16 representatives×256. Both return 4096 agreements, zero disagreements. Fresh source extraction (5 runs including frozen source binding, syn storage AST and compiler MIR) and mandatory combined proof validation on already extracted source (5 runs, includes both counts + 64 constexpr assertions) separately timed. Actual sample medians from timings.json: source extraction 85.133125 ms; full IR count 14.335084 ms; frame count 0.05875 ms; combined proof validation 56.682666 ms. These are narrow actual IR checker measurements with small process-local samples, not robust cold end-to-end benchmarks, and neither a Rust app runtime nor an SMT competitor. Current driver still requires full count for validation; query-only savings do not mean current driver eliminates full validation. Extraction/validation costs reported separately and can dominate a single question. Timing values naturally vary on repeat; timings.json is the observed original run, not deterministic replay oracle.

Proof output deterministic: PYTHONHASHSEED=0 python3 driver.py --self-test > replay.json; compare results.json. --self-test --summary yields brief.json. Timing experiment separately PYTHONHASHSEED=0 python3 bench.py. Requires pinned historical/current source, installed parser/compiler and previously accepted archives. Python asserts require normal (not optimized) mode. No external tools, full app run or generalized performance claim.
