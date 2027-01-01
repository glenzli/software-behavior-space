# Reusable proof-checking cut for region distances

## Invariant and independent checking (no fine BFS)

This is a private follow-on to the region distance quotient. Not a
source adapter, native backend, production migration, or performance
benchmark. A fine normalized finite model with a separately accepted
source/monitor/environment qualification is an explicit premise:
fixed ordered admitted action table, pass to a fine state, or typed
bad / unknown terminal. In particular missing action edges must have
been normalized as typed unknown; do not confuse them with disabled
actions. q is onto and covers each fine state exactly once.

For each terminal t and block C let a candidate lower potential L_t(C)
and upper rank U_t(C) take integer ≥1 or ∞ (JSON null). Validate L≤U.
The following purely local obligations suffice:

Lower: for every admitted fine edge from x∈C,
- if terminal t, L_t(C)≤1;
- if pass to y∈D, L_t(C)≤1+L_t(D), extended-integer order;
- other terminal imposes no condition.

Given any actual finite path of length k ending in terminal t,
apply the terminal bound at final edge then pass inequalities along
the prefix. L_t(C)≤k. This proves L_t(C)≤d_t(x) even for infinite
potential (then no such finite word). It does NOT require checking
that L is the *largest* possible lower bound or rerunning shortest
path on may graph.

Upper: for every fine x∈C with finite U_t(C), at least one actual
admitted action from x either ends in t, or passes to y∈D with
U_t(D)+1≤U_t(C). Infinity needs no witness. By strong induction on
finite positive rank, this gives a concrete finite terminal word
of length≤U_t(C) from every such x. Terminal costs1; rank descent
strict, no infinite self-support and no after-terminal action.
This is existence of a witness for each fine start, not one common
word or an adversarial/strategy guarantee.

Thus L≤d≤U. If L=U on all blocks for both typed terminals, distances
exact, including infinity. One shared rank vector D per terminal
can stand for both lower/upper. This verifier performs no reverse
fine BFS, no greatest-fixed-point iteration, no all-word enumeration.
Any solver (JS, Rust, symbolic) may propose candidate ranks; only
independently validated ranks become exact. An equality of two claimed
tables alone, source/output hash or candidate conformance fixture is
not a proof. The existing fine checker already has equivalent Bellman
min and descending-witness conditions; fine one-pass O(E) checking is
not asymptotically cheaper than BFS. A reusable qualified summary below
makes repeated block-rank verification smaller when structure permits.

Exact canonical first action on original row: use first action in
source's ordered table satisfying terminal t at distance1 or pass to
rank D−1. A general upper proof can provide *any* descending witness;
with matching lower bound, shorter than D is impossible, so accepted
witness necessarily achieves exact D. For exact historical certificate
bytes recompute first in source order. Infinity has null witness.
Original fine observation/IDs/reasons and full projection/check remain
in original region path. No claim a distance partition is a labeled
behavior quotient.

## Compact reusable validation summary

For each row x∈C, token profile P_x is the set of pass-destination
block tokens plus available terminal tags. Action labels are retained
at the fine edge table, not in this distance-specific summary.
Terminal missing-vs-explicit provenance and reason stay on fine graph
and source receipt. Compute:
- may union M_C = ⋃_{x∈C} P_x;
- antichain A_C of all inclusion-minimal distinct P_x among the
  nonempty block's fine rows;
- exact profile multiplicities and block population.

For lower, check each unique token of M_C, not every repeated fine edge.
A source-qualified superset also suffices (potentially weaker bound).
For upper, for fixed t and U evaluate good tokens at block C:
terminal t, or pass D with U(D)+1≤U(C). Ensure each member of A_C
intersects good. Every fine P_x contains some minimal profile, so
the row's true token set intersects good. This is exactly the
cover-rank upper obligation from previous research and does not
require a common action or common target class across x.

A supplied antichain is not inherently evidence. Verify coverage:
every actual P_x contains one listed member, each listed member
equals some actual P_x if claiming exact canonical minimum,
and distinct members form an antichain. These conditions imply
exact minimal set: for minimal actual P_x the member beneath must
equal it; and if a listed member had smaller actual profile,
coverage would yield a strictly smaller listed member, contradiction.
Prototype independently reconstructs exact may/profile counts/min
antichain directly from qualified normalized graph and compares to
claimed summary. It also checks nonempty summary for each nonempty
block. Alternative proof-specific supports need not be actual full
profiles nor canonical if independently certified as subsets for
every covered row; never claim exact canonical summary then.

Summary qualification needs to bind graph semantics, source authority
receipt, monitor requirement and environment/admitted actions,
missing-edge normalization, ordered fine state map and block map,
normalization and checker schema versions. Hash is identity, not
proof of source semantics or evidence of authentic issuance. A
trusted already independently issued summary receipt can be reused on
exactly the same relation and partition. A newly supplied summary
requires validation against qualified source relation; never accept
self-generated hash as sufficient. The prototype checks supplied
summary equality directly, then ranks; cached-summary fast check
requires an independently trusted evidence registry not implemented
here.

Let E be fine normalized action cells, Q blocks, u total may tokens
(unique across rows within block), v total minimal-profile token
occurrences. Initial construction/qualification scans E and antichain
reduction can cost extra subset comparisons. Once qualified, rank
proof checking O(u+v+Q), no traversal of original fine graph,
proof data can be reused over repeated horizons/requirements only
when terminal relation fixed. Worst-case antichain may contain all
fine row profiles (Sperner combinatorial bound); no universal
compression guarantee. For a single small query, original BFS+check
may be faster than constructing summary. Fine output and 2^F
projection still cost as before when requested.

## Changed-source/rank requalification

Under independently verified fixed state domain, q, admitted action
list and unchanged candidate rank pair, one local source edit affects
only changed row profiles:
- Added tokens may violate lower inequalities, so check their new
  constraints. Removing tokens cannot invalidate old lower proof.
- For each changed row and finite upper rank, check it still has a
  good token. Unchanged row witnesses retain validity. May-union and
  antichain receipt must reflect new relation version, even if ranks
  remain exact. A reorder of fine actions or swapped label targets
  can change canonical first action with identical token profile/rank;
  rebind source identity and reconstruct label witness on fine graph.
- Maintain full exact profile multiset for affected partition blocks,
  or re-read affected block. If a sole minimum profile is deleted,
  previously dominated profiles may become minimal. Storing only
  old antichain is insufficient to update canonically. An empty
  antichain on nonempty block creates vacuous false upper proof.
- A new rank at a block invalidates lower outgoing and incoming
  class rank inequalities, plus upper checks where source or eligible
  destination rank changes. Dependency indexes can localize these
  rechecks; do not assume unchanged source means unchanged proof
  after rank changes.
- If q changes, outgoing profiles from reassigned states and all
  fine edges targeting reassigned states may change; re-extract
  affected correspondence + proof dependencies. If domain or action
  list changes, require fresh map/normalization or explicit
  validated relation transport. If raw source hash changes, source
  adapter must requalify effects; identical sample outputs are
  insufficient to assume transition table unchanged.

The synthetic delta driver discovers changes by full normalized
table comparison, so it demonstrates local proof obligations and
valid reuse criterion, not measured incremental extraction/runtime
speed. A real source adapter could issue independently bound exact
delta receipts, then revalidate only impacted summaries and
dependencies. Prototype does not persist or mutate an evidence registry.

Changing horizon only does not alter shortest terminal distances if
monitored relation and environment unchanged; unchanged proof remains
bound to this cut. Different horizon may change generated stability
fields/query or original source binding, so regenerate observations,
fine projections/condition certificates and original query hash.
Different requirements/monitor/goal can change terminal types;
different environments can change labels/admissibility. Always
requalify monitored relation; don't reuse old proof on raw source
relation. Fixed global subset can be recompiled; state-dependent
admissibility needs explicit representation, not omission-as-unknown.

## Unknown handling

If source adapter cannot qualify a relation, no exact graph authority
exists. A source-qualified model may explicitly represent an admitted
but unqualified transition as unknown terminal. This is distinct
from unresolved abstraction (L≠U) and unavailable proof/engine budget.
A new typed unknown may reduce unknown distance and cut known pass
continuations; old bad bound may still hold for known-path graph but
not imply real-world behavior beyond that unqualified boundary.
Safety requires both lower bounds exceed h in the declared model.
Bad can be certified by U_bad≤h. Typed unknown verdict requires
L_bad>h and U_unknown≤h. Otherwise report unresolved abstraction/
requalification. If L≠U, separate BOUNDED_DISTANCE_PAIR receipt
for inequalities; never fill original exact-region certificate
fields with approximate numbers or attach a safe proof. Existing
region format consumes exact distances. Failed rank proof may trigger
direct exact solver fallback under available budget; if unavailable,
retain explicit no mathematical answer. No silent promotion.

## Tiny executable control (declared synthetic graph only)

cert.py checks summary identity, lower potentials and rank descent;
first_actions reconstructs original witness labels. It never solves
shortest paths. run.py supplies a 4-state/2-block exact pair and
separate incomplete bound; rejects impossible infinity, variant rank
without witness, omitted terminal summary, empty profile antichain,
and non-exact first-action claim. A nonwitness pass change preserves
old exact rank with one local upper profile recheck and no new lower
constraints. A terminal bad→unknown change invalidates precisely old
bad upper and unknown lower on changed row. Swapping row action order
leaves token profile unchanged but canonical first action changes.
Deleting sole minimal profile from a changed synthetic graph (with
valid destination adjustment) promotes prior dominated profile;
this is not a source-qualified live change. Two distinct hash-seed
replays identical. No source/production/timing claim.

Replay: PYTHONDONTWRITEBYTECODE=1 PYTHONHASHSEED=433 python3 run.py
from this directory. Change seed to 791 for exact deterministic
receipt comparison. All standard-library only, no external tools,
no source/graph solver/native compile, no network.
