# SBS: evaluability is an explicit guarantee region, not aggregate test coverage

Dot Astra 6.2 Max research lane, 2027-01-01. Seventh experiment, following user's clarification that the core is the ability to evaluate software, not accumulate ad hoc black-box tests even when AI writes them. Private source research in Rhythm. No Git/shared changes, Codex, network, Lean, application build, MIDI device or audio execution. Two exact repeated native variant and ledger outputs.

## 1. What software guarantee is actually evaluable?

For version V, declared input/owner domains D, actions A, qualified source-to-behavior relation R, observation/interface O, and independently specified requirements C, a scoped uniform guarantee on region B⊆D means: for every source execution admitted by the scope and initialized in B, its qualified behavior/observation satisfies every applicable C. Requires a sound source translation/inclusion, relevant closure/trace premises and observation adequacy. If the requirement itself is unset, there is no meaningful product guarantee to compute; observed output still provides evidence. A concrete admissible source witness can refute universal validity without a complete translator, but cannot assert whole-app reachability without the source bridge proof.

Machine interface in results.json: source action inventory and exact known occurrence fields/effects, source/IR spans, qualification/unknown blocker; independently declared research requirements and quantified scope; disjoint guard regions and typed mechanical facts. Each requirement cell is PROVED_CONDITIONAL by admitted fragment/guard arithmetic; REFUTED_IN_DECLARED_REGION (uniformly false under region premises); REFUTED_AT_SCOPED_NATIVE_POINT; UNKNOWN_UNQUALIFIED_RELATION; or NOT_APPLICABLE. For a chosen conjunction, compute UNIFORM_CONDITIONAL_GUARANTEE, UNIFORM_CONTRACT_VIOLATION_IN_REGION, COUNTEREXAMPLE_POINT_ONLY (refutes universal validity in region, not proof every point fails), UNKNOWN_REGION or no applicable requirement. This is the set-valued guarantee with reason. No software quality percentage from cell/test counts: changing partitions, requirements, scope, observation meaning could alter such a ratio without changing code.

Specification origin recorded separately: research contracts, alternative/unratified requirements, actual product-approved criteria (NONE in this experiment). A code-derived fact is not what user necessarily intended. This is isolated source-qualified evaluability; no whole-app execution, production safety/reliability or unknown completeness evidence.

## 2. What is source-qualifiable on the actual example?

Accepted Rhythm MidiCapture TS inventory: seven instance state candidates, constructors/implicit initializers, noteCount getter, keys with Map and lexical closure, position scalar, sustain aggregate, finish shallow returned alias and time-state mutation, nested callback. Only position and sustain now have scoped executable BIL; others retain known structural reads/writes and unknown complete semantics. Explicit blockers:
- ctor implicit order/ownership, allocation; getter Map/array access under prototype/alias.
- keys Map iteration/delete during traversal, key domain, closure, ownership, exceptional/control semantics.
- finish earlier actual isolated time-state write/shallow alias witness, but no complete BIL aggregate return, ownership or caller closure. Actual UI normal finish clears capture reference. Need actual owner lifetime/async generation and alias observer.
- actual React MidiRecordingDialog finish/receive/arm/stop, timers, callback identity/lifecycle, external/durable effects are not qualified by this fragment.
- actual intended policy of duplicate pedal messages, post-finish legal continuations/private snapshot ownership, user-visible successful recording and durable effects remains unratified.

## 3. Symbolic region coverage

Inherited actual scalar/aggregate IR premises: ordinary class receiver and array/Math builtin lookup, exact representable ints and subtraction, nonnegative L=limit, 0≤l=last≤L, optional start s, typed boolean old/request, admitted local normal synchronous and alias conditions. No exceptional OOM/override/callback/durability claims.

Actual AST scalar position: absent start returns0 without write; else assigns l'=min(L,max(l,t−s)) and returns l'. Defined Δ=t−s gives exact guards:
U start absent.
R defined Δ≤l.
A defined l<Δ<L.
SN defined Δ>l, Δ≥L, l<L (new saturation).
SS defined Δ>l, Δ≥L, l=L (already saturated).

Disjoint coverage proof: option partition, defined splits Δ≤l / Δ>l. In latter split Δ<L / Δ≥L; in saturation split l<L / l=L by admitted l≤L. Each input belongs to one region, not proved by exhaustive tests. Five regions each has explicit return/state/write formula. Repeated same-time state equality does not imply no second write. Prior native fixture checks provide one nonempty structural witness per cell, not production reachability.

For sustain, independent boolean equality old/request split ×5 regions =10 exact disjoint guard cells. Preserve otherwise mergeable same-down cells to compare source/policy changes. Actual region facts:
- same down: early undefined return, zero effects, unchanged owner.
- different down + U: pd write, no append, undefined.
- different down + started: pd write, call qualified position and write last, construct typed record value, append to owner array preserving old refs/alias partition, undefined. A/SN increase last, R/SS do not. No durable primitive inside admitted LOCAL cut only.

Ledger mechanically matches exact qualified AST scalar/aggregate rule, source/effects and guard metadata, computes facts with that rule and evaluates independent small requirement dialect (fact/literal/equality/conjunction/negation). Symbolic formulas rely on elementary order/sequence argument and admitted source semantics; not Lean formalization or general theorem matcher. Cross-check state observations with all prior actual native 240 scalar +1440 aggregate points. Nonempty source-fixture witness every guard. Test count is validation, never proof of overall software guarantee.

## 4. Requirement choice changes guarantee space even with same qualified code

Example independently proposed core bundle (NOT approved product criteria): local monotone time bound, same-time state idempotence, unstarted frame, pd matches request, append once iff changed+started, ordinary array/old refs and alias classes preserved, admitted normal undefined return and no durable instruction in isolated cut. All five position and ten sustain guard cells uniformly conditionally guaranteed.

Competing unratified duplicate policies:
A. Same-down is complete state+effect no-op. Add A to core: actual sustain all10 structural cells still uniformly satisfying.
B. Once started, same-down should advance/clamp clock but not append (does not prohibit assignment of same last). Add B instead: actual uniformly violates exactly same:A and same:SN; other eight satisfy core+B.
Both require human choice. Neither is inherently correct just because code behaves that way. Similar unratified position criterion "same time second call writes nothing" is false in four started cells despite state idempotence. Source facts and guarantee on explicitly chosen predicates are measurable; acceptance/desirability not inferred. No matrix percentages.

## 5. Sensitivity to controlled actual source patch; which probe helps

Reparse/independently lower two exact private single-site edits of actual sustain. Complete source SHA/facets differ; source byte spans independently checked against reconstructed variant bytes. Prior actual source and IR identity pinned. Other position IR source stable, but not automatic reuse of prior whole-source qualification. No repository modification.

V0 actual duplicate early return.
V1 private removal of exact duplicate guard. Fresh narrow aggregate source qualification admitted, compare exact remaining structural IR after stripping coordinate spans. Same-down now writes pd; if started, also writes last and appends. Core uniformly false in four same-down started cells (six other cells satisfy); core+A uniformly false in all five same-down cells. Eleven individual applicable proposed-requirement cells change status. Distinct source proof, not source ratio.
V2 private clock-only duplicate: if same down, call position(timeMs) standalone then return. Current lowerer refuses standalone call statement in this dialect (UNKNOWN, no generic fallback). Core guarantee unknown in all ten cells. But actual isolated native class point with same-down and advancing time refutes A in one structural admissible point. Core+A marks same:A COUNTEREXAMPLE_POINT_ONLY, other nine unknown. A pass at a point cannot prove other cells or universal B. This distinguishes inability to prove general property from ability to produce a direct scoped counterexample.

Useful targeted probe: same owner/action start0,last0,limit2,old=false,request=false,time1, empty pedal:
| native actual / private edited variant | return | post last | entries appended |
|---|---|---:|---:|
| V0 inert duplicate | undefined | 0 | 0 |
| V2 clock-only duplicate | undefined | 1 | 0 |
| V1 duplicate accepted + push | undefined | 1 | 1 |

All three native isolated classes transpile actual or exactly edited source. Ordinary changed-down control old=false/request=true gives SAME post/return across all3; return-only duplicate test gives same observation. Read last only: V1/V2 indistinct. Read append count only: V0/V2 indistinct. Both split all3. Exact partition of these THREE chosen source hypotheses, no real production prior or probability. Targeted native probe buys one concrete refutation of A for previously unqualified V2; does not establish V2 universally satisfies B, or decide requirement, or prove app reachability. Whole V2 core guarantee stays unknown. Next useful product probe (if user cares and actual mediation/lifetime established) would observe duplicate message in actual reference generation and timestamp/pedal-event projection; proof of actual mediation instead could discharge need for that test. No actual app runtime proof attempted.

## 6. Replay and verification limit

extract.py reuses exact pinned source-only prior TS AST and aggregate admission definitions and executes just actual/edited class fragments in isolated Node VM; no app/imported product runtime. ledger.py independently verifies full variant identities, exact source spans, prior IR and controlled edit shape, finite native observations/variant probes, guard region facts and independent requirement evaluation/bundle classification. Controls refuse extra IR removal beyond exact declared guard, unsupported variant promotion, changed source identity reuse and forged variant source anchor. Not general proof engine, arbitrary effect/async/alias translation, product safety metric, or app test suite.

    python3 -B extract.py > variant-results.json
    python3 -B ledger.py > results.json

Both outputs separately repeated byte-identical. Earlier accepted aggregate-bil archive preferred; same pinned previous private artifacts accepted when archival path not yet materialized. All private. 
