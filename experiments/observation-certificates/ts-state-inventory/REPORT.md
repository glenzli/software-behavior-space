# SBS layer 1: from real TypeScript AST to state-bearing locations, call/effect inventory and narrow BIL

Dot Astra 6.2 Max research lane, 2027-01-01. Fifth experiment. Connected Mac, original Rhythm and SBS repos read-only, no Git writes, network, Codex, Lean, Qt/app build or actual MIDI/device/audio execution. Pinned TypeScript compiler API 6.0.3, ordinary Node isolated context. Two independently repeated AST/native and independent checker outputs matched byte-for-byte. This is new real Rhythm source outside earlier Shadow/Wave/Paint/Storybook cuts.

## 1. What the AST can establish and what it cannot

Source Rhythm src/music/midiCapture.ts exact SHA a280da21...5048, class MidiCapture (roughly 60 lines within 146-line source file). We only lower this class at chosen boundaries, not other functions/imports in the module. Actual caller src/components/MidiRecordingDialog.tsx and src/music/midiCapture.test.ts also pinned. The extractor uses real TypeScript AST and a restricted noResolve/noLib source-only compiler host to obtain local lexical symbols without importing/executing the app. Compiler bytes pinned before import. Source coordinates are UTF-8 byte spans, line numbers and content SHA for declarations/occurrences/bindings/BIL instructions. Independent Python check re-verifies all emitted source anchors against pinned bytes.

Reusable extraction (inventory function takes actual TS source and a named class, not seven hard-coded member names):
- Enumerate instance-state **candidates** from class fields and constructor parameter properties; implicit field definition/undefined, parameter-property lowering, initialization order, allocation, privacy and readonly are distinguishable premises. TS readonly is not transitive referent immutability; TS private is not native JS runtime privacy.
- Traverse methods/getters/constructor separately from nested closure bodies. Extract direct this-field reads/writes, including compound/unary changes; aggregate access categories using syntactic array/Map declarations and known method-name patterns. Array length/Map size/lookup/iterator/get/set/delete/push are conditional builtin accesses, not automatic proof against overriding accessor/proxy or monkeypatching. Preserve field handle reads and writes to referents separately; unknown aliases or computed writes remain unknown.
- Associate recognized lexical guard contexts with occurrences. These are syntactic nesting, **not** complete CFG dominance/path feasibility. Inventory order is source order, not the runtime evaluation order; actual side-effect sequence requires richer lowering.
- Resolve nested callable bindings by TypeScript local symbol identity. Distinguish direct lexical closure call from conditional class dispatch and conditional callback. Track closure captures of lexical this and outer locals. Collect possible shallow spreads, return aliases, unknown calls and control/iteration/terminal obligations.
- Compute known candidate may-read/may-write closure by least fixed point of the conditional call graph, stop at unknown effects. These lists are lower information about known occurrences; their absence is NOT a proof of no other effects. A complete sound may-effect upper approximation needs alias/ownership, dynamic dispatch, property access, builtin and exceptional-control semantics; unknown remains explicit. Do not infer frame properties from structural omission alone.
- Scope this prototype to stated instance locations; general global/module closure variables, heap allocation sites/references, arrays beyond known builtin-shaped candidates and dynamic language effects remain open.

Actual automatically discovered state roots:

| location | kind / initial occurrence | source authority |
|---|---|---|
| startedAt | optional number, no initializer (field definition candidate) | public, external writes not excluded |
| last | inferred numeric initialized 0 | private TS scalar |
| pedalDown | bool, constructor assignment | private TS scalar |
| notes | readonly array initialized empty | owned-container candidate, item alias unknown |
| pedal | readonly array initialized empty | likewise |
| held | readonly new Map | allocation candidate, key/alias/iterator semantics unproved |
| limitMs | constructor readonly private parameter property | implicit slot-definition candidate; not runtime write protection |

Eight callable nodes (constructor, getter, four ordinary methods, two nested callables); six recognized edges (three to position, two lexical closure call occurrences, one Array.from callback). Computed candidate closure:

| callable | known transitive reads | known transitive writes |
|---|---|---|
| ctor | none | all7 initialization/write candidates |
| noteCount | notes, held | none recognized |
| position | startedAt,last,limitMs | last |
| keys | all7 | startedAt,last,notes,pedal,held |
| sustain | startedAt,last,limitMs,pedal,pedalDown | last,pedal,pedalDown |
| finish | startedAt,last,limitMs,notes,pedal,held | last |
| keys/finish lexical closure | held,notes | held,notes |
| finish/callback | no explicit this field | none recognized; spread on parameter remains an alias/effect obligation |

Actual nested keys/finish closure captures lexical this and outer local time, calls held.get, pushes note copy and deletes key, invoked both directly and inside condition/iteration. It should not be mistaken for a class-wide terminal action because its method spelling is finish. Actual class finish method calls position (write last), returns newly allocated arrays but uses shallow spreads and callback over held values. Inventory spots conditional effect and alias boundaries without prematurely asserting semantics. A same-named unknown call must not interpose an assumed action. No syntactically unresolved calls on this small original class after recognized patterns, yet many actual semantic obligations remain (standard builtins, local ownership, iteration during deletion, no reentrant getters/overrides, exceptions, numeric types, caller reachability).

The caller source AST inventories selected functions finish, receive, arm, stop. Its normal finish calls capture.current?.finish(timeMs) then sets capture.current=null, phase change and further calls; receive has callback/guarded method accesses, and arm allocates new MidiCapture. Caller finish line77–78 exact occurrences, not a proof of all histories or React ref identity/generation/timer/async closure. Existing test includes retrigger, note-off, held and pedal operations and one final snapshot, not proof of arbitrary repeated snapshots or returned object immutability. No blanket statement that all app tests lack coverage.

## 2. Automatically lowered actual numeric fragment, and independently checked BIL

Choose only actual private scalar position(timeMs) at lines52–56. No model-authored reconstruction of its transition: lowerScalar visits original typed AST against known supported operations (early if/return, named scalar assignment, return, state/arg references, undefined, exact literal, strict equality, subtraction, unshadowed standard Math.min/max). It rejects unmodeled targets/expression/control and does not silently fall back. TypeScript source types are not by themselves an integer proof. Admitted mathematical fragment is ordinary owner primitive state, unmodified receiver/Math bindings, option undefined and exact integers with no overflow/loss/coercion, nonnegative limit L, 0≤last≤L. Time/start subtraction must stay in exact representable integer range; finite replay covers a small safe box.

Automatically produced program:
1. If state.startedAt is undefined, return0 (and no write).
2. Assign state.last = min(limitMs,max(last,timeMs-startedAt)).
3. Return state.last.

Explicit IR spans and source pins preserved, typed BIL mini-schema SBS.OwnedScalar.BIL.1. External event semantics are NOT inferred; local slot write on defined-start path, ordered return, no external call except admitted numeric standard intrinsics in this fragment. Input domains simple exact types; output Value(return numeric, post owner) plus local-write journal in independent BIL interpreter. This is comparable to existing Rust owned-record scalar conditional/return checking while keeping TS mutable receiver effects distinct from Rust move/owned return. Common relation envelope is reusable; language-specific ownership/frame admission is separate.

Independent Python checker validates actual byte spans, type refinement that after absent early return the option is defined, bounded exact-domain coverage, separate concrete interpreter and separate direct arithmetic formula. Native actual TS class transpile/execute on 240 structural owner points: L=0..3, start∈undefined/0/1/2, last=0..L, t=0..5. The fixture sets private slot directly in isolated class (TS private erasure); not all structural points need be reachable from normal API. Native return and post slot/other scalar/empty aggregate counts exactly agree with both interpreter and formula. 60 absent-start paths no local write; 180 defined-start paths one local last-slot write, including assignment of same value. State equality and effect equality not interchangeable.

Elementary mathematical law under these premises (not mechanically Lean-formalized): min(L,max(l,t-s))≥l when l≤L and at most L; if t≤s+l the updated last is unchanged; if t≥s+L it is saturated. Composition at same time leaves same state and return, but a defined-start slot write can occur again; do not equate this with absence of local effects. Absent branch returns0 even if structural last>0, leaves last alone. Checker verifies domain count, these identities on every test point, full actual native state observations in this fixture and exact asserted local BIL journal. No arbitrary full-class/frame or theorem for all runtime JS.

Ordinary class keys, sustain, finish and getter are explicitly UNKNOWN in scalar lowering. Controlled unsupported AST variants also refused: computed assignment, unknown Math-like callee, shadowed Math parameter and unknown callback. Structural inventory separately tests computed writes marked unknown, ++ records read/write, and reference passed into local alias method call stays unknown. Independent BIL verifier rejects missing domain row, changed min→max formula, forged source anchor, dropped option early-return guard.

## 3. Source-to-probe handoff from discovered unknowns

The inventory produces two actual native source-cut candidate tests, not arbitrary random tests.

- Hidden time state. Two freshly constructed actual class owners receive same synthetic key action at100. Optional finish(110) on first owner; both still have one held key and same public noteCount. Hidden last differs 10/0. Apply same off action at105 and finish(105) to both; actual original source gives completed note end10 vs5. Thus interpreting finish as an observationally inert snapshot is false in this isolated API when later actions are allowed. This is not music reproduction; a single synthetic integer key marker drives record-state logic. Real caller normal path clears owner reference after finish, so proof of actual future reachability is unknown. An app verification claim needs lifetime/callback fencing proof before labeling a bug or safely dropping last.
- Shallow return alias. Complete one synthetic note in fresh class, finish returns shallow array of completed notes. Returned note item's reference equals stored completed note object. A controlled mutation of that returned item changes a later isolated finish observation. This deliberately exercises caller mutation, not established production behavior. It proves a no-mutation/no-escape premise is essential before treating snapshot as deep immutable value. Source-private readonly arrays alone are insufficient.

These are bounded native witnesses; contract effects and application reachability remain unknown. results.json supplies explicit source-cut, observed/required distinction and open obligation, plus a separate typed scalar-BIL qualifier with input/output ports, scope, method span and IR identity. This is suitable candidate input to prior native-probe-lifecycle adaptor development; not yet registered into the shared driver, not claiming automatically qualified all aggregate/closure semantics. A source-specific cut or independent semantic proof must discharge each open premise. User six-layer division: stage1 AST candidates/actual narrow lowering; stage2 checked primitive transition; stages3–4 explicit limited constraint/guarantee; stage5 localized probes; stage6 exact source+IR/source-span pin and replay, no silent unqualified cross-revision reuse. For larger actual class ownership/control flows, implement and check language-specific standard builtin/alias/exception semantics incrementally, not extrapolate from this file.

## 4. Replay

    node inventory.mjs > inventory-results.json
    python3 -B check.py > results.json

Same pinned local Rhythm files and TS compiler available via SBS_LAB. Both output files also compared to independently generated replay versions. Native class fragments only in isolated Node memory, no imported application dependencies, no protected music material, no file/state writes to actual product. No universal language translator, CFG/points-to coverage, arbitrary dynamic behavior, React/device/scheduler runtime or app defect claim. 
