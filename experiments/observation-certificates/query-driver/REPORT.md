# SBS tenth round — manifest-driven automatic query driver
Private /tmp prototype over already accepted archived adapters. No app builds, network, repo writes, Codex, new frontend, or solver substitution.
Commands:
    python3 driver.py --manifest manifest.json > cache.json
    python3 driver.py --manifest manifest.json --cache cache.json --summary
    PYTHONHASHSEED=0 python3 driver.py --self-test > replay.json
    cmp replay.json results.json
Two self-test outputs byte-identical. Default output includes full certificates; --summary gives short query report. manifest.json contains nine declarative requests. results.json includes baseline, changed observation/requirement, forged-cache replay, stale source pin, simulated missing capabilities. brief.json human-size baseline report.

## Capability and orchestration rules
Registered source ID -> immutable source/IR/source-evidence artifact -> typed requirement dialect -> capability-specific checked producer and checker. Pure local bool/list family (Python exact archived synthetic fixture, plain JS native synthetic original/mutation, C Clang+bounded AST oracle original/mutation) uses existing static-support symbolic producer/checker or existing finite exact relation checker. Paint actual isolated withLayerScales/scale helper record family uses its specialized typed support proof; standalone finite exact proof adapter for this record family not registered. No attempt to flatten arbitrary objects/effects into pure model. TS/Rust effectful ordered relation and Wave factor work remain separate; this driver does not register them. Missing source and unregistered SMT request return UNKNOWN, not alternative solver/model use.

Verify SHA of approved adapter code and accepted source attestation/archive, plus original source bytes. JS/C wrong-guard text deterministically reconstructed and its exact source SHA checked. Actual Paint verifies Git pinned revision/blob and current HEAD/live bytes match accepted source. If source changed, return UNKNOWN and require fresh source-lowering/source acceptance, rather than blindly reuse. Current driver is an orchestrator of accepted source-lowering artifacts, not an automatic re-extraction/translation prover for new arbitrary source. Source evidence conditional native fixture vs C AST oracle made explicit in every descriptor; no app-wide claim. Independent declarative requirement uses registered spec or inline strict schema; checks exact fields, unique named obligations, expression arity/types before adapter, then existing typed requirement compiler/checker. Reject additional ignored precondition or duplicate ids rather than accidentally refuting an unrequested scope. No claim of proof when input outside finite domain.

Capability selection under explicit budgets:
- auto on pure IR: compute checked symbolic support candidate before concrete representative enumeration. If strictly fewer reps and fits budget, choose static-support; else finite-exact if available and fits; else support if certified and affordable; else UNKNOWN. Structural candidate verified by independent checker, not heuristic dimension count alone. If no reduction, don't force unnecessary abstraction.
- auto on Paint record: check actual source-specific typed support/record closure, use specialized checker within representative cap; no uncertified fallback.
- user explicit method obeyed where registered and applicable; unregistered SMT/BV request does not run unasked alternative.
- unavailable adapter family isolates unrelated queries; simulated finite-checker absence allows same-scope static proof fallback when auto and budget permits, explicitly labeled. No fallback across semantics or unsupported source/requirement.

## Result summary
| request | verdict | selected method | checked/full |
| Python basic | PROVED | static support | 2/8 |
| JS wrong-guard journal | REFUTED | static support | 4/8 |
| C parity | PROVED | finite exact (no structural shrink) | 8/8 |
| Paint scale | PROVED | record support | 9/20,736 |
| Paint uniform | REFUTED | record support | 9/20,736 |
| Python durable receipt | UNKNOWN | unavailable requirement | — |
| explicit SMT | UNKNOWN | solver unregistered | — |
| Wave guard | UNKNOWN | source adapter unregistered here | — |
| Paint position, max8 reps | UNKNOWN | 144 required, no certified fallback | — |

PROVED 3 / REFUTED 2 / UNKNOWN 4. Actual certificates independently replayed against their source identities, requirement digest and scope. C machine-code runtime remains untested; source AST oracle accepted only. UNKNOWN not counted as checked/verified successes.

## Incremental invalidation and freshness
Cache key binds source identity + IR digest + accepted source artifact + domain + exact requirement/observation digest + checker/adapter code identities + selected method and requested solver/budget. Reuse only same dependency descriptor/key and certificate digest, then independently replay checker. Integrity hash alone not proof; cache forging test updates digest/key but stale R1 certificate fails changed-query checker, driver rejects and recomputes.

- Python R1 observation-only change (add returned journal, unchanged guarantees) invalidates old cert, fresh support grows 2→4.
- Paint scale→position/turn requirement invalidates and grows 9→144.
- Unchanged JS, C, Paint uniform results reused after independent proof check, not trusted blindly.
- Forged re-sealed old proof under new query rejected and re-proved fresh.
- Wrong requested source pin invalidates old proof and reports UNKNOWN (simulated pin mismatch, no user source modified).
- Simulated missing Paint family does not block Python; simulated absent finite checker yields explicitly selected same-scope support fallback on C when permitted.
- Unsupported extra Paint precondition, duplicate obligation, and malformed variable arity rejected (3 negative schema tests).

This is a minimal real query entry point over checked components, no unnecessary universal interpreter refactor. It cannot prove arbitrary source/requirements automatically: new source drift or unsupported semantics requires source/lowering work; existing effectful TS/Rust/Wave models need capability/contract/solver adapters and source-exit/environment proof. Actual timing advantage not claimed; static support reduction is a coverage theorem, not runtime benchmark.
