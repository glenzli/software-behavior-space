# Replay and integration handoff

This artifact lives in a private staging directory. It does not change Paint or SBS. Source slices are from exact Git blobs, not the mutable working tree.

## Accepted evidence (actual)
- Both isolated `rustc` builds returned 0, no Cargo build or external network. The managed environment denied the request to lower nice priority, which is logged; the commands still completed within the bounded exclusive window. Gates were run separately before each compiler, pageouts/swapouts/disk remained unchanged.
- The existing pinned syn parser identifies the target byte span 4308–4621 (L136–142) but cannot model the mutable binding/closure/try/call. Our separate syntax extension does not change its old IR.
- `QUALIFIED_FIXED_EPOCH`: actual code and explicit std primitive/isolated scope, one successful moved payload at most in arbitrary finite histories of the same slot epoch. Correct current ticket only. Eight symbolic cells, conserved initial credit 0/1. Exact proof is theorem instantiation from the extracted grammar and standard primitive semantics, **not** a proof of whole Paint's caller schedule or current runtime behavior under arbitrary external writers.
- Inverted `!=`→`==` single guard mutation: `PREMISE_FAIL` with two exact transition counterexamples. Arbitrary callback in real `with_session`: `UNKNOWN`.
- Source-replayed native tests: 12 single transitions; 484 finite sequences, 1704 calls; 16 simultaneous requests to one mutex, exactly one success; controlled lock poison rejects; mutated mismatched ticket actually consumes payload; two separate slot initializations with same ticket produce two successes. Those are runtime examples, not proof by testing or a benchmark.
- Second independent ledger verifies all eight table cells and rejects six malicious/unsupported certificate mutations. Keep the causal grant/consume relation in the same fixed resource/epoch, do not infer downstream commit or publication.

## Pure replay, already built
From this directory:
```
./probe > probe-result.json
node qualify.mjs
node verify-ledger.mjs
```
The artifact's accepted result files are frozen. Replay into a copy if preservation of timestamps matters. No production app launches.

## Rebuild (only after scheduler grants exclusive compiler windows)
See `build-pinned.sh` for the two bounded direct rustc commands, cached dependency SHA checks, and fresh gates. It intentionally refuses to run without an explicit environment setting for the granted window. Do not run a broad cargo build to recreate parser deps; use an already-proven exact available cache or report UNKNOWN. After integration, the source inputs can be fetched from the local Paint Git object using the revision and paths in `evidence.json`. No external fetch.

## Integration boundary
Reusable code to review/move under an appropriate SBS owner: additive effect AST exporter, AST recognizer, independent ledger verifier and provenance-bearing result schema. The private source fixtures, pinned native binaries, and AST outputs are evidence for this experiment; they need not be duplicated into product source. If adding a different Rust idiom, extend supported syntax and primitive semantics deliberately and keep unhandled cases UNKNOWN. Avoid an abstraction merely for sharing code.
