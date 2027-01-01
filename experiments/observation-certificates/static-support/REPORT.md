# SBS eighth round: checked static support before concrete enumeration
Private /tmp, no repo writes or builds. Reproduce `PYTHONHASHSEED=0 python3 check.py > fresh.json; cmp fresh.json results.json`; two run outputs identical. Optional one-run timing output `python3 check.py timings.json > fresh.json` intentionally separate, not deterministic. Uses exact archived Round5/6 source IR, independent Round7 requirement artifact and prior verdicts by SHA. No source translation re-proof in this round. Extra dimensions are synthetic neutral IR, not native-source lowering.

## 1. Symbolic support certificate and theorem
In typed local admitted IR (Boolean param/local values, fresh local returned list, ordered assignment/append, if, product return), compile expressions and assignments to hash-consed SSA expression DAG. Track prestate input symbols, static types, and dependency sets. At branch, evaluate guard and both branches symbolically, join each definitely defined local by ITE(guard, value_yes, value_no); ITE(g,x,x)=x justified by literal identical node ID, no empirical simplification. This preserves control dependencies even when an observable payload does not directly read the guard. Fresh local journal is represented by ordered list/append expression; not external effect. No support for arbitrary effectful calls, alias/dynamic state, or global environment. Unsupported cases UNKNOWN, including durable state and representative budget.

Certificate contains DAG nodes, source/requirement-root mappings, exact syntactic support for each node, seed observed state fields, monotone closure trace. Compute
  K0 = state-observation ∪ supports(enabledness, observed outputs, every guarantee truth).
  K_{i+1} = K_i ∪ ⋃_{k∈K_i} supports(post[k]).
  K stable after at most n coordinate additions.
All guarantees included as monitor labels: even if actual output ignores a bit, specification truth may depend on it. This support union is sufficient, not globally minimal semantic support; syntactic overapprox is safe and may retain unnecessary bits.

Lemma: for every admitted node u, if concrete input assignments agree on supp(u), its evaluated value agrees. Proof by topological induction: input/literal obvious; each typed operator includes all operand dependencies; ITE guard controls choice, equal-arm simplification sound; list/append preserve sequence. Symbolic source execution (separate statement induction) respects current SSA store/order and definite branch joins. Thus s,t equal on K have identical enabledness, observed outputs, guarantee truth and projection of successors on K. Stable q=projection K is exact deterministic observation/monitor congruence over declared full Boolean product. For each retained assignment, choose all omitted coordinates false: exactly 2^|K| representatives, each covers 2^(n−|K|) full states because domain unconstrained product; agreement follows lemma, not testing. Check proof/refutation only on exact representatives; refutation includes concrete completion. Nonempty enabled domain required. Repeated action uses projected returned state as next input and fresh journal; closure supports arbitrary finite continuations. A real reachability/invariant-restricted domain would need feasible representative/coverage proof, not this unconstrained product argument.

Separate checker validates topological typed DAG node rule and support, reconstructs exact symbolic source/requirement equations via AST-independent typed IR walk and node lookup (does not call producer), checks every monotone closure pass and final subset obligations, exact representative cover and representative outputs using independent direct interpreter. No initial concrete full-domain enumeration in producer/checker, unlike Round7 quotient after full relation build. Direct enumeration below is only benchmark/corroborating comparison. No external operation granted no-op or fabricated typed support.

## 2. Exact earlier pipeline agreement
All 15 original and wrong-guard Python/JS/C R1/R2/R3 source-IR query combinations match Round7 statuses and class counts. Original R1 support {draft}, 2 reps; R2 {draft,dirty}, 4; R3 {draft,dirty,parity}, 8. Wrong guard R2 support dirty still required by **guarantee truth**, despite actual mutant journal depending only on draft. Refutation concrete completion includes every input bit, e.g. mutant (draft=true,dirty=false,parity=false) unexpectedly returns [true] instead of [].
Successor closure example: synthetic seed {draft}, query observes only current draft and OK return; post.draft reads pad0, post.pad0 reads pad1, pad1 toggles. Closure trace {draft}→{draft,pad0}→{draft,pad0,pad1}. 8 reps cover all 32 states, independently full direct comparison passed. One-step dependency selection alone misses future behavior. Guard-only padding example: pad0 mutated to control append, no direct payload read of pad0; support retains draft,dirty,pad0 (3 of 4), proves concrete refutation (pad0 true, dirty false, draft false). Control guards cannot be discarded as unused data.
Four false support certificates rejected: omit dirty and claim 2 reps; erase dirty from DAG journal support; missing representative; forged source root mapping. Concrete counterexample to claimed draft-only support: (draft=false,dirty=false,parity=false) versus same draft/parity dirty=true, outputs journal []/[false]. Unsupported call, unavailable durable_receipt, and >12 retained-bit budget return UNKNOWN.

## 3. Scalable synthetic independent-toggle family
Append n−3 independent hidden Boolean state fields, each toggles and is returned but not requested by R2. Every field remains actual IR local and output, not dropped by assumed source relevance. Source attestation applies to original three fields only; added synthetic IR has explicit marker. Same requirement, exact same domain/transition in direct and compressed comparisons.

| n bits | full 2^n | representatives checked | DAG nodes | direct states actually replayed |
| 3 | 8 | 4 | 16 | 8 |
| 7 | 128 | 4 | 24 | 128 |
| 11 | 2,048 | 4 | 32 | 2,048 |
| 15 | 32,768 | 4 | 40 | 32,768 |
| 23 | 8,388,608 | 4 | 56 | not run |
All direct row comparisons passed for actual tested sizes; n=23 proof is symbolic coverage, not enumeration. For each size symbolic representative output evaluation touches 52 memoized node visits total. Checker additionally scans all DAG/source equations and direct-replays 4 representatives. At n=15 direct replay counts 1,425,408 expression, 573,440 statement, 606,208 requirement-evaluation visits; representative checker direct replay counts 174/70/74 respectively. These are operation categories, not equivalent unit costs across algorithm types. DAG/key construction, dependency union, and certificate validation also cost work.

One-run timing (ms) measured on user's Mac, in separate timings.json, no repeated-statistical significance:
| n | symbolic produce | independent checker | direct full replay |
| 3 | 0.171 | 0.227 | 0.079 |
| 7 | 0.225 | 0.309 | 1.600 |
| 11 | 0.273 | 0.387 | 34.385 |
| 15 | 0.349 | 0.471 | 646.143 |
| 23 | 0.509 | 0.648 | not run |
Includes tiny IR symbolic build/requirement/support/rows and checker; not actual source extraction, app runtime, process I/O, or full SMT proof. For n=3 direct is cheaper; independent padding deliberately favorable to static slicing, not representative real-coupled programs. This is a concrete structural savings certificate and same-domain direct enumeration result on a synthetic family. No generalized speedup or claim of advantage over competitive direct SMT/BV (which may remove dead variables itself). Future use Phase15 Wave real guard or actual app source after certified support/noninterference, direct SMT comparison under same domain/contract and proof check. Distinct source semantics, query proof, and hardware/runtime metrics.
