# Two archived source boundaries with genuinely plural conditional responses

Recommendation: Shadow retained-Arc claim CAS is a sharper joint-history example (actual primitive method text and typed std atomic conditional semantics); Storybook Stage27 is a direct existing one-action response-roster integration example (actual outer source, explicitly synthetic external callback/gate). Neither qualifies production concurrency, current source, full caller lookup or external side effects. No new verifier/parser/solver, compile, source retrieval or tests performed. All facts read from exact prior archived bytes (READ_PINS.sha256) and manually deduced.

## A. Shadow: two invocations of a real strong-CAS claim, one shared credit

Archive experiments/observation-certificates/shadow-preview-cas, revision cbc18af56eeef1a584e92fabc4081fe6d8af2423, actual archived registry.rs SHA415da987fd3480a452e979398ca6f2c62869cc8beb28284dfb4f3bd185375c5d. Evidence b430a18dd3003f64d06c6852a5b2ce453ca34a68a0c1fda6fa4bfd2f7f01414c; typed original QUALIFIED_FIXED_ARC_LINEAGE; CAS-only cancellation prefix. claim_terminal exact original method text, L173 lookup, CAS1 L174–179 (anchor d70b2870…), CAS2 L181–186 (4c1c152f…), matched branches L180–198. Native std-only original-module.rs includes exact method and controlled fixed Arc lookup; native result 189 sequences/774 calls, four simultaneous rounds 32 claim attempts +4 cancellation CAS attempts, all four rounds cancellation wins. Prior archive provides aggregate native evidence and actual wrapper assertions, not individual recorded scheduler words/actor identity receipts. The 31-state/66-edge old proof discusses two-claim/two-cancel; use its checked eight local microcells, not transplant its global graph.

### Exact narrow source-conditioned model

Let C=CANCELLED, T=TERMINAL_CLAIMED. Fix initial C (independently declared retained-state cut; not proof of a real cancellation call finishing), same live concrete Arc allocation α and entry lineage ε, two distinct invocation identities A and B of the exact claim_terminal(token) body after admitted same-α lookup. No reset/outside writer, generation/external renderer/ownership changes, strong compare_exchange semantics success AcqRel/failure Acquire and one atomic modification order per α. Two contenders, finite scheduler only chooses an unfinished actor's next modeled CAS microstep; no idle/interruption, both scheduled to a terminal claim outcome for the final-completion goal. Explicit independent environment premises, not observed application policy or liveness.

Public demand is both claim invocations on the same retained state; target can be A's claim outcome or their joint outcome. Other actor's scheduling position/response is environment history, never selectable by A or a requirement. Four local cells needed from original.rows:

| index (zero-based) | phase | input | output | result | next | terminal increment |
|---:|---|---|---|---|---|---:|
| 4 | claim1 | C | C | observed_cancelled | claim2 | 0 |
| 5 | claim1 | T | T | TerminalAlreadyClaimed | done | 0 |
| 7 | claim2 | C | T | Cancelled | done | 1 |
| 8 | claim2 | T | T | TerminalAlreadyClaimed | done | 0 |

Cell6 claim2/ACTIVE is conditionally impossible by monotonicity after CAS1 read C, not universal unreachable if external regression/reset allowed. Claim1/ACTIVE is outside initial C model. Successful cancellation (other old row) is ACTIVE→C, not an actual completed cancellation call, not needed as an environmental operation here.

Two local qualifications: claim1 reads/writes exact α and on observing C retains same invocation Arc across lexical nested branch; claim2 enters only if that invocation's own CAS1 had retry result and same-α lifetime/no-reset premises still apply. A concurrent claimant may validly change C→T between them. Do NOT demand atomic value stays C as glue; preserve same resource and full prior occurrence+phase, with independently admitted intervening environment CAS trace. Require actor, invocation, source cell, alpha allocation, epsilon lineage, common world and monotonic modification-order history, microstep clock origin and qualified same retained lifetime. Fixed token, current state C/T or terminal outcome is NOT identity certificate. CAS1 fail at C isn't a Completed/Cancelled receipt and consumes zero credit. Source qualifies modeled claim-return outcome at terminal CAS branch under normal retained context, not elapsed wall time, FFI, native stop, cache, UI publication, whole-crate effects or actual known postlookup call completion (e.g. unqualified final external/last-owner tail).

### Independent finite oracle (manual; no new native run)

A1/A2 and B1/B2 are respective CAS microsteps, Z=Cancelled, X=TerminalAlreadyClaimed. For every maximal permitted schedule until both modeled claim outcomes determined:

| schedule | A | B | state | CAS steps | successful terminal count |
|---|---|---|---|---:|---:|
| A1 A2 B1 | Z | X | T | 3 | 1 |
| A1 B1 A2 B2 | Z | X | T | 4 | 1 |
| A1 B1 B2 A2 | X | Z | T | 4 | 1 |
| B1 B2 A1 | X | Z | T | 3 | 1 |
| B1 A1 B2 A2 | X | Z | T | 4 | 1 |
| B1 A1 A2 B2 | Z | X | T | 4 | 1 |

Proof of exhaustive table: first actor has two legal next choices: itself tries phase2, leaving T and other phase1 returns X; or other actor tries phase1 while C, then both have phase2, exactly one can go first and consume credit, other sees T and returns X. Exchanging actor labels gives all six without solver. Conditional lower lifts each listed schedule by exact admitted local CAS cells in a single α modification order and explicitly stipulated scheduler choices; upper exhaustive for this finite model by same cases. These are new mathematical statements about old source-qualified fragment under narrower declared scheduler, not new actually observed runtime witnesses or proof of caller feasibility. No arbitrary contexts/unqualified source row transfer.

Consequences:
- Fixed public A claim has two possible outcomes Z or X; fixed public B same. Both marginals identical {Z,X}, multiplicity3 each in six finite schedule words, not probability. Joint support exactly {(Z,X),(X,Z)}; independent product falsely allows (Z,Z) double claim and (X,X) no winner. Independent all-complete typed outcome query may certify exact one winner, no double claim, no Completed; per-actor must win false under coherent conditional model and cannot prove universally without environment constraint. Both final atomic states T; state-only observation tells neither winner nor consumption occurrence. Borrowing one actor's retry/terminal evidence from another world cannot recover joint witness.
- At most4 selected enabled CAS microsteps both terminal claim outcomes determined; at step3 every length-three admitted prefix exactly one success has occurred, but both outcomes determined only 2 of 6 length-three prefixes. Four prefixes still need one step. Microstep bound conditional on no idle/unavailable selection/absent local continuation, not physical execution time or completed enclosing method. If interruption, missing offer, external writer/unqualified phase/tail permitted, original final-target coverage OPEN. Pending prefix not terminal response. Credit doesn't entail publication/last-owner cleanup.
- Retained-Arc restriction crucial; Stage57 actual lookup syntax-only OPEN (token→Arc dynamic identity unqualified). Cannot waive it by mixing tokens/epochs or borrowing simple wrapper lookup.

Minimal next candidate if authorized: one read-only fixed archived local-cell consumer for exact conditional scheduler; generate six decorated histories using existing monitor.evaluate on per-world outcome pairs, preserve explicit invocation refs, CAS observation/terminal increment, microstep clock/upper-lower authority, compare independently to this table. Reuse original typed-CAS artifact and proof binding, not old 31-state graph/aggregate goal as new witness. Useful actual source-fragment joint-response calibration; no new Rust/native/current calls necessary. Request final gate qualification separately before outer method/caller/clock promotion. Stage88 synthetic fixture doesn't automatically authorize it.

## B. Storybook: one source-defined observe action already has multiple response choices

Actual historic storybook-co-editor/app/src/components/studio/useIllustrationQueue.ts book2 revision 9e3353d39418f1577248dfe74d986099ebd4e16f, source c9d93aa7c5fb32ca10fa59034d977f6964ad77ceee0ac772d58ddc5994fa1e50, original git blob9d3ec6cd..., outer promote lines916–927 slice9b604b4c..., key helper lines271–273 a0eac630...; exact prior AST/source receipt in experiments/closure/receipts/book2.json e23c99d0.... Native evidence.json fcaab0b3… historic VM exact source slicing with injected once-calling callback/delivery stub, not actual application. Old project.mjs:project uses one observe public action and environment branches. Do not duplicate solver. It deduplicates identical projected observable branches; for identity/qualification maintenance underlying guarded response slot and shared binding must be retained before that projection.

Pick fixed declared entry busy=false, automatic=true, hasCurrent=false matching direct lexical site L1171 (ABSENT), caller reachability UNKNOWN. No external result selected by public caller. Source-controlled response table 25 symbolic rows restricted to this public entry gives 7 rows and volume (zero-based; complete model inputs leave mounted/enabled/invalidated booleans, current ternary but unread, translate binary, delivery ternary=144). Weights artifact domain coverage, not response multiplicity or probability.

| source row | residual conditions | result / held | weight |
|---:|---|---|---:|
| 0 | translate ok, mounted false | veto / false | 36 |
| 11 | translate ok, mounted true, enabled false | veto / false | 18 |
| 12 | ok, mounted+enabled, !invalidated, delivery pending | pending / true | 3 |
| 13 | same through gate, delivery fulfill | success / false | 3 |
| 14 | same through gate, delivery reject | delivery-error / false | 3 |
| 15 | ok, mounted+enabled, invalidated | veto / false | 9 |
| 22 | translate throws | translation-error / false | 72 |

Seven guarded slots; five distinct public response/held/event classes after projection. Actual archived native records12,13,14 have same complete fixture input except delivery pending/fulfill/reject; all exactly match source rows, so >1 boundary observation directly supported under controlled environment. Records11 and15 also match this public entry; row0/22 representatives were manual entry, not empirical auto cases; old symbolic exact restricted semantic coverage (not reps) gives conditional auto paths. No inferred native instance/distribution.

Two-phase local proof:
- Entry/reservation→callback accepted→private gate (source key917, has918, add919, invoke921–923 including deferred callback, same-ref binding607 and same job916). Narrow fixture holds exact key K through once-calling isolated stub. Translation may fail before actual invocation; callback may reject; not every entry reaches gate. Native harness job j0/workspace w0/page p0/region r0 and one model Set, synthetic names not global identities.
- After qualified reached gate, three possible response branches; suspend observation doesn't delete; on normal/rejection delivery outer await returns/throws and finally delete L925 executes for same captured key under declared no-other-writer/host. Model composition must retain same guard assignment, world, Set/ref owner, exact K, invocation/continuation and gate occurrence (semantic synthetic identity, actual pointer trace absent), later environment delivery, ordered journal/clock. Cannot attach gate observation separately reset run to another run's fulfillment and claim newly observed same-world completion. Derive conditional split within each full source row instead. Old pending probe drains after taking prefix, checks no leaked key but doesn't archive post-drain journal/terminal detail. Cannot supply independent complete lifted path from that returned snapshot or actual cross-invocation epoch lock. Same held=true also occurs in already-occupied entry path with prior holder, not new call's gate occurrence; joining by held would fabricate cleanup authority.

Clock caveat: old project.mjs uses ONE boundary observation action. Pending is fully classified observation but original Promise hasn't completed. Old design's return for pending labels observation command, not source function RETURN. Source completion demand requires separate exit/clock contract; must not rebrand completed call or count two method completions because two slices. Native complete rows await original done under fixture, not production. Withdrawing opaque invoke yields source-gap row0 in that mode (same entry, translation ok) stopping at invoke; known prior entry not evidence gate reached/callback response/release. busy=false product doesn't close OPEN siblings. opaque-current at other direct site1366 remains OPEN current and 54 original overall gaps; site-specific proof separately needed. No application source owner actual closure/native promote effects/commit/ack/cache/retry guarantee. Old report warns real internal function calls predicate repeatedly and native command may already have effect before rejection.

Minimal next integration: old guarded response roster + independent existing binding/exhaustivity evidence, not parser. Expose seven slot refs and per-stage observation/completion qualifier under restricted archive authority, existing monitor handles joint projected predicates, reproduce old project aggregate by independent projection only afterward. Mark OPEN vs known suspension separately; no same-epoch runtime witness/caller continuation promotion.

## C. Other archives, not needed now

- Shadow async Stage10 A,B,A mixed schedules genuine observed native isolated controller histories under fixed harness. Public word several final queries, but generated scheduler actions and exact per-handler occurrence qualification need rechecking; visible schedule alone doesn't give same in-flight callback identity. Avoid interpreting universal source concurrency.
- Paint file atomicity round19 real TS/Rust ordered code with mathematically nondeterministic write_all error prefixes. Rust exact-token matcher and explicit external IO contracts, no actual IO/native Rust/Tauri. Future response-effect example, not real OS response or runtime file/epoch guarantee.
- Shadow real Rust lookup Stage57 OPEN; no alternative actual caller proof discovered in these archives.

Recommend A: actual typed local primitive semantics and six-word independently checkable correlation theorem. B demonstrates existing nondeterministic source roster and genuine prior archive observations without manufacturing whole-application authority.
