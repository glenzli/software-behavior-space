# SBS: compose partial representation boundaries without choosing away failure

Dot Astra 6.2 Max research lane, 2027-01-01, connected Mac. Extends the earlier Shadow RAW-denoise normalization law. Shared repositories read-only. No Git writes, Codex, network, Lean or app build. Two tiny native compiler probes generated from pinned original Wave fragments; two independent replays matched byte-for-byte. This is a scoped mathematical boundary calculus, not a general frontend or a new business wrapper.

## 1. Mathematical unit: typed partial map with terminal/effect envelope

Let BIL primitive A have typed source X and target Y. Output is the disjoint sum Value(y) or Terminal(t), with an ordered journal J. Terminal distinguishes origin/reason, not just Boolean failure. A query can explicitly forget a distinction, but the core must not silently forget it. Journals require an independently established storage/region/lifetime interpretation. Here only local appends to an owned list are observed; a pure edge has an empty journal. Nondeterminism, callback concurrency and durable publication are outside this deterministic experiment.

Sequential composition B∘A:
- If A terminates, retain its terminal and journal; never execute B.
- If A returns y, B must have checked evidence at y. Retain B's result, append B's journal to A's in order.
- Value domain D_A ∩ A⁻¹(D_B). Do not equate successful-domain proof and failure-history proof.

This operation is associative given exact port identity and the same state/effect semantics: a terminating prefix cuts off every later stage, and ordered concatenation is associative. Inclusion of the actual reachable intermediate image into the next evidence domain is a separate obligation. A missing or unsupported intermediate row is an unknown/missing proof, not an executed source failure.

### Repeated normalization and domain order

Extend pure partial endomaps A,B to absorb terminals. Then B∘A is idempotent iff every successful output is a fixed point of B∘A. Useful sufficient condition: A and B are idempotent, and every successful B operation on Fix(A) remains in Fix(A). Then B∘A's successful image equals Fix(A)∩Fix(B): inclusion by preservation and idempotence; reverse inclusion by choosing the same common fixed point as input. Analogous preservation for reverse order yields the same successful image but does not imply equal original domains, terminal reasons or effects. Commutation on the terminal-extended state space with complete trace semantics is stronger.

Even total idempotence of A and B alone is insufficient: on {0,1,2,3}, A=[1,1,2,2], B=[0,3,2,3]. (B∘A)(0)=3, twice gives2. The checker rejects this composition certificate. In effect-bearing cases equal endpoint does not alone justify repetition or erasure. For arbitrary finite trace insertion, use prior round's theorem: boundaries need pure identity on C and all intervening admitted actions must preserve C on success or explicitly terminate. Action closure is a separate obligation. This round proves closure for representation edges; it has not proved all Wave editing actions.

### Queries

For Boolean pre-boundary q and final successful image y, strongest justified answer is {q(x): final(x)=y}. Singleton truth set permits exact recovery; a mixed set gives a witness pair. Must/may are all/any. Optional original-input assumption P restricts x; a terminal or journal can be part of output observation. Empty fiber is inaccessible, not proof of a useful outcome. For B∘A, the possible truth set on a final successful image is union of the q-truth sets in those reachable intermediate fibers mapping to it. This follows from the disjoint-union expression of the composite fiber. Later canonicality or passing a validator cannot restore information about original input. Exactness follows if all relevant first-stage and second-stage fibers are homogeneous. Converse must restrict to eventually successful origins for final-success queries; rejected origins can disappear from these, while failure/effect queries need their own envelope.

bil.py implements typed finite deterministic composition, terminal and ordered journal checking, image-purity and query checking. check.py compares source-native observations with independent expected relations, their decomposition, and verifies direct final-fiber truth populations against a separate intermediate-union calculation. General symbolic and nondeterministic solver interfaces are not yet implemented.

## 2. Actual Wave interface chain: precise ports, not matching names

Pinned source file contents, exact spans and hashes, compiler versions and native evidence streams are in results.json. All paths relative to Wave.

- crates/echo-domain/src/adjustment.rs: stable EffectNodeKind enum 0..21, Master=4. Physical EffectChain stores an array of 22 and u8 active_count. The actual validator checks count, Master last active, and uniqueness across ALL 22 enum entries. from_active_nodes validates the supplied list then reconstructs omitted entries in standard order; nodes() returns the active prefix. The actual stored serde deserializer performs the same full-storage validity test after obtaining a full array; legacy JSON parsing/expansion is not executed in fixture.
- crates/echo-desktop-bridge/src/session.rs:339–361: actual effect_chain_wire calls prefix getter then enum-to-byte. effect_chain_from_wire first maps every byte into enum (unknown enum distinct terminal), then calls constructor. Actual lib.rs AssetAdjustmentWire.effect_chain type Vec<u8>.
- apps/desktop/src/desktop_backend.cpp:138–162: actual appendEffectChain checks length/last Master and then appends checked integers one at a time. Its inverse effectChainForQml creates a new list. Actual setAssetAdjustment creates a local adjustment, calls append guard, warns and returns false before session save on rejected list; our native fixture observes internal destination prefix writes, not full caller/warnings/crash/durable database. Hiding local writes requires its own fresh destination/non-escape and observation proof.
- apps/desktop/src/playback_adjustment_projection.cpp:52–105: actual effectChainFromQml validates an integer list and reconstructs complete ordered omitted tail into array+count. cpp/echo-audio/include/echo/audio/adjustment.hpp has matching stable C++ enum numeric values and node count.
- cpp/echo-audio/src/adjustment.cpp:48–67: engine guard checks range/nonempty, Master at terminal active slot and uniqueness only over ACTIVE PREFIX. PreparedAdjustment rejects on false, and copies array/count. EffectProcessingChain.cpp iterates active count. Do not infer all processing or presentation code ignores the inactive fields.

Probes use actual isolated methods/projected bodies. Rust uses only valid enums (bad byte is failure to enter typed Rust port, never invalid Rust enum). Rust outputs original active-wire bytes separately before reimport so compensating wrong transforms cannot pass a simple roundtrip. C++ uses exact fragments with integer-only QVariant-like values and owned Vec. Full Qt coercion, CXX ABI, transport, full serde JSON, detailed error formatting, real product reachability and DSP/audio outputs excluded. Tests start with actual typed values within their stated fixture domains.

## 3. Algebraic reduction, not inferred from code names

Common symbolic storage scope U=(count:u8,array∈{0,…,21}^22). Native fixture separately also tests byte values22,255 to expose typed lift or inactive-tail cases. Let k∈1..22. Admissible active prefix p = first k entries, consists of distinct non-Master tokens followed by Master exactly last. S(p)=p followed by omitted enum tokens in standard order.

Derived partial paths (NOT actual production engine rewriting calls):
A "Rust": require actual full-array Rust validity, project actual Rust active wire, reconstruct either in Rust or via checked C++ QML path. Value=(k,S(p)).
B "engine": require actual engine active-prefix validity, project its prefix (explicit structural adapter provided by the count), then reconstruct via actual QML constructor. Value=(k,S(p)).

Both image maps have common canonical image C and are idempotent; D_A⊆D_B. On D_A, B∘A and A∘B return same value. On D_B\D_A, B then A accepts, whereas A then B rejects. Where both fail the origin can still differ. Normalizing before validating changes what predicate about original input has been proved. E.g. count1, all 22 entries Master: C++ engine accepts its one-node active prefix, Rust full validity rejects duplicate private tail. After reconstruction Rust accepts the new owner. This is a structural counterexample, **not** proof it enters production or a bug.

Universal symbolic counts via list bijections: A_k=P(21,k−1) ordered distinct non-Master selections followed by Master. Constructor appends each omitted token exactly once, preserves prefix, and yields one unique canonical S(p). For a fixed prefix, valid Rust storage can have any permutation of omitted tokens: (22−k)!; engine validates active prefix only, allows 22^(22−k) enum-tail assignments. Multiplying and summing establishes exact populations and fibers, not extrapolation from test samples. count_law computes these using products and independent integer recurrence (small n=2/3/4 brute-force comparison). Source-to-math invariant proof is the list reasoning here, not Lean-formalized or exhaustive native traversal on U.

Exact symbolic enum-storage counts:
- canonical image in both composites: 138,879,579,704,209,680,022.
- Rust successful: 22! = 1,124,000,727,777,607,680,000 (each full permutation uniquely fixes Master's position and valid count).
- Engine successful: 86,384,329,360,307,700,891,586,920,448.
- order's value-domain difference: 86,384,328,236,306,973,113,979,240,448.
They are finite structural model populations, not production user-state counts. Symbolic formula avoids enumerating 256·22^22 possibilities. No general algorithmic or benchmark claim.

Actual native fixture: every list of length≤3 over 24-token alphabet 0..21/22/255, plus negative/oversized data and longer cases across all lengths: 15,024 integer lists, 556 accepted, 338 rejected after nonempty local write prefix. Separately 1,688 full-field cases spanning canonical layouts, valid permutations, duplicate/invalid inactive tails, count/active errors, all lengths. Exact engine accepts1,174; Rust accepts673 (including its enum lift); 556 canonical images matched. Of these fixture raw fields, order changes reject vs value on501, and both-reject origin on514. These counts have fixture scope only.

Same BIL query checker:
- Active prefix contains0: exactly recoverable after engine normalization (109 true,447 false; no mixed).
- Original Rust storage validity: 435 image classes must-true,121 mixed,0 must-false. Adding justified original Rust-validity precondition gives exactly true on all556. Simply querying reconstructed owner gives true on all556 EVEN WITHOUT proving original validity; this is a different claim.
- Original whole physical canonicality on Rust-valid input: mixed111, must-true445. Active prefix cannot prove inactive tail identity.
- Direct final fibers equal independently computed union of intermediate truth sets. This exactness is scope-specific.
- Actual appendEffectChain input (0,0,4) returns false after appending0. Input (4) twice with same persistent destination produces [4,4] instead of [4]. Cannot compress into a pure idempotent hop without lifetime/observation evidence. Source caller uses new local destination and returns before save on this failure; not proof other call sites are equivalent.

## 4. Six-layer SBS integration

1. Lowering: emit typed port IDs (enum width/value set, array count and list shape, ownership), normalized edge semantics (pure constructor vs appending), explicit failure and effects, source spans, exact source facet, frontend premise/dependencies and support. AST/compiler handles types/flow; model discovers likely interacting source locations; mechanical proof/exact evidence qualifies. Never treat same field name as sufficient. Future frontend recognizes these list patterns automatically, with proof-support extraction.
2. Math checking: common Relation and compose, image/fixed-point condition, value domain and exact fiber transfer, independently checked. Here finite evidence; same calculus should consume symbolic prefix/tail/partition certificates later. Need proof-calculus loader and independent certificate checker. Distinguish source/normalized program/schema/contract/rule/dependency digests. A hash authenticates bytes, not a theorem.
3. Constraints and risk space: original vs reconstructed validity are different queries; compute pulled-back assumptions, mixed fibers, terminal path effects. Source/model witness must be proved admissible for the declared source scope before a production bug claim.
4. Safety statement: “for any canonical input and each certified canonical-preserving edit, finite insertions of pure checked boundaries preserve active prefix and terminal outcome.” Full record, original validity, persistent destinations, arbitrary Qt values and actual save/DSP history require separate conditions. Retain these machine-visible premises.
5. Targeted probes: one pair sharing canonical image but differing original validity, one order-dependent terminal counterexample, late-failing mutation and non-fresh destination, plus boundary count and duplicate/enum cases. Mathematical guidance chooses distinctions; no need to enumerate huge space or use real product data. Source reachability probes would be separate.
6. Maintenance: drift in source/schema/config/contract rejects stale evidence; invalidate dependent proof ancestors by typed port and provenance. Only reuse if remaining assumptions independently verified. Compare validators AND ordered effects, not just count of canonical states.

## 5. Replay and limits

    python3 -B check.py > /tmp/sbs-wave-boundary-replay.json
    cmp results.json /tmp/sbs-wave-boundary-replay.json

WAVE_ROOT can point to the same pinned sources; drift fails before/after evidence. Generated native fixtures only in disposable temporary dirs, removed when closed. Five negative controls: wrong port, missing intermediate row, collapse terminal/order, independent-idempotence fallacy, and false pure failure. Source condition reasoning and exact native fixture verification are separate. No whole-app/source compiler equivalence, arbitrary language lowering, performance comparison, or real defect claim. All private, no shared workspace writes.
