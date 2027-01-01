# SBS Round18 — unified driver with explicit cold qualification / leased proof session

Single narrow executable demonstrator. Extends existing verified 38-query driver CLI with a separate session-manifest mode, not a detached replacement. Uses archived Round17 checked frame theorem and registered Rust source adapter. All legacy adapters preserved byte-identical; old driver self-test output was independently reproduced byte-identically to Round16 archived results. No app build, runtime executable, Git writes, network, Codex or shared repository changes. Temporary source/compiler artifacts from reused archived frame checker are explicitly relocated into this private directory; all archive access read-only.

## CLI and API

- Existing command: PYTHONHASHSEED=0 python3 driver.py --manifest manifest.json, or --self-test for exact prior legacy regression.
- Session batch: PYTHONHASHSEED=0 python3 driver.py --session-manifest session-manifest.json [--summary].
- Session qualification + controls regression: PYTHONHASHSEED=0 python3 driver.py --session-self-test [--summary]. Produced session-results.json and session-brief.json; deterministic.
- API class in session_api.py exposes qualify(handle,source), query(handle,receipt,requirement,mode,budget,strict,id), retire(handle). CLI manifest operations are qualify/query/retire/legacy. Legacy operations invoke original registry/solver, not a new dispatcher.
- Existing persisted cache option is expressly unavailable in session mode; each process creates its qualification and receipt afresh. CLI internal handle resolves active receipt only in same process; optional supplied receipt token must match. No authority over external clients or cryptographic access-control claim.

Qualification performs actual fresh Rust installed syn storage extraction, exact isolated method compiler runtime MIR, independently verified structural frame certificate and 64 compiler constexpr rows; hashes the trusted tool file set and checks identity. Receipt includes handle, exact source facet, source identity, source certificate digest, qualification, tool seal, frame checker and session adapter digest. The immutable receipt is an in-process equality key, not a bearer token persisted for a future process. On every query the stored descriptor is reconstructed and compared against receipt, source/tool pins verified and source frame independently checked. Exact source identity and typed requirement digest are separate. Invalid receipt or changed source/tool/checker retires the active lease; no stale answer, no hidden requalification or automatic fallback. Wrong token (e.g. from another handle) rejects that request without needlessly retiring the valid handle. Explicit new handle qualification is required after retirement. Default local trusted stat lease and optional full tool cryptographic rehash exactly inherit Round17 threat/scope limits; no adversarial host guarantee.

Frame mode compiles the independent typed contract, produces exact frame-based proof, independently checks 16 representative points and exact multiplicity 256; no full IR enumeration and no compiler invocation per qualified warm query. It can accept finite_points=1 because it never enumerates full state, but representatives must be >=16. Entire returned record equality is proved; non-frame-preserving or unsupported grammar yields UNKNOWN. Strict-full mode is explicit old registered Rust source-to-proof path: fresh actual source MIR extraction and full 4096 comparator plus 64 compiler constexpr validation, independent certificate checking; requires finite_points>=4096 and same source identity. It is a conservative explicitly requested alternative, not silent fallback when receipt fails. Independent legacy query may always request a fresh full proof even without a session; drift still fails source preflight.

## Actual session results

| Distinct typed constraint | frame/full | exact equal / different |
|---|---|---|
| original presence policy | PROVED / PROVED | 4096 / 0 |
| preserve enabled on removal | REFUTED / REFUTED | 3072 / 1024 |
| always clear bypass | REFUTED / REFUTED | 3072 / 1024 |
| always disable | REFUTED / REFUTED | 3072 / 1024 |
| controlled source drop enabled clear | REFUTED / REFUTED | 3072 / 1024 |

Equivalent reordered private source separately qualifies/proves 4096/4096. Explicit strict tool rehash warm original proof also passes. Controlled unsupported amount mutation refuses source qualification; subsequent query cannot obtain active receipt. These are actual scoped compiler/behavior checks, not app runtime or claims of product defects. Four legacy same-entrypoint operations verified Python, Paint, Wave PROVED and Storybook PROVED_CONDITIONAL; no promotion of conditional or fixture results. Legacy 38-entry full self-test replay is byte-identical to prior archive (SHA 2e73d985…). Scope remains projected structural u8+enum+bool domain, not all valid production Recipes or full crate/serde semantics.

Negative controls: wrong token; issued token from different valid handle; insufficient representatives=15; insufficient strict full budget4095; changed contract cannot reuse previous proof; stored receipt descriptor forged while preserving old token causes retirement; restoring descriptor cannot restore retired receipt; simulated tool file fingerprint drift invokes real pin gate, retires lease, denies retry after restoring metadata; explicit new handle cold qualification succeeds; simulated live source bytes drift through private copied file invokes actual live source pin gate, retires live lease and denies stale retry; unsupported source, query after explicit retirement refused. No repo/installed tool bytes mutated for negative controls. Real live source is separately qualified only if exact accepted source still present, otherwise UNKNOWN.

## Narrow actual session timing

Six distinct eligible requirements in same source session, randomized paired order, identical exact agreement counts. Cold qualification 3 samples includes source/AST/MIR, frame proof, 64 compiler assertions and initial tool hashes. Frame mode performs actual warm integrated receipt/pin check and 16-representative producer+checker; strict-full mode deliberately includes fresh MIR plus full independent comparator and compiler validation under same receipt check. Median cold338.172541ms, warm frame28.5744375ms, explicit strict full240.869313ms from timings.json. This is a comparison of actual two integrated policy modes with different setup/validation overhead, not an algorithm-only solver speed ratio. For algorithmic and fair shared-source count timing see Round17. No whole-app speedup or SMT comparison. Timing file is observed original non-deterministic measurement. Run PYTHONHASHSEED=0 python3 bench.py for new sample.

Proof replay exact expected output; timing replay naturally varies. Only listed artifacts needed. Ordinary Python mode (not -O); checker assertion safety remains required.
