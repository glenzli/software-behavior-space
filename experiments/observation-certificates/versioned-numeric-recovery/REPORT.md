# Version-qualified numeric recovery: shrinking rebase support and exact historical safety radii

## Scope

Theory22 extends Theory21's discrete-identity / approximate-numeric seam to sequences of recovery, retry, reload and history operations. Two source-qualified app paths: Storybook TypeScript three-way external reconciliation and guarded Rust publication; Wave QML single-source draft lifecycle and guarded C++/Rust acknowledgement/publication. Fourteen source files, exact snippets and hashes in sources.json. Previous numeric-seams manifest d44e8c53abc7b432815a17a28d45242c08e2f1e52dbed5722b4b07b18db5310b verified each replay. Node runs isolated source functions after signature erasure under fixed-record/single-gain projections and controlled read/commit/ack/reload adapters. No actual GUI, Qt, Rust, DB, media, user data, filesystem project state, network, Git or compilers. Rust guard/storage predicates statically read, not executed. Universal results are mathematical implications of qualified transition contracts, not whole-product claims.

## 1. Identity, numeric effect, and availability are different obligations

For generation (owner, epoch, revision, payload), captured request and current state authorization A is an exact relation. Revision comparison suffices for strict freshness iff on the admitted comparison pairs the accepted token/owner equality implies required generation/epoch identity. For extensional operation-relative assurance, weakest condition instead requires every accepted pair be admissible for that operation: both authorization and effect/frame claims hold. This is a separation condition on compared pairs, not a demand for globally unique IDs across every historical state. It does not authorize bypassing application checks. With unknown future pairs, exclude them by proven domain restriction or retain UNKNOWN. Numeric proximity cannot establish identity, and exact revision does not prove numerical correctness, no-op or future retention after another write.

An inductive certificate over a lifecycle must check correct initial relation and each permitted transition, including failures, retries, adoptions and restores, at its specified linearization/readout seam. A rejected stale write may preserve authoritative durable safety but not valid displayed draft or eventual completion; those require separate predicates. UNKNOWN is not a witnessed failure. A successful read/ack is not a guarantee of future current state.

## 2. Repeated-rebase closed-form theorem

For a fixed finite product of numeric leaves, with exact stored equality (finite binary64 excluding distinct signed zeros, or exact rational abstraction), let B be last observed authoritative baseline, L local candidate, E a newer authoritative observation. Ordinary scalar leaf merge is

    M(B,L,E)_i = L_i if L_i != B_i; E_i otherwise,
    conflict_i = (L_i != B_i) and (E_i != B_i) and (L_i != E_i).

This is the actual Storybook reconcileExternalProject recursive merge for stable materialized page/region IDs and record shape, no special script/order/structure branches taken, other fields fixed, no later transform modifies numeric leaves. Conflict refers only to selected leaves. Let E_1,...,E_t be accepted successive observations, B_j=E_j, L_j=M(B_{j−1},L_{j−1},E_j), W_j={i:L_j,i != B_j,i}; no intervening local edit. Then

    W_t = {i in W_0 : E_j,i != L_0,i for every 1<=j<=t},
    L_t,i = L_0,i if i∈W_t; E_t,i otherwise     (t≥1).

Proof: if i∉W_{j−1}, local equals baseline, incoming is selected and equals new baseline. If i∈W_{j−1}, L_j retains local authored value and stays pending exactly if incoming differs from it. Induction gives both statements. Pending support decreases by intersection; output is original local coordinate or latest external value. Example B=.25,L=.5; external sequence .5,.75 ⇒ merged .5,.75, not perpetually sticky .5. Equal value consumes pending difference; user intent beyond that condition is not encoded.

For known feasible joint (W,E_t) relation the exact robust bound for a·L_t≤c is

    sup_{admitted (W,E_t)} [Σ_{i∈W} a_i L_0,i + Σ_{i∉W} a_i E_t,i] ≤ c.

This is necessary and sufficient in the declared relation, i.e. weakest numerical condition for this bound (exact preimage). When W known and independent intervals exact, select upper endpoints for positive coefficients and lower for negative; with correlations this only yields a sufficient bound. Require over union of feasible seams for prefix guarantee. Unneeded pending numeric caps need not be observed if only magnitude matters, unless future support depends on their hitting authored values. Relative to original local state,

    ||L_t−L_0||∞ = max_{i∉W_t}|E_t,i−L_0,i|,

with empty max=0. Therefore global external anchor bound δ gives same error for any number of retries, no accumulation from merge itself. If only consecutive external increments b_j are bounded, triangle yields Σb_j plus initial offset; anchor-wide bound is different. New local edits, deletion/lifetimes, changed schema and text layout require requalification. Use actual stored equality, not tolerance as a transitive relation; use rounded predicate for machine threshold or a proven margin.

Geometry example: B=(x,w)=(.25,.25), local x=.5 preserving width. External x=.25,w=.375 → merged(.5,.375) valid. External x=.25,w=.625 → merged(.5,.625), sum1.125, despite both branches valid and no selected scalar conflict. Weakest width bound here w≤.5 for strict geometry. x+w≤1 is not Cartesian under independent coordinate merge. Exact revision CAS and no field conflict therefore do not guarantee relational numeric invariant. A proposed atomic region merge or normalization contract would need separate frame/intent qualification; not the current code.

15 legal points on normalized tenths (integer units0..10, step2, width≥1) give3375 triples;238 invalid hybrids,70 with no scalar conflict. Node actual record merge agrees independent tuple oracle all3375 (scaling irrelevant to equality). 9375 successive steps on smaller5-point domain: formula agrees all,2710 removed-coordinate occurrences. For n fields and T observed steps, O(nT) update, O(n) state rather than expanding possible histories. Exact unknown-world frontier may still be exponential across correlated masks/constraints. Counts are declared-grid structure, not incidence or production probability.

## 3. Storybook source retry and durable-vs-draft guarantees

nativeSync.ts verifies active project/workspace, defers newest native snapshot during publication, checks actual write result rather than trusting timestamp alone, and rejects earlier/equal observed native revisions. Clean published cache reads native state to detect missed changes. The in-flight read rejects obsolete nativeState object reference or earlier revision. Same revision skips reconciliation, qualified by source comment that native content mutations advance revision. Local write invokes expected.last_modified/workspace guard, retries only STALE_PROJECT_STATE/PROJECT_CONFLICT, with fresh baseline and at most three loop iterations. Other errors propagate. Actual write success required to advance acknowledgement; no forced write. Three iterations bound attempts, not eventual progress or global future latest. It also does not generally prove at most one successful write, because written branch can continue when observed baseline moved.

Local updateProjectState freshens changed editable content token; undo/redo replaces historical token with fresh current-based revision (Theory21 canonical date/clock range needed). Native save_frontend_state checks exact expected string (if supplied) under operation lock, rejects strictly earlier parsed incoming timestamp, not necessarily equal; then save_revision validates compositions before serialization/temporary rename. Native next_revision computes now or previous+1ms for qualified valid dates. Loader validates too. validate_page_compositions invokes image.rect.edited(default), which requires finite values, x,y≥0,w,h≥.01, rounded sums≤1.000000001. Validator discards normalized returned rectangle, so strict mathematical x+w≤1 is a different claim. No runtime storage rollback, cross-owner serialization or universal revision monotonicity proved.

Node runs actual synchronizeProject and reconcileNativeSnapshot control flow; fixed record adapter uses identity migration, ordinary leaf merge, synthetic invoke implementing relevant statically visible native guards. Other native validation/availability conditions fixed. Four scenarios:
1. Safe rebase: stale first CAS, read(.25,.375), retry correct baseline succeeds (.5,.375), 2 writes+1 read.
2. Invalid hybrid: stale first CAS, read(.25,.625), merge(.5,.625), fresh CAS but geometry validation rejects INVALID_REGION_RECT; authoritative state remains(.25,.625), frontend candidate remains overbound in fixture. Native static guard supports that exact dyadic rejection; no real app reachability or runtime claim. Fresh token alone cannot repair numerical coupling.
3. Continual synthetic writer: three attempts stale, three reads, loop throws STALE_PROJECT_STATE. Availability requires qualified quiescence/scheduling and native success; no guarantee from bounded retries.
4. Synthetic same-token different relevant content: clean frontend returns cached(.25,.25) after read, actual fixture(.125,.25). This violates source-mentioned content/revision consistency, not a demonstrated production path. The exact native expected-token check and non-strict incoming timestamp guard alone don't establish every producer's monotonic identity. Need owner/epoch, equal token⇒relevant payload equality, newer ordering on changed content, canonical time and producer/lifetime qualification. Optional JSON fields can need a separate migration-equivalence contract.

These controlled invocations execute extracted JS, not Tauri/Rust/real storage. Distinguish model guard, static source and observed controlled behavior.

## 4. Exact history radius and anchor transport

Let fixed history h_0,...,h_{n−1}, current index i, allowed undo/redo steps move one adjacent position (endpoints blocked). No edit, truncation, external update or reset in declared language. All words of length≤H reach exactly indices [max(0,i−H),min(n−1,i+H)]∩Z. Necessity by step bound; sufficiency by monotone path. For scalar q, anchor g, tolerance ε, robust guarantee iff each accessible q(h_j)∈[g−ε,g+ε]. Worst error max(|min q−g|,|max q−g|). First violation distance

    d = min{|j−i| : |q(h_j)−g|>ε}, min empty=∞.

Safe prefix H<d, finite witness monotone undo/redo at d; d=0 means initial violation. Missing history/restore qualification requires dual upper/lower reachability, not exact index result. O(n) scan for earliest witness, range min/max segment tree O(log n) per query for fixed history after preprocessing, avoiding 2^H word enumeration. h=[−200,−300,−600,−650] cB,i=3,g=−650,ε=100: H1 safe, step2 reaches−300 (error350). Actual fixture h=[−200,−600],i=1,g=−600,ε=100: first undo error400; ε400 safe indefinitely in fixed two-state action language. 18036 exact queries vs independent explicit index BFS. No waveform-quality claim.

For paired reference history h*_j with e_j=|q(h_j)−q(h*_j)|, restore carries historical e_j rather than accumulating current error. When changing anchor to current requirement g,

    |q(h_j)−g| ≤ e_j+|q(h*_j)−g|.

Uniform historical envelope suffices; small current e_i alone insufficient. If g independently uncertain in [a,b], exact robust maximum over accessible history is max(max(|q−a|,|q−b|)); preserve correlated feasible pairs otherwise. Successful reload to qualified current g replaces history singleton, resets error relative to **new** anchor, not older absolute promise. Inductively preserve certificate by checking every appended history item, retaining it under copy/truncation, and keeping historical numeric anchor separate from current authorization generation. Any newly admitted edit or external transition needs separate preservation contract; don't assert history radius across it automatically.

## 5. Wave actual source lifecycle

Scope single-source non-project-clip, fixed source identity/path/duration, all other comparison/write fields fixed, integer gain and qualified transport. Source sameSnapshot compares exact Number(gainCentibels), but other fields through their own expressions; not a universal graph equality (it does not explicitly compare spectralRepair). Full Qt bindings, signal ordering and real native state are untested. Fixture executes lifecycle bodies with projected sameSnapshot/applySnapshot/assetSnapshot, derived-property semantics and explicit publishing/ack/conflict events; no full graph signal.

- resetFromAsset updates base revision, clears conflict, applies persisted gain, sets saved singleton history and clears gesture. Source reloadSavedSource first checks latest availability; missing/absent returns before reset. On success it signals sourceRevisionReloaded(latest) then resets. Need correct binding to latest at reset; fixture supplies synchronously. Absent/missing reload preserves numeric draft/history/conflict in projected body.
- setGain clamps integer absolute gain and pushes history (unless gesture/restoring), gesture begin/end coalesces, cancel returns its snapshot. Undo/redo and revert apply historical numerical snapshot without restoring baseAdjustmentRevision. Thus current authorization may request older values intentionally; it does not certify a latest-relative numerical bound.
- acknowledgement only while publishing; workspace handler checks selected single-source asset ID. C++ if-current native success emits assetAdjustmentSaved then assetsChanged, Rust checks and appends in transaction. markSourceSaved requires publishing, no revisionConflict and sameSnapshot with observed asset; numeric equality alone is no acknowledgement. A matched actual receipt, selected source/identity, exact wire and current snapshot relation are necessary for strong seam claim; not proving actual Qt delivery.
- independent editing uses retainHistoryOnSave, keeps history; library mode resets to singleton. synchronizeAsset preserves dirty/publishing/conflicted same-source draft; clean equal retained snapshot may update base. Key includes asset id/path/duration/revision, same key returns without refresh. Same-token changed payload, loss of exact transported revision (Theory21) or lifetime alias require explicit domain proof. No real alias/DB reachability claimed.

Source fixtures: rev1 gain−200, edit−600, own ack rev2 and observed−600 marks saved. Retained-history undo restores−200 while base remains2; new qualified save under base2 may publish old value as rev3 (correct authorization, different numeric lifetime). No-retain undo blocked. Newer rev3 gain−900 arriving during rev2 publication causes markSourceSaved to decline, dirty/conflict retained; explicit reset adopts−900 singleton. Equal external gain without own ack remains dirty. Failed/missing reload preserves draft, successful qualified reload clears. Deliberately inadmissible same-revision content change after mark observes asset−900 but draft−600 and no key change; controlled violation of separation premise, not demonstrated actual incident. Same issue as Storybook equality assumption.

Independent Python integer state oracle agrees on every state in final320 sequences (both policies and300 deterministic randomized short sequences) replaying actual isolated QML functions; exact counts in results.json. Includes actual reload function body under synthetic list/read/binding/player/notice adapter. No GUI, native save, real Qt/Rust/DB/FFI, production or user data used.

## 6. Evaluation and targeted probe implications

Certificate interface records requirement, owner/epoch/revision, numeric anchor, support mask/historical domain, qualified action language/horizon, evidence of native receipt vs observation. For rebase check lifetime/record shape, exact token consistency, edit phase, numerical hybrid closure; probe first pending-coordinate hit, coupling cap, exclusion of changed same-token payload, native validation failure handling. For history check retained items' requirement budgets, actual retain policy, successful vs missing reload, matching acknowledgement and exact transport. Earliest history witness computes depth rather than random long workflow; actual lower witness still needs reachable source and effect qualification. Distinguish authoritative persisted geometry valid, frontend displayed geometry valid, gain remains within ε of latest saved gain, new captured edit accepted, and eventual completion. None is implied solely by another's revision guard. No whole-app assurance.

Replay: shasum -a 256 -c SHA256SUMS && python3 -B run.py --verify .
