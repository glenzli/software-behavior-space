# Region distance quotient: terminal-aware directional closure, exact minimum

## Scope and distinction from behavior-power quotient

The actual region path (src/region/input.mjs, solve.mjs, compile.mjs,
check.mjs) compiles requirements into two distinct terminal edge tags,
bad and unknown, with pass as the only continuation. Its answer is
shortest distance to each terminal tag separately, from every fine start.
At horizon h, bad within h takes precedence, then unknown within h,
otherwise safe in the declared finite model. A missing action edge in
the current graph schema is synthesized as a typed unknown, not
silently disallowed.

This is not exact-length endpoint powering, and a quotient of unmonitored
source transitions alone is insufficient. The monitor can turn formerly
normal pass edges into bad/unknown using pre/post state, action,
facts, and exact/unknown expressions. A changed requirement or
environment must requalify the monitored relation. No native app,
source fetch, Git, Lean, compilation, or timings were performed.
Use only pinned existing, previously admitted History IR and explicitly
restricted closed components. Result is exact scoped mathematics and
tool compatibility, not production assurance.

## Model and levels of exact qualification

Let S be finite, A the fixed admitted labeled actions (in the current
normalized model every action has pass/bad/unknown), q:S→Q onto.
Write d_t(x)∈N_{≥1}∪{∞} for minimum step count to terminal t∈{bad,unknown}
with all earlier edges pass; other terminal ends cannot continue. Zero
horizon has no terminal occurrence, even when d_t=1.

1. Labeled terminal congruence. Within each q-fiber, per admitted action
   label the tag agrees and for pass the destination q-value agrees.
   Projection/lifting of each finite labeled pass-prefix/terminal word
   follows by induction: a quotient action lifts from the current fine
   state, not some arbitrary representative. Both distances and all
   shortest terminal words coincide, including ∞. Canonical first
   actions coincide if the source action order is fixed.
2. Unlabeled terminal congruence. Within each fiber only the set of
   available terminal tags and set of possible pass-destination blocks
   need agree. Every abstract path lifts from any fine start by
   choosing a possibly different action per state. Both minimum
   distances agree but labeled words/first actions need not.
3. Distance closure only. Neither congruence needed; directional
   interval sufficient condition checks exact distance without assuming
   transition-set equivalence.

## Directional interval theorem

A block C has a may token (pass,D) or terminal t if some x∈C has such
admitted action. Any concrete terminal path projects to a may path, so
L_t(C)=d^may_t(C) ≤ d_t(x). May path can switch representatives; it is
not by itself a concrete witness.

Define two witness restrictions:
- Uniform-action must: same label from every x∈C has the same terminal
  tag or pass to same block D. It yields a common action word lifting
  from every x. Distance U_uniform is an upper bound.
- Common-target adaptive must: every x∈C has some action to the same D
  or terminal t, labels can differ. A path lifts by choosing an edge
  at current fine state; U_adaptive≤U_uniform remains an upper bound.

A stronger **cover-rank upper bound** allows different target blocks
and labels at a step. Define G_0=∅ and, for h≥1,

G_h = {C | ∀x∈C, ∃ admitted action ending at t OR passing to a block
D∈G_{h−1}}.

The sets grow monotonically. U_cover(C) is the least h with C∈G_h,
or ∞ if never. By induction on h every fine x∈C has witness to t of
length≤h: choose its own qualifying action; if it passes, invoke the
induction at the lower-rank target. Terminal costs one step; no
after-terminal continuation. Adaptive common-target paths are
special cases, so for every x∈C:

  L_t(C) ≤ d_t(x) ≤ U_cover,t(C) ≤ U_adaptive,t(C) ≤ U_uniform,t(C).

These are existential terminal-distance bounds for each fine start,
NOT an adversarial-control strategy or common word. The term must
here is a proof-lifting restriction, not universal-safety verdict.
Current solver computes existence of path through admitted
action/environment choices. If L_t=U_cover,t then all fine distances
in C equal that value, even when transition-label, terminal
availability or pass-block signatures differ. Both tags must close
for a fully exact distance certificate.

Partial abstraction at horizon h:
- U_cover,bad≤h means every start in C has some qualified bad witness.
- L_bad>h and U_cover,unknown≤h imply unknown verdict for every start.
- Both lower bounds >h imply safe in the declared graph.
- Otherwise unresolved abstraction. UNRESOLVED_ABSTRACTION differs
  from a graph terminal unknown; never report the former as a
  certified typed terminal or safe result.

## Directed refinement theorem and true minimum

If L_t(C)<U_cover,t(C), L is finite. Take a shortest may path to t.
If all its tokens were in common-target adaptive must, the entire
path would lift from every fine state, giving
U_cover≤U_adaptive≤L, contradiction. At least one edge token along
this path is not universally available in its source fiber. Split
that block by "has an admitted action of this terminal tag / passing
into this target block". Both parts nonempty, since token is in may
but not adaptive-must. Strict increase in number of blocks; recompute
bounds and repeat for either tag. Singleton partition exact; termination
after at most |S|−|Q_initial| splits. May stop earlier when distances
close; avoids unrelated action/observation distinctions.
Gap and first obstructing token provide direction for future
source-grounded refinement/probe design, not a concrete witness unless
independently lifted/qualified.

Particular splitting order need not give minimum. **After exact
closure**, partition by equality of (d_bad,d_unknown) at each fine
state (and seed block if retaining existing observation seed is
required). It is coarsest partition on which both distances are
constant, relative to seed: differing pairs cannot merge. It is
independently cover-closed, not just regrouped assertion:

- Along abstract may edge C→D, constant true distance obeys
  d_t(C)≤1+d_t(D); on terminal t, d_t(C)=1. Any abstract terminal
  path length k gives d_t(C)≤k; with projection L_t=d_t.
- If common distance in C is finite k, each x∈C has some shortest
  first action terminal at k=1 or reaching a state of distance k−1.
  Those targets may be in different classes because other terminal
  distance or seed block varies. By induction on k, all those
  target classes have cover rank≤k−1; thus U_cover(C)≤k.
  For ∞ the lower bound is already ∞. Hence L=U_cover.
- Therefore resulting quotient genuinely minimum for this exact
  distance-pair representation; not necessarily a quotient for
  unrelated predicates, labeled traces or full program behavior.

Implementation recomputes closed bounds after post-merge, uses no
fine BFS to obtain its minima. Fine original solve is independent
experimental oracle/check only. Distinct (seed,d_bad,d_unknown)
count from fine distances verifies the claimed lower bound.

## Reconstruct exact original certificate; preserve provenance

Distance quotient need not preserve fine observation fields, source
IDs, missing-vs-explicit unknown, reasons, witness counts or minimal
field subsets. Do not project/certify directly from compressed table
as if fine. Lift both closed vectors onto original normalized fine
graph, recover canonical first action in source action order via
supportsDistance, verify every fine Bellman cell with strict
decreasing witness. Then use actual fine graph plus lifted vectors
with describeDistances, projectDistances, regionCertificate, check.
This preserves original field coverage, local conditions, collision/
source IDs, status precedence, and probe bindings. Compressed states
are a computation cut, not replacement source graph. Existing
checker accepts any valid shortest first action; exact historical
bytes also require source's first matching action, reconstructed.

Prototype compares entire fine certificate object, replays witnesses
for labeled and unlabeled refinement, checks lifted closed/minimum
certificate exactly. Exact equality implies existing deterministic
downstream words; actual History cases also explicitly compare
selected probe plan of minimal partition.

## Actual archived source-qualified fixtures

Read exact sealed assurance History IR revision used by existing
region requests; historyMachine admits its source fingerprint;
invoke exact pinned historyGraph pure function slice and basisFor
(no broad assurance context/native capture). Restrict to n=1..6,
all cursor positions, 21 fine states, undo/redo only (conserve n),
existing environment choices. Normal/failed/opaque rules and goal
use actual buttons/cursor/opaque requests and monitor; actual
augmented normal-basis stability observations retained. Small closed
subdomain of archived source model, not actual product history
reachability, no hidden serialized content or new source qualification.
Full 1275-state original graph never solved here.

| Existing requirement/environment | Fine states | Labeled quotient, unseeded | Unlabeled transition quotient | Minimum exact two-distance partition | With canUndo/canRedo seed |
|---|---:|---:|---:|---:|---|
| unchanged buttons on failure | 21 | 21 | 8 | **3** | 4→5 |
| unchanged cursor on failure | 21 | 21 | 2 | **2** | 4→4 |
| unchanged buttons, includes opaque environment | 21 | 21 | 8 | **3** | 4→5 |

Directed cover path sizes from one seed block: buttons 1→2→3,
cursor 1→2, opaque 1→2→3. Post-merge independently verifies true
minimality for all. Three-class buttons/opaque tables are neither
labeled nor unlabeled congruences. With canUndo/canRedo seed,
cursor 4-block relation already distance closed despite not being
transition congruent. Buttons/opaque require one targeted split at
n3i1 versus n5i2 (immediate bad availability), not refining all 21
cursor positions. For full labeled congruence all 21 states needed
on these slices. Both distances, original certificates and actual
probe plans match original fine solver/check.

This is requirement-oriented reduction, not a measured speedup:
building bounds/refining scans fine edges and may cost more than
original linear BFS for one query; fine projection/check still
uses n and 2^F subsets. Benefits are reusable exact two-distance
summaries, proof region reduction, directed refinement and future
horizon verdict classification. No speedup promise until controlled
repeated query/maintenance workloads justify it.

## Controls and environment/goal authority

- Raw normal/fail History graph with all-true monitor has exact
  1-class labeled pass-only quotient; switch to buttons/cursor goal
  and prior cut rejected. Opaque raw graph already distinguishes
  21 states and happens to remain congruent; recheck nonetheless.
  Monitor before compression unless requirement preservation proved.
- Existing region-solve.test.mjs paths fixture reproduced full
  fine certificate including missing action unknown.
- Synthetic swapped environment labels: both starts reach bad in
  one via different actions. One distance block, first action differs
  (normal vs fault). Restricting global environment to normal splits
  distances (bad vs safe): requalify. Removing fault's edge while
  leaving admitted action listed instead yields bad vs unknown.
  A future state-dependent allowed-action environment automaton must
  be explicit product with admissibility and update; lifting must
  preserve mask. Current graphInput does NOT support disabled by
  absence. Never discard environment tags without proof.
- Synthetic may-fiber-switch: X→Y→bad abstract witness length2 although
  one start only reaches safe representative. Directed refinement
  selects Y's missing shared terminal token before splitting X.
- Synthetic cover-vs-common-target: x,y share distance pair (2,2)
  but shortest unknown paths reach differing distance-pair classes.
  Common-target adaptive upper ∞, cover rank2 and may lower2.
  Four distance classes suffice for five states, exact certificate:
  additional gain beyond unlabeled/common-target congruence.
- Missing versus explicit unknown share one distance class; original
  fine missing count/reasons and exact certificate retained.

If only horizon changes with fixed monitored relation, exact unbounded
shortest distances remain valid; original query verdict/projection/
certificate must still regenerate/rebind. Existing workflow may
generate horizon-dependent observations; prove transition/status
relation unchanged and retain new field values before reusing.
Source, monitor, environment/admitted action set, graph versions,
fine map or proof context change invalidate evidence unless explicit
requalification establishes relation/lifting.

## Replay

node run.mjs (from private directory; optional SBS_REPO_ROOT changes
repository root only) reads pinned fixtures and emits deterministic
JSON. No timing/native/Git. quotient.mjs is private experiment, not
change to region engine. It computes may/common/uniform must,
cover rank, gap/token split, minimal pair post-merge and original
array requalification. Mathematical argument above establishes
scope; finite tests check executable realization and source binding.
