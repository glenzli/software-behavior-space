# Quantified compositional evaluability: distinct attempted words, witness bounds, completion, and incremental replay

Ninth Astra theory experiment. Rather than count tests or turn the amount of known evidence into a single quality score, fix an explicit scenario and action language, classify its members by proof polarity, and give exact finite quantities on that language. The goal is to distinguish computable guaranteed prefix regions from genuine lower bad witnesses, unresolved behavior, and missing completion evidence. The source components are pinned Paint and Storybook behavior slices already accepted in SBS. New action schedules, unqualified writer boundaries, and hypothetical evidence changes are declared model experiments only. No actual product run, code change, Lean, network, or Git work is performed.

## 1. The quantity being evaluated

For each component j let X_j^- and X_j^+ be qualified lower and upper finite semantic representations. The real admitted behavior is bounded from below and above by these relations (upper may be a coarser quotient). A representation must map each supplied real scenario into the corresponding sets of admitted initial states. Lower paths witness actual behavior only when their joined endpoints, effects, and composition/frame conditions are source-qualified. Upper paths are possibilities, not necessarily actual runs. The alphabet A_j consists of **identified local action kinds**, not graph edge IDs or hidden nondeterministic output alternatives. The global alphabet is their disjoint tagged union plus one idle action. A certified independence/frame condition means a tagged action changes only its declared component and other components stay fixed. No hidden cross-module writes, unmodeled alias, or scheduler coupling may be assumed absent without this certificate.

Fix a separately enumerated scenario domain (Cartesian product of the local scenario IDs), a counter scheduler, and horizon N. The evaluated population U_N is every such scenario tuple and every **attempted** word of length N admitted by the counter scheduler. A word remains an attempted word even if some prefix lacks an executable continuation. This definition does not silently condition on successful execution or choose a probability distribution. We can count exactly U_N and every length separately, and sum to ≤N where desired.

For each scenario and word w, let P⁺(w) mean some admitted upper trajectory of a prefix of w visits a violating state, and P⁻(w) the corresponding qualified lower existence. These are existential paths and prefixes, including the empty prefix. In the same admitted semantics P⁻⊆P_actual⊆P⁺. Define the disjoint partition

- certified-prefix-safe: ¬P⁺;
- known-lower-bad-prefix: P⁻;
- unknown-prefix: P⁺∧¬P⁻.

The first is a universal statement about all admitted concrete executable prefixes, not a promise that a program completes. The second is a decisive refutation of universal safety for a scenario/word, not a claim all nondeterministic executions fail. The third is an explicit gap, not a failure or a success. If the upper/lower coverage changes with a different requirement or actual source, the population and evidence must be rebound; no monotonicity claim crosses an arbitrary semantic change.

For full *complete* trajectories under w define F⁺,F⁻ (some complete trajectory exists) and B⁺,B⁻ (some complete trajectory exists and visits bad). Separately record U⁺: there is no completely safe upper trajectory. Then F⁻∧U⁺ is an unavoidable-bad **complete** word, not necessarily eventual bad if noncompletion is permitted. This condition includes a lower completion witness to exclude vacuous certainty. Each certified-prefix-safe word is further categorized as lower-complete, upper-complete-only, or no possible complete trajectory. These counts prevent removal of hard actions from artificially producing a high apparent success score.

The earliest upper witness length d⁺ is the smallest prefix length where P⁺ holds in the declared scheduler/domain. The earliest lower witness d⁻ gives d⁺≤d_actual≤d⁻ (with absent witnesses treated as no established finite bound). The guaranteed radius of prefix safety is at least d⁺−1; d⁺=0 denies even the initial guarantee. If no upper bad appears in the finite search, its certified horizon is N unless a reachable monitor fixed point also proves all finite prefixes in that same model. A lower witness is independently replayed to joined lower source-state identifiers. An upper witness in a coarse quotient is still only a joined path of that quotient.

## 2. Exact finite monitors and factorized word accounting

For one polarity and local attempted prefix v, maintain three sets:

- T(v): endpoints of any complete local trajectory under v;
- V(v): endpoints of complete trajectories under v that have visited bad;
- G(v): endpoints of complete trajectories under v that have remained safe.

These are sets of endpoints, not counts. V and G can intersect: nondeterministic paths of both kinds can end at the same state. Consequently taking T minus V to represent safe paths is incorrect. The correct identities and update, with R_a the transition relation for the next action a and B the bad set, are

T = V ∪ G;
T' = R_a[T];
V' = R_a[V] ∪ (T'∩B);
G' = R_a[G]∖B.

Initialize from the scenario roots, marking initial violations. These identities follow by dividing full paths according to whether they had previously visited bad; one final edge extends each such path. Maintain separate triples for the two polarities.

For a globally tagged word prefix w, local projections w_j retain just component j's actions; idle retains none. Under independent interleaving, every choice of one local complete trajectory for each projection can be interleaved in exactly the global prescribed order (their endpoints on other components are fixed during each moving action). Thus a global complete trajectory through the given prefix exists iff all T_j are nonempty. A complete trajectory with a bad visit exists iff all T_j are nonempty and some V_j is nonempty, because the global bad predicate is the union of local bad regions in this experiment. A complete safe trajectory exists iff all G_j are nonempty. Separate coupling predicates would require their own qualified joint module, as in the eighth experiment.

The sticky bad-prefix Boolean for each polarity ORs the previous value with the above global complete-bad condition at every prefix. This distinction is crucial: if a local lower bad path occurs *after* an unqualified external action has made another component's lower trajectory nonexistent, there is no joined global lower witness for that ordering. Simply multiplying local lower-risk languages or independently counting local bad words and calling the result a known global failure would overstate the evidence. Conversely when a joined global lower witness occurred before the unavailable action, later loss of completion must not erase that prefix witness. This answers the user's concern about conditional composition and unknown edges.

Use deterministic dynamic programming on the product of the two local monitor triples, per-component scheduler counters, and sticky lower/upper flags. For each depth, each attempted word and initial scenario maps to exactly one monitor state. Group initial scenarios by identical monitor tuples with exact integer multiplicity, then extend each grouped state once per distinct admitted tagged action, adding its exact weight. Induction on word length gives exact counts, since distinct attempted words or initial scenario IDs are distinct population elements and each has a unique previous prefix and final action. The computation counts *words*, not how many nondeterministic paths each word might produce. Idle self-loops make the reachable monitor state support at a depth monotonically increase: if the support is identical at consecutive depths, it is closed under all scheduler transitions, proving the complete finite-prefix classification of reachability on this declared model. Counts of words can still grow with depth even after reachability saturates.

### Exact language-preserving compression before counting

For each polarity, a finite labelled graph can be quotiented by a partition that is uniform in bad color and in the set of successor **blocks** for every state and identified action a. Every concrete path projects; conversely for any abstract path and any representative of its starting block, each required successor block is available under the same a from that representative, so by induction the abstract path lifts. Bad color is preserved along every lifted path. Hence the existence of any full trajectory, full bad trajectory, full safe trajectory, and prefix bad trajectory is exactly preserved for every word and scenario after mapping scenario roots. This is labelled strong bisimulation; it is not just matching the current observations. The checker independently verifies successor-block equality and property color on every raw state/action pair.

In this experiment the lower input is the concrete source-derived graph and the upper input may already be a coarse sound abstraction; the exact language quotient compresses each of *those graphs* without adding imprecision. It does not make an already imprecise upper model exact to the real source. Duplicate edge records and distinct branches to the same successor block are intentionally collapsed for language existence; this quotient does not preserve path multiplicity. To count actual identified trajectories one would need edge multiplicity-aware transition counts (and an appropriate equitable quotient), not this word-counting algorithm. For deterministic source words in the known closed fixture there is one actual model trajectory, so word counts and model-trajectory counts coincide there.

Complexity is proportional to the reachable deterministic-monitor product times the admitted alphabet and horizon, plus indexing and partition refinement. A monitor can have exponentially many states in the original relation dimension, and its module product can likewise grow; no universal polynomial bound or app speedup follows. The certified gains below concern actual structural work on these fixed declared fixtures, with separate grounding, compilation, checking and subsequent replay measurements.

## 3. Source-bound quantitative examples

### Source qualification and population

Paint is the earlier frozen 336-row source-cut relation (24 compatible, 312 incompatible): immutable captured move and same-cut suffix, ordinary unique IDs, no unmodeled callback or reentry. The source-derived declared correct policy chooses an allowed action by the independent preserve-and-serve predicate; the alternative always-apply policy is a **controlled wrong driver**, not a newly detected current app bug. The driver has 1,680 states and 1,008 edge records. Each scenario root is counted separately, including roots with equivalent language monitors. The first local step chooses; the second executes its admitted suffix, with deterministic outcome in this fixture.

The other component reuses the prior source-certified guarded Storybook native deferral frame: matched workspace, same fixed owner, plain date revisions, publishing held, known d3/d4 update chooses the max revision while preserving native reference and guard. Three abstract deferred states d0,d3,d4. This is a declared repeatable composition only under those source conditions. An external writer x is an explicitly unqualified action, whose upper relation may move to any represented state including a bad guard/reference state, while its lower relation has no qualifying edge. It is **not** an observed product event. The product assumes this hypothetical writer is confined to that component; if its footprint could affect Paint, the independence premise fails and the tool rejects this modular count rather than claim a frame.

At most two Paint steps are admitted per word, and one idle plus either two known Storybook action kinds (closed) or those two plus x (uncertain boundary) are admitted; Storybook/idle may occur arbitrarily often. For n exact global steps define
A_n(q)=Σ_{k=0}^{min(2,n)} binom(n,k) q^{n-k}.
Then |U_n|=336 A_n(3) (closed) or 336 A_n(4) (x admitted), independently of success probability. All cases compare the same population when their alphabet/admission rules are identical.

### Coarse versus sufficient Paint observations

With the coarse phase/action/terminal-property monitor, the upper graph allows joining a selected suffix to the wrong frozen row. For n≥2, all words with two Paint steps have an upper bad possibility, although the true fixed-cut driver has no lower violating path. Thus safe=336[A_n(3)−binom(n,2)3^{n−2}], unknown=336 binom(n,2)3^{n−2}, known bad=0. At n=20, exactly:
- 8,981,956,616,976 safe attempted words;
- 24,732,924,017,760 unknown;
- zero lower bad;
- total 33,714,880,634,736.

The earliest upper bad route has length2; the raw upper quotient witness explicitly shows the bad suffix join. Certified prefix radius is 1 while no lower bad is established. Adding the prior sufficient compatibility observation refines the upper quotient: every refined edge, initial block and bad block is checked to project into the coarse upper quotient. At n=20 all 33,714,880,634,736 words become certified safe and lower-complete; at n=100 the exact total and certified count are 101187160910440176690374632373663018197240982439588336. The reachable monitor support closes at depth2, establishing all finite prefixes in the declared capped closed model, not unbounded behavior of either application.

### Unknown external writer versus a known wrong local driver

With corrected Paint and x admitted, every word containing x may have an upper bad prefix; none has a qualified lower bad prefix. The x-free words are all certified safe. The earliest possible upper bad is 1 (the unknown writer), so only the empty prefix is guaranteed over the entire admitted universe; on the x-free region every word is safe. This is a meaningful conditional region, not a scalar severity judgment.

Use the controlled stale always-apply Paint policy and x admitted. A true joined lower bad prefix requires two Paint actions on an incompatible root **before the first x**. For k=2 Paint steps, let j be the position of the second, 2≤j≤n. There are j−1 positions for the first, 3^(j−2) words for non-Paint actions preceding the second (x disallowed there for a lower joined witness), and 4^(n−j) choices thereafter. Hence known-lower-bad-prefix count is exactly
312 Σ_{j=2}^n (j−1) 3^(j−2) 4^(n−j).
The count of lower-complete-bad words instead is 312 binom(n,2) 3^(n−2). These differ because an external action after a witnessed bad prefix can erase known completion but not the witness.

At n=20 the exact population 6,603,666,836,422,656 is partitioned into:
- 10,748,594,046,816 certified-prefix-safe;
- 334,707,239,578,920 known lower bad prefixes;
- 6,258,211,002,796,920 unknown prefixes.

Only 22,966,286,587,920 words have a known **complete** bad trajectory. In this source-qualified deterministic subset, those are also unavoidable-complete bad. Earliest upper bad is1 (x upper-only), earliest known lower bad is2 (apply-old composed on frozen incompatible input paint-000; raw joined source-derived path replayed). This distinguishes genuine lower failure of the controlled wrong policy from upper uncertainty at the external boundary. The displayed large integer counts are populations of scenario/attempted words, not test runs or probabilities.

### Hypothetical evidence improvement: upper contraction and lower expansion

On the same stale/unknown alphabet and scenario universe, first suppose a new independently supplied qualification shows x is an identity upper effect in the tracked observation model, but no lower completion is yet established. This **synthetic evidence update** is checked to contract upper states/edges/bad region while preserving known lower relation. Then suppose exact lower identity qualification becomes available, expanding the lower relation. Neither update is a factual claim about an installed Storybook writer.

At n=20 after upper contraction:
- safe 2,529,976,255,512,576 (of these, 2,519,227,661,465,760 have only upper full-completion evidence);
- known lower bad unchanged 334,707,239,578,920;
- unknown 3,738,983,341,331,160.

After lower expansion:
- same safe count 2,529,976,255,512,576, now lower-complete;
- known lower bad 4,073,690,580,910,080;
- unknown zero.

Upper potential bad now first occurs at2 (controlled stale policy), thus guaranteed universal prefix radius1. The uncertainty shrinks in two different ways; the lower expansion is not a claim that a bug was introduced, but that more existing bad-prefix outcomes can be established under the declared new evidence. For fixed population, if an upper refinement removes possibilities (or has a property-reflecting simulation into the previous bound) and the lower witnesses are retained/expanded, the safe set and lower-bad set can only grow and unknown shrinks. This follows by inclusion of upper/lower bad-prefix languages, not by an assumed numerical trend. The checker verifies all 303 per-depth comparison counts in three refinements as independent finite consequences.

## 4. Probability and path multiplicity are separate questions

A controlled nondeterministic one-word example has nine identified outgoing trajectory records under the same command a: eight safe, one bad. It counts **one** attempted command word, and this word has a known lower bad trajectory, but not all upper complete trajectories are bad. Failure probability is wholly unidentified without a branch selection law; a zero or arbitrarily small mass on the bad branch is possible even though it is a decisive counterexample to universal safety. Calling the ratio 1/9 a failure probability assumes a uniform distribution on the records, which is not justified and can be altered merely by splitting a safe outcome into more equivalent records.

Given an explicitly supplied probability measure μ on scenario/word pairs and an actual complete-run mechanism almost surely producing an admitted complete trajectory for each sampled pair, the probability of some bad state during the run lies between μ(F⁻∧U⁺) and μ(B⁺). The lower bound uses **all** possible upper complete trajectories bad plus established lower completion, not one bad lower witness. The upper bound follows from any actual bad run giving an upper bad trajectory. Without the almost-sure completion mechanism, completion is a separate random event and conditioning changes the denominator; these bounds must not be applied to an unspecified conditional distribution. On an exact deterministic model under an explicitly prescribed uniform word measure, an exact bad word fraction could be a probability for that *constructed experiment*, not evidence of field frequency. No such measure is supplied here, and no probability is estimated.

## 5. Does the work actually reduce computation? What is and is not reused

The finite source qualification itself remains a cost: this experiment reads the previously validated Paint source summaries and Storybook frame evidence, not a shortcut that proves whole-app correctness without modeling. The 1,680-state Paint source graph required 5,040 row-signature checks for labelled lower bisimulation (3 rounds), and the refined upper graph required 30. Its exact language quotient has 5 states in the correct driver or 6 in the controlled stale variant; the known Storybook d0/d3/d4 graph reduces to 1 language state. The uncertain Storybook upper graph reduces to 2. The source-model counts, compile row work, transition cache work and deterministic-monitor DP counts are all recorded separately.

At N=5 on a four-root source subset, independent raw enumeration of the stale/unknown scenario processed 14,828 scenario-prefix words and 45,656 raw product state/action expansions, against 77 compressed monitor-state layers and 270 monitor transitions, of which only 26 outgoing local rows were recomputed. This is a direct exact same-scope oracle, not extrapolated application throughput; also count the initial graph indexing/refinement work above, and the operations have different unit costs. For the closed corrected N=5 fixture, raw 4,980 scenario-prefix words and 7,336 product state/action expansions compare with 15 monitor-state layers and 45 monitor transitions. These tiny fixtures need not beat direct enumeration on wall-clock after setup. Where the number of words grows, the separation matters: on the full N=100 stale/unknown example the exact population is

181079420455368578189721540337556249027816966557407793438770855936

while the monitor product has peak 20 states, closure depth4, 9,010 DP transitions and 26 outgoing row recomputations (local memo misses23). No raw N=100 word enumeration was attempted. On the corrected closed N100 example peak3, 1,090 DP transitions and 8 local outgoing row recomputations after compilation. These are precise structural counts, not a claimed 10^60× runtime speedup. The same-language exact monitor may still blow up on a large nondeterministic cross-interface system; that is an honest boundary of this method.

Two levels of incremental replay are implemented:

1. Reuse a previously verified local language quotient when the full raw declaration (source-bound scope, graph, bad colors, scenario mapping) retains the same digest. If a component changes, recompile it. When only the Storybook writer qualification changes, the complete Paint quotient can be reused (5,070 previously checked row signatures for the stale graph); no old whole-product safety aggregate is assumed. The cache for one deterministic local transition is keyed by polarity, module, monitor triple and action. For an identical automaton binding, its result can be reused without any row check. Under a new binding, verify exact outgoing rows of all relevant representatives for that action and bad colors of their targets; these dependencies determine the update formula, so identical values imply identical result, even if untouched rows elsewhere changed. Invalid dependency keys are recomputed. The scheduler's weighted histogram itself is recomputed if a component changes.
2. Extend an internal validated histogram checkpoint only if the entire compiled model, scenario mapping, and scheduler caps hash to the identical binding. Retain its exact reachable monitor-state weights and cached transitions at N; continue to larger depth. A changed scheduler cap is rejected. A binding alone cannot establish validity of an arbitrary externally supplied checkpoint, so the tool only resumes its already verified in-memory result and independently compares with a cold replay.

Observed replay counters, verified byte-for-byte against cold computation: coarse→refined Paint, outgoing local recomputation 8 cold→2 (two changed dependency keys); stale unknown→upper writer-frame, 14→1 plus three row signatures checked; stale upper→exact frame, 14→1. Rebuilding old graph sources may still be required for qualification, and these are not whole-program rebuild metrics. On unchanged corrected closed model, extend horizon100→120 from verified checkpoint: cold 1,310 DP transitions vs 220 new transitions, zero outgoing row recomp or signature rechecks vs 8 cold, same exact histograms and proof status. The dependency cache and checkpoint cannot be carried through an unqualified effect/alias boundary; the global independence/reflective contract must also be preserved.

## 6. Verification and source boundary

Replay includes seven main full-source-bound case families at horizons0…100 (707 analytic integer count checks); five restricted source raw **product-path/word** enumeration oracles at N=5; 80 seeded partial/nondeterministic independent products with 20,140 enumerated scenario-prefix words and no language compression; five cold-vs-incremental replays; 303 refinement monotonicity checks; three negative controls (bad-color merge, unqualified cross-component frame, scheduler checkpoint mismatch). The nondeterministic path-vs-word demo is independently replayed as well. The earliest upper and lower word witnesses in each main case are reconstructed in the raw polarity graph, not taken on trust from the compressed count.

The composition predecessor manifest digest 7d33e1c7dbce110229f38c255674f398d790c3d3bc26d4e8dd2ecb9c3f5c8ef4 is verified in full before importing; it binds the prior sufficient-region, Paint and Storybook source checks. The output includes raw component bindings, every raw-to-language quotient map and exact quotient edges, all scenario projections, separate compilation and checking statistics, exact integer layer histograms, witnesses, and replay evidence.

Replay: shasum -a 256 -c SHA256SUMS then python3 -B run.py --verify . . Results must regenerate byte-for-byte. All source code/fixtures are private/read-only except this frozen experiment directory. The mathematical proof is explicit with independently executable finite validation, not Lean-kernel formalization, automatic real source extraction, production assurance or a substitute for a required external effect/frame proof.
