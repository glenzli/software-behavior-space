# SBS source-qualified bounded evaluability: an actual owned Rust setter family

Dot-only research, 2027-01-01. Private independent source fragments; no Codex, network, full application build, Lean, shared edits, Git writes, production changes or claimed production assurance.

## 1. A quantitative question with a precise domain

A one-step certificate does not automatically show 100-step success. This experiment extends the previous CommonEvaluabilityLedger.1 by a **separate finite sequential companion** that consumes a closed source transition relation, a justified initial state and a separately authored design relation. It does not change the previous ledger or give its existing single-step certificates new authority.

Actual source: Shadow `crates/shadow-domain/src/recipe/raw_foundation_denoise.rs`, pinned by SHA-256. The owned record has three physical flags (p,e,b), one supported model, and a u8 amount. Exact structurally admitted values here are (s=(p,e,b,a)) with (a=0,ldots,100). The physical mask is (4p+2e+b). There are 808 states. The initial object is the real isolated source constructor `absent().with_amount_percent(0)`, which returns physical ((0,0,0,0)). This is a deliberately chosen experimental seed, **not** a claim about app startup.

The externally specified experimental macro alphabet has seven actions: set presence false/true, set enabled false/true, set bypassed false/true, and increment exactly one. The first six are actual setters; the seventh is an explicitly defined *pure wrapper* that passes the physical (a+1) to the actual `with_amount_percent` method. This synthetic macro is **not a discovered UI behavior**. At every live state all seven requests are admitted to the test environment. Even the 101% request is legal as a *request*; it produces an explicit original source terminal error. There are no environment transition steps, other owners, FFI/serialization, asynchronous calls or app publications in this scope. Since (ale100), wrapper arithmetic is within u8 without overflow. On a terminal no returned owner is modeled and the trace stops. Caller error recovery is unknown.

The top-down proposed coarse BS, independently specified before comparison, has state ((p,a)) and partial input observation from the physical state: it is defined exactly when (C(s): plor(
eg e\land\neg b)). Source authority proves the observation uses **physical** presence, not the legacy public getter. It intentionally forgets individual e,b values but requires canonical consistency on every value. Boolean requests have the familiar presence rules; amount changes only on increment. In the independent protocol, increment at amount100 explicitly returns the typed InvalidRawFoundationDenoiseAmount(101) error. All normal results and terminals must match the abstract transition and contain no external events within this isolated cut. There are 202 coarse states. This is an experimental proposed design, not a product-owner-approved specification.

Two distinct claims:
- D: each result, including a specifically allowed typed terminal, faithfully refines this coarse design.
- L: every macro in every legal word of length at most H returns a normal owner and satisfies D. Allowed D terminals **still violate L**.

Unknown external scope is explicit. The experiment reports an exact scoped guaranteed prefix and earliest concrete failing length, not percentage quality or test-based confidence.

## 2. Source qualification and design bridge

`source.py` extracts exact source bodies and pins them. A small recognized grammar parses Boolean argument guards, negation, scalar field assignments and owner return. Anything outside this grammar is refused; it checks the exact amount-body shape, error operand, 100 bound and absent-constructor shape. From the actual body, all Boolean methods preserve model/amount, with_present(false) clears both e and b, and enabled/bypassed true set physical present. The amount method leaves flags/model untouched, changes amount only on success, and returns the actual tagged error at 101. No unmodeled calls or effects in this accepted source cut. The singleton model and field types agree with the previous pinned compiler storage AST. The old FFI canonical API proof provided established context, not a new app qualification.

The prior CommonEvaluabilityLedger.1 `with_present` certificate is revalidated in its own trusted adapter and compared to the exact old manifest hash; all 16 Boolean input/action regions and the 101 amount frames agree with the new relation. The source bridge to the new design is then explicitly checked on all canonical inputs including all relevant action/terminal outcomes. The fine→coarse observation map is source-qualified and separately digest-bound; editing it requires requalification, while independently changing allowed design outcomes may be compared against the same source. No use of source behavior as the definition of what is acceptable.

One tiny native Rust program per facet uses the extracted bodies plus a separately pinned record shape. It independently evaluates all 808×7=5,656 transitions, the actual initial constructor, a 101-increment trace, and enable→remove. Its typed byte stream agrees exactly with the syntax-derived IR interpreter results. No native application compilation. The physical structural input coverage is not proof of app reachability. This enumeration qualifies a finite **one-step relation**, not samples of longer paths. All source/accepted prior hashes, ASTs, derived scope, native stream hashes and generated-code hashes are in results.json.

The actual relation gives 505 canonical physical states, 3,535 design-covered exact edges, all refining. The remaining 303 states/2,121 edges have no coarse input mapping, explicitly UNKNOWN_PRE_MAP. They are not marked successful, and they are not reached from the declared start through design-consistent normal edges.

## 3. Relation recurrence, not a repeated-execution claim

For policy P, let (F_0=I) and

    F_(n+1) = { y : x ∈ F_n, a ∈ A,
                     T(x,a)=Value(y), edge(x,a) satisfies P }.

At each layer separately record source-qualified violation, unknown and permitted terminal edges. Keep one concrete witness word for each retained endpoint; all future admitted actions and observations depend only on the qualified owned record in the frozen source environment, so merging equivalent endpoints is exact for these Markov semantics. The initial and environment closure obligations are part of the same receipt; a different initial set or external update does not share it. For every n induction proves that F_n is exactly the live endpoints of known-good prefixes. If an uncovered or violating edge is first encountered at step j, every length <j remains guaranteed. If a concrete bad edge is first found at k, it gives an upper bound k on the earliest bad length. When there is no earlier unknown, the lower/upper meet and the earliest bad length is exact. An unknown is not itself a violation.

Actual L result:
- **Every** legal word of length ≤100 returns normal owners and satisfies D; exact safe-prefix lower bound **100**.
- The 101-step all-increment word terminates with the actual InvalidRawFoundationDenoiseAmount(101). Earliest bad length exactly **101**. Independent native trace checks the final normal amount100 and this next terminal. Hence no all-normal guarantee beyond100.
- Exact live good frontier counts F0=1, F1=5, F2=10, F100=500. The recurrence examined 176,757 relation row *visits* across 101 depths; it did not execute 7^100 words. No measured app performance benefit claimed.

Independent exact algebra: advancing amount costs exactly a increments from zero; achieving each canonical physical flag mask requires min Boolean action count d(0)=0, d(4)=d(5)=d(6)=1, d(7)=2. Every such minimum word exists, and an initial no-op remove can pad to any later length. Thus

    F_n = { (s,a) : s∈{0,4,5,6,7}, 0≤a≤100, a+d(s)≤n }.

This independently determines every actual frontier set (not just count); all serialized set digests match. Also (a_t≤t) inductively, so there cannot be amount error through step100, and the six Boolean setters preserve C. This is deductive coverage of arbitrary words within the mathematical domain, not sampled sequences or test count as a guarantee.

For D alone, a distinct fixed-point traversal verifies all transitions from the complete reachable region of 505 states: normal exits preserve it, terminal exits are permitted exactly as specified. Therefore D holds for *arbitrary finite words* until a typed terminal. This is an inductive claim with closure, not extrapolating a bounded run. It explicitly does **not** prove L unbounded, and does not assert termination of infinite workflows or fair progress.

## 4. Change-local impact and why endpoint coverage is not behavioral assurance

Private counterfactual source variant: delete just `self.enabled = false;` in `with_present(false)`. The independently compiled source cut and syntax relation agree. The same environment, initial set and coarse design are retained. Exactly 404 of the 5,656 structural source rows change (remove action and pre.enabled=true), 202 of the 3,535 design-covered rows now violate D. All other source/bridge rows remain unchanged. Source qualification must be refreshed; an old receipt is rejected, even though most outcomes still match.

Shortest failing word **enable(true), remove(false)**: original physical final mask0, mutant mask2 (absent but enabled). Native stream corroborates this exact two-step source-level change. L safe prefix decreases 100→1, earliest bad length 101→2. Mutant D cannot close inductively.

Most importantly, **all 102 exact known-good survivor endpoint sets are identical between original and mutant**, including at length100 (500). The same formula still constructs every good endpoint in the mutant using a word never removing when enabled. This does not mean all other words are safe. State coverage, even exact reachable-live-endpoint coverage at every length, cannot by itself quantify universal trace-prefix safety. The edge obligation plus safe/violating/unknown history semantics are necessary. A source change can preserve all good observable end states while invalidating a previously strong guarantee.

A changed independent design declaring the limit rejection to be a no-op is refuted at length101 despite the actual code being unchanged. A separate trusted negative-control adapter explicitly withholds the initial increment edge from its otherwise same finite relation. Up to horizon102 the guaranteed lower bound is 0; the first unknown is length1, the first definite bad witness from a known-good alternative path is length102. No exact earliest bad length can be claimed. No invariant is admitted. This is a deliberately partial control, not a claim about the actual source.

## 5. Operational toolchain and limits

`bounded.py` is a narrow companion for finite deterministic, all-actions-at-each-admitted-state owned steps. It reuses the previous generic Issuer's in-process trusted receipt discipline; it validates source/initial/environment/state/action/edge binding, the complete independent design mapping and allowed transition table, and binds the checked bridge in a separate trusted receipt. A self-resealed modified bridge, wrong source receipt, missing edge, forged projection, changed initialization, terminal-as-no-op relation, source-upgraded scope, omitted outside unknown, changed environment, omitted design row, and unsupported source call are refused. The exact lists of controls are serialized. Serialized hashes alone are not proof or cryptographic authentication; re-run the registered adapter.

This is **not** a full BIL compiler, general nondeterministic relation solver, arbitrary input semantics, a performance benchmark, or app verification. The prior theory route can substitute its broader abstract-relation recurrence only when the corresponding source and environment bridge obligations are actually discharged. The quantified horizon is valuable precisely because the request scope and admission criteria are explicit. A realistic product assurance would still need a separately qualified caller macro, allowed initial set, app/environment behavior, publication/error handling and observer contract. Ordered writes, hidden owner lifetime, async/render/IO paths and true runtime reachability remain unknown.

Replay on the connected Mac with the prior accepted archive and live pinned source:

    python3 -B run.py > /tmp/bounded-evaluability-replay.json
    cmp results.json /tmp/bounded-evaluability-replay.json

All generated source and executable probes are disposable and deleted automatically. No original application files copied to delivery. The delivered JSON records exact declared coverage and proof scopes, never a blanket software-quality score.
