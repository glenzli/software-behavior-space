# Dynamic owner topology, persistent reference state and exact bounded/unbounded query distinctions

Round 18. Actual source-qualified PageStore list/map/index/clear cuts, a
parametric theorem for a declared future Boolean query, and a different
lifetime observation requirement. Private local experiment; no project
writes, app launch, network, Git or Lean.

## 1. Structural admission and the change of question

Reuse round 17's independent typed AST source certificate and round 15's
source lowerer, all exact pin-checked. Actual source in
~/lab/paged-context/paged_context/{storage,models}.py is unchanged.

The admitted normal source effects are:

- add_index_page: scan any finite string-key list, guard map membership,
  bind the actual Page reference, write indexed=True and parent_index_id
  to a non-None string index ID; append one index reference after the loop.
  Round 17 proves the arbitrary-list rule. For the current Boolean query
  we may omit the append port, but not for full search-pool output.
- add_page: append the same Page reference to the current owner pages
  list and set pages_by_id[page.id] to that reference. The source performs
  zero keyword-loop iterations when the exact ordinary keyword list is
  empty. There is **no flag normalization** in this admitted source prefix.
- clear: rebind five owner collections to fresh empty containers; old
  objects and their fields are not overwritten by the rebind.
- Both actual Page filters return fresh lists in original occurrence order
  containing original element references; retrieval uses not indexed, while
  search-pool uses parent is None. By the previous written identity argument,
  equality of these two reference sequences is equivalent to coherence of
  every distinct currently visible Page reference. No displayed-ID or
  dataclass value-equality substitution.

All source contracts assume ordinary stable typed records, normal
sequential terminating execution, finite heap at each step, distinct
structural owner collections, and no external writes/descriptors/callbacks
within or between the admitted action cuts. The actual application need not
satisfy this scheduler/alias environment; that remains unknown. We use a
structural certificate for add_page's empty-keyword path, **not** the prior
mixed invariant's coherent-entry premise: arbitrary incoming flags of the
tracked references are permitted here. The new query deliberately compares
even initially incoherent states.

Let $X$ be a finite set of tracked ordinary Page references, including the
initial relevant owner/map refs and a declared finite set $A\subseteq X$
of references that an admitted future add_page may insert or reinsert.
Preserve identity across clear for these references: the environment may
hold them, even when the owner no longer does. Each $r\in A$ has a fixed
canonical string key $c(r)$ (its actual Page.id); different references
may share the key. The actions have a common, state-independent admission
alphabet: choose any finite member list, insert any reference in $A$ with
empty keywords, clear; optionally insert a genuinely fresh *coherent*
nontracked reference with arbitrary string key, as specified below.
Index actions use normal non-None string IDs. This is an independent
environment contract, not claimed production reachability.

Let $R\subseteq X$ denote distinct references occurring in the owner page
list, $M$ the projected map from keys to tracked references, and
\[
D=\{r\in X:\mathrm{indexed}(r)\ne
 [\mathrm{parent}(r)\ne\mathrm{None}]\}.
\]
The independently declared Boolean query is
\[
Q(R,D)=[D\cap R=\varnothing].
\]
This query forgets index output, order/multiplicity of visible refs (because
the two filters preserve the same order and multiplicity), exact parent
values, and all other application behavior. Let $T=\{M(k_j): k_j\in
\operatorname{dom}M\}$ be the tracked target set of an index action's finite
member list. The admitted transitions are precisely
\[
\begin{array}{ll}
\mathrm{index}(K):&(R,M,D)\mapsto(R,M,D\setminus T),\\
\mathrm{add}(a):&(R,M,D)\mapsto(R\cup\{a\},M[c(a)\mapsto a],D),\quad a\in A,\\
\mathrm{clear}:&(R,M,D)\mapsto(\varnothing,\varnothing,D).
\end{array}
\]
These follow from the admitted normal source structure. Crucially D persists
across clear when referring to an externally held object; the owner root and
referent state are different spaces.

## 2. Genuinely fresh coherent objects can be projected away

An optional action fresh(k) inserts a new Page reference outside $X$ which is
coherent on entry, cannot alias a tracked reference, and is subject to the
same admitted actions thereafter. Coherence of this reference is invariant:
only index overwrites its flags, and the overwrite always makes coherent;
add/clear do not overwrite fields. Such objects never cause Boolean
disagreement and their own identities/occurrences need not be retained.
But their insertion can shadow an existing tracked map entry. The exact
projected transition is
\[
\mathrm{fresh}(k):(R,M,D)\mapsto(R,M\setminus\{k\},D).
\]
The removal is of a map **key**, not all aliases of that value; if an old
tracked ref has another map key, it remains targetable. The actual map
continues to contain the fresh ref. The projected map omits coherent
untracked values rather than claiming physical deletion.

This extension allows arbitrarily many such new coherent objects,
not an unbounded collection of initially potentially incoherent ones. The
finite key support needed by the query is the tracked initial map domain
plus canonical keys of $A$; other index keys have no tracked effect, and
fresh insertions at keys outside that support are identity transitions for
the projected state. Actual writes/append effects on untracked refs are not
preserved by this Boolean projection. Newly captured old-observation
objects would change the lifetime-query scope. Untracked outside writes
or fresh incoherent objects invalidate this projection.

## 3. Exact coarsest future-observation classes at a fixed topology

Fix an initial $R,M$, the reference universe and $A$, including stable
canonical keys. Compare two possible initial $D$ masks by equality of $Q$
after **every same finite admitted action word**, including the empty word.
For a mixed word, its topology trajectory and global repaired target union
are independent of initial flags. If $R_w$ is its final visibility and
$S_w$ the union of touched tracked refs, then by induction on actions
\[
Q_D(w)=[D\cap(R_w\setminus S_w)=\varnothing].
\]
This is already an exact general observation-family formulation: each ref
$r$ contributes the set of words for which $r\in R_w\setminus S_w$, and
the failing-word set is the union of these contributions over $r\in D$.

For this particular alphabet a closed form exists. Partition current
**non-reinsertable visible** refs into
\[
P=(R\setminus A)\cap\operatorname{im}M,\qquad
U=(R\setminus A)\setminus P.
\]
These have a different lifetime from A. Without clear a non-A visible ref
cannot disappear, and a non-A targetable ref cannot acquire a *new* map
key after any insertion. Clear removes every non-A visible ref forever
because it cannot be inserted later. Define
\[
q_0(D)=\begin{cases}
\bot_U,&D\cap U\ne\varnothing,\\
D\cap P,&D\cap U=\varnothing,
\end{cases}
\qquad q(D)=(D\cap A,q_0(D)).
\]
Here $\bot_U$ means a doomed non-A component **until the next clear**,
not permanent failure in the dynamic alphabet.

### Sufficiency and closed transition

At any current projected topology keep $(B,H)=q(D)$, with $B=D\cap A$
and $H$ either the doomed marker or the residual subset of P. The query is
true iff $B\cap R=\varnothing$ and $H=\varnothing$.

- index: $B'=B\setminus T$. H remains doomed if it was doomed since U is
  not targetable, otherwise $H'=H\setminus T$. Topology fixed.
- add of A or fresh coherent: B unchanged. The new $P'\subseteq P$ and
  $U'\supseteq U$, because the new map entry is never a non-A reference.
  Existing doomed stays doomed. Otherwise, if $H\cap(P\setminus P')$
  is nonempty then H' becomes doomed; if not, $H'=H\cap P'$.
- clear: current visible refs and map empty, so $H'=\varnothing$;
  B **unchanged**.

Each transition gives exactly $q(D')$ at the actual new topology; this is
a pointwise verification from the structural transition law, including
the case where an overwritten map key was one of several aliases.
Induction proves equality of query trajectories for any two equal initial
q values under the same future word, including every prefix. It also
establishes a computable compositional quotient with changing topology.
We do **not** claim minimality between different topologies; topology is
a separately supplied source-derived state part.

### Necessity

If two B values differ on a reference $a\in A$, perform clear then add(a).
No flag has changed, and the sole tracked visible reference is a, so the
query separates the cases. This is a two-action witness regardless of
initial reachability or duplicate canonical key.

Suppose B is the same and H differs. Before any clear, use an index action
to repair all targetable non-A visible refs except an intended discriminator
r in P, if one is needed. Also repair every initially targetable visible A
reference. For each initially visible A reference that is not initially
targetable, perform add(a) then index([c(a)]), sequentially for each such
reference. These are admitted even when canonical keys collide. All targeted
refs were repaired before subsequent map-key overwrites. No additional
non-A ref is ever inserted, and the selected r can be avoided: choose
only other refs' initial dictionary keys; after adding a, its canonical key
denotes a, not r. The extra insertion duplicates an already visible
observation and does not introduce a new potentially inconsistent object.
Thus:
- if one H is doomed and the other is not, choose to repair all P. The
  repairable side is coherent at the end, the other still has U disagreement;
- if H are distinct subsets of P, choose $r$ in their symmetric difference,
  repair every other relevant ref, and leave r. The resulting Boolean
  query distinguishes the masks.

All proposed words are common legal words for both flag states and use no
clear in the second case, so inaccessible non-A witnesses are not lost.
This proves necessity. Every subset of A and P and every possible U-bad
marker is realizable by ordinary independent flags, and the sets are
disjoint. Therefore the exact number of equivalence classes among
all initial disagreement masks at this fixed topology is
\[
\boxed{2^{|A|}\big(2^{|P|}+\mathbf1_{U\ne\varnothing}\big).}
\]
Fresh coherent insertions do not alter this result: sufficiency included
their topology effect, and necessity witnesses need none. When A is empty
the old fixed-map count is recovered, though the dynamic doomed marker can
now be reset by clear. If the initial owner list is empty, future
reinsertion of arbitrarily many potentially inconsistent held refs still
gives $2^{|A|}$ classes. There is no fixed finite bound independent of the
cardinality of A. Conversely if later inserts are guaranteed coherent and
no previously inconsistent ref may reenter, this disagreement history
component is not required. This changes the admission contract; it is not
imposed silently.

Counterexample to reusing the old fixed-map quotient: initially visible r,s,
empty map, $A=\{r,s\}$, initial bad masks $\{r\}$ and $\{s\}$ both map to
the old DOOMED. The common dynamic word clear; add(r) yields different
queries. Native replay confirms. The source clear state itself has
indistinguishable owner collections but different future reinsertable
reference state.

## 4. Observation horizon can require arbitrarily long distinguishing words

Let $\sim_h$ compare queries after all common words of length at most h.
At h=0 the only information is the current Boolean query. As h increases
the equivalence refines. A differences distinguish by h≤2 through
clear/add. For H differences the above construction gives the sufficient
bound
\[
1+2|(R\cap A)\setminus\operatorname{im}M|
\]
(one initial index action, then repair initially visible A refs without
a map key). Hence for this fixed topology the full future equivalence
stabilizes no later than the maximum of this bound and 2. This is an upper
bound, not claimed optimal in every topology.

There is **no universal small horizon bound** independent of the admitted
reference set size. For each positive integer m construct A as m initially
visible distinct references $a_1,\dots,a_m$ with the same canonical key k
and each initially incoherent. Let r be one additional visible reference
not in A, with the initial map containing only b→r, b≠k. Compare
\[
D_1=A,\qquad D_2=A\cup\{r\}.
\]
Their A components agree, but P components differ. For a word to distinguish
them, r must remain visible and unrepaired: clear removes it permanently,
and touching it erases the only difference. All m A refs must be repaired
before the query can be true for the first mask. Each initially has no
map key. Only add(a_j) can make a_j targetable, and all use the same key k;
at most one of these refs is reachable through k at any instant.
Consequently there must be at least m add actions and m distinct subsequent
index actions covering the respective refs. Fresh coherent insertions can
only erase tracked keys and cannot shorten this requirement. This proves
length≥2m for any distinguishing word. The word add(a_1), index([k]), ...,
add(a_m), index([k]) attains exactly 2m. Thus the masks are equivalent through
horizon 2m−1, distinguished at 2m, with the same source structures and a
uniform parameterized construction.

The native mechanism fixtures m=1,2,3,4 and independent exact finite
product BFS reproduce first-difference lengths 2,4,6,8; the quantified
lower/upper proof, not those four checks, establishes the arbitrary-m
statement. This is a concrete constraint on when aggressive bounded
verification can or cannot distinguish a source behavior space.

## 5. Separate old-observation requirement and mandatory alias history

The Boolean current owner query is not a lifetime guarantee. Consider an
actual earlier call to get_search_pool; its Page result is a new list
holding old Page references, each with parent=None at capture. Let O be
this fixed distinct captured reference set. Under the admitted alphabet,
the only field-changing action is index overwrite, whose parent is
non-None and never returns to None. Therefore for every $r\in O$, its
captured pair (indexed,parent) is unchanged exactly when no subsequent
index action has targeted it. For any finite word the changed subset is
\[
C_O=O\cap\bigcup_j T_j.
\]
This follows directly from the single-action rule and the monotone
non-None parent condition. It includes clear/reinsert: clear does not
destroy held refs, and reinsertion may supply a new map key to target
them. If O is fixed and the sole query is "all old refs remain unchanged",
a single accumulated changed bit (plus fixed captured O and live source
target relation) suffices, updating by OR of whether a successful target
set intersects O. If the query asks every old ref independently, this
one-bit abstraction is inadequate.

**History lower bound.** Take n initially visible coherent unindexed
Page objects O, each with its own map key, and allow them to remain
externally held. For each subset S⊆O run one index action targeting
exactly S and then clear. All have the same final current owner topology
(empty) and same current coherence quotient (all reference states
coherent), regardless of S. Yet the vector of old reference-unchanged
queries distinguishes all $2^n$ subsets. A singleton query at any reference
in the symmetric difference separates two histories. Thus any exact
abstraction supporting arbitrary per-captured-ref old-frame queries needs
at least $2^n$ distinguishable history classes even while the current-owner
query has only one in this example. For the global old-frame Boolean only,
these histories give two classes. The contract, not the implementation
alone, determines necessary alias history.

This old-observation proof concerns only captured Page field pair values,
not arbitrary manifest fields or held index-list liveness (prior rounds
already show that list aliases escape). Nor can the monotone touched bit
be used for arbitrary initial snapshots. For a Page captured through
actual get_pages_by_ids with initial parent x, indexing by y then x
returns the pair to its original value, while "never changed" is false.
An endpoint query there needs last-writer comparison with the captured
baseline; a trace query needs the separate ever-changed monitor. The
native witness is retained, and no full heap equality is inferred.

## 6. Mechanical evidence, exact scope, and replay

The source matcher validates the same actual typed overwrite/append,
fresh owner rebindings, empty-keyword add prefix, both filters and
ordinary schema. The dynamic boundary is pinned directly to those
structural source keys, not the prior mixed-coherence proof's
coherent-on-insert condition. A Python independent finite state relation
implements both direct state and reduced quotient transition. Small
finite graph partition refinement compares exact future Boolean signatures
under a common action alphabet. It verifies equivalence at the same
initial topology; no claim of cross-topology minimum. For the four fixtures
every explored edge satisfies the quotient transition:

| fixture | states | edges | initial classes h=0 / h=1 / h=2 | final exact classes |
|---|---:|---:|---|---:|
| reinsert with map aliases | 160 | 1440 | 2 / 4 / 8 | 8 |
| unreachable + overwritten key | 56 | 280 | 2 / 4 / 6 | 6 |
| all reinsertable, empty map | 32 | 192 | 2 / 2 / 4 | 4 |
| hidden uninsertable | 4 | 16 | 1 / 1 / 1 | 1 |

Whole reachable graph partition stabilization is also reported separately.
There are **368** native isolated original-source word comparisons
(616 dynamic steps) over synthetic records, including missing/repeated
member keys, alias-key removal, fresh coherent shadowing, clear, and
reinsert. All agree with the direct independent relation. Four exact
minimum-word BFS checks and native witnesses yield 2,4,6,8 steps as above.
For n=4 old-observer history probes, the exact 16 distinct answer vectors
share one current-owner projection; the global old-frame query gives two.
An extra native reinsert witness and arbitrary held-reference endpoint
restoration counterexample are included.

The theorem is specifically about current two-filter identity comparison
under the declared structural alphabet and separate old-field requirement.
Dynamic map semantics, no-alias-fresh assumptions, initial flag degrees
of freedom, finite-but-arbitrary action lists and normal termination are
explicit. We do not infer actual application concurrent scheduling,
reachability of arbitrary initial states, external alias writes, nonempty
keywords, arbitrary new incoherent object families, exception handling,
unbounded resources, full search-pool result safety, or full app behavior.
The proof is written, not Lean/kernel checked; native cases illustrate
mechanism only.

Replay from artifact directory:
PYTHONDONTWRITEBYTECODE=1 python3 run.py > /tmp/replay-dynamic.json.
The first seal passed two same-outcome random-hash runs, but independent
root replay found a non-semantic ordered-row digest discrepancy. The amended
replay makes row ordering canonical. It passes PYTHONHASHSEED=101,
PYTHONHASHSEED=202 and a default-seed run byte-identically (seeded runs
0.15/0.15s real). See REPRODUCIBILITY.md for the original and amended
receipts and independent multiset comparison. MANIFEST.sha256 seals the
amended source, report, pins and replay outputs.
