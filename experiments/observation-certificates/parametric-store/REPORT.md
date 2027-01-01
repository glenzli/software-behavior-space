# Parametric keyed-overwrite composition and an exact future-safety quotient

Round 17. Actual Python PageStore source, independently scoped AST certificate
and universal mathematical arguments. No app run, shared modification, network,
Git, Lean, or production assertion.

This advances the prior finite PageStore lifecycle / async-frame results:
the theorem has **no fixed bound on member-list size or action-word length**.
Each object/word is finite, and every invoked qualified action must terminate
normally. A written induction establishes the result, not a finite test
extrapolation. The Python certificate checker validates syntactic premises
of the rule and type/source pins; it is not a general Python semantics prover
or a proof-kernel verification of the mathematical lemmas.

## 1. Source-qualified action and precise scope

Exact current source: `~/lab/paged-context/paged_context/storage.py` and
`models.py`, source hashes in `pins.json`. Reuse the already accepted round
15 AST → typed heap lowerer. The actual add_index_page body comprises:

1. Iterate the finite input `index_page.page_ids` list.
2. If the current key belongs to `self.pages_by_id`, bind its Page referent;
   write indexed=True and parent_index_id=index_page.id, in that order.
3. Append the same IndexPage reference to self.index_pages **once after the
   loop**, including when the list is empty or every key is missing.

The narrow IR matcher in certificate.py admits the more general shape
"guarded stable dictionary lookup; a fixed vector of constant or
immutable-input-field overwrites on that referent; one suffix append of the
argument reference". It checks same guard and lookup map/key, same bound
referent, distinct written fields, no other loop effect, and exact tail
action. This rule is a candidate common BIL construct; only this actual Python
instance is source-qualified here. The separate coherence theorem requires
the two actual field writes with compatible types and non-None input id.

Scope assumptions, all explicit:

* Ordinary built-in lists/dictionaries, actual ordinary dataclass records,
  finite heaps at each step, no custom dispatch/descriptors/truthiness,
  exceptions, allocation failure, external calls or interleaving mutations
  inside each cut. Stable non-None string IndexPage.id and finite string
  member list during the call. Distinct structural owner containers, no
  structural alias of those containers to the argument member list.
* Aliasing of **Page referents** between list occurrences and dictionary
  entries is allowed, including duplicate display IDs, multiple keys to one
  object, map targets not in owner pages, and Page objects in the owner list
  without a map entry. Reference identity is the semantic key, not Page.id
  or dataclass value equality.
* The fixed-map algebra below admits arbitrary finite successive
  add_index_page actions with stable owner dictionary and page occurrence
  list; no external writes. These restrictions are intrinsic to the local
  source cut, not inferred guarantees about the application scheduler.
* For the mixed-action invariant only, extend the alphabet by actual clear
  (five fresh owner bindings) and actual add_page on incoming coherent Page
  with exact empty built-in keywords (the last source loop executes zero
  times). Clear can rebind; add_page can overwrite a dictionary entry.
  No assertion about arbitrary keyword processing or other application
  methods.
* Observer outputs compared pointwise by **reference identity and order** of
  their Page lists. The index-list return is a separate observation port.

The helper matches the exact actual retrieval and search-pool filter IR and
derives their predicates, list order/multiplicity and fresh-outer/shared-element
capabilities. Source receipt keys are separate for endpoint summary,
mixed-coherence invariant, and observer/quotient theorem.

## 2. Parametric single-action and sequence laws

Let $L$ be the ordered owner Page-reference list, $M$ the finite dictionary
from string keys to Page references, $J$ the ordered owner IndexPage-reference
list, and $F(r)$ the pair (indexed,parent) for each Page reference $r$.
Other fields and owner collection identities are part of the frame.
For an index action $a$, let $i_a$ be its input reference, $v_a$ its
non-None index ID and $K_a=(k_1,\ldots,k_n)$ its finite member-key list.
Define

\[
T_a=\{M(k_j):1\le j\le n,\ k_j\in\operatorname{dom}M\}.
\]

This set ignores member-list multiplicity.
For the *actual* two-field overwrite, the exact normal endpoint is

\[
F_a(r)=\begin{cases}(\mathrm{true},v_a)&r\in T_a,\\ F(r)&r\notin T_a,\end{cases}
\qquad J_a=J\mathbin{+}[i_a].
\]

The owner $L,M$, collection identities and unrelated fields are unchanged.
In particular the formula addresses object references rather than assuming
a unique mapping from declared display IDs.

**Proof.** At iteration prefix $j=0$, no fields or owner slots have changed.
Induct on $j$. If key $k_{j+1}\notin\operatorname{dom}M$, the checked
branch does nothing and the target set is unchanged. Otherwise it binds
exactly $M(k_{j+1})$, and the two admitted writes overwrite that referent
with the same pair independent of its old value or previous occurrences.
All other fields and references remain in the induction frame. Thus after
$j+1$ the formula holds with the enlarged prefix target set. No loop
statement changes $M,L,J$ or the input member list or ID. At the final
prefix $j=n$, the last statement appends one input reference; it does not
alter the above fields. This proof includes $n=0$, missing keys, repeated
keys, distinct keys referring to the same object, and targets not in $L$.

For the abstract overwrite+append rule, associate each action with a pair
$S_a=(W_a,A_a)$, where $W_a$ is the finite partial map from target reference
to the entire overwritten field vector, and $A_a=[i_a]$.
For two summaries define

\[
(W_1,A_1)\star(W_2,A_2)
=(W_1\triangleright W_2,\ A_1+A_2),
\]

where $(W_1\triangleright W_2)(r)$ is $W_2(r)$ when defined and otherwise
$W_1(r)$. Domains are the union. Applying the right side to the initial state
equals applying the two summaries in order; this follows pointwise by the
two membership cases. Associativity follows because both parenthesizations
choose the rightmost defined value for each reference and concatenate the
same ordered lists. The empty partial map and list are the identity.

Induction on action count now establishes $S_{a_1}\star\cdots\star S_{a_m}$
as the exact endpoint summary for every finite word of admitted fixed-map
actions. The Page field vector is the last successful writer to each
reference; the append port retains every input occurrence in order.
Only the fixed-map scope is needed here. Changes of owner dictionary via
add_page or clear end the block and require a new summary relative to the new
map (not blindly reuse old target sets).

**Trace is not endpoint.** The write trace is generated by the ordered
list of successful guarded lookups, including every repeat, with both source
field writes per occurrence and one suffix append. Endpoint projection cannot
recover multiplicities. Repeating a member key three times yields six
field-write events vs two, but the same projected ending Page pair and
append-reference token. The two input member payloads differ; this is *not*
whole-heap observational equivalence. Similarly, two overlapping actions
with distinct index IDs do not commute for parent identity; even disjoint
record overwrites do not make the full append port commute. Count of
overwritten Page records is the size of the union of target refs, not the
number of member-list entries.

## 3. A universal observer-safety invariant and its exact residual

The actual retrieval predicate is $\neg\mathrm{indexed}$; the Page part of
the actual search-pool predicate is $\mathrm{parent}=\mathrm{None}$.
For the distinct references $R$ occurring in $L$, define
\[
D(F,L)=\{r\in R:\mathrm{indexed}(r)\ne
  [\mathrm{parent}(r)\ne\mathrm{None}]\}.
\]
Both Page-output lists are obtained by filtering the same $L$. They agree
by reference identity/order exactly if $D=\varnothing$. The forward
implication does not silently assume unique occurrences: if $r\in D$,
one output contains every occurrence of $r$ and the other none, so their
identity-based multiplicities differ. Conversely if $D=\varnothing$,
the predicates coincide on every occurrence and the lists are identical.
Comparing only displayed IDs would not justify this inference.

The proved overwrite gives the **exact residual** for every add-index word:

\[
D_m=D_0\setminus\bigcup_{j=1}^m T_{a_j}.
\]

Every targeted reference becomes coherent (non-None string parent and true
flag); every other observed reference keeps its flags. This is immediate
from the single-action result and induction/set difference. In particular,
from $D_0=\varnothing$ all prefixes satisfy the comparison, with no
predeclared finite maximum. An exact unsafe witness from nonempty $D$
does not rely on probability or a test count. If a word eventually repairs
all of $D_0$, the first safe prefix is the first whose target union
covers $D_0$. Empty-member actions are possible, so repair is not guaranteed
from initially incoherent states under all arbitrary words.

**Mixed-action invariant.** From an initially coherent owner Page list,
assume every new incoming Page in an admitted add_page call is coherent at
entry. The admitted add_page prefix only appends the same Page reference and
updates $M$ at its display ID; the empty-keyword body is never run. Thus
all Page occurrences remain coherent. Actual clear rebinds each of the five
owner collection slots to a fresh empty collection; the new Page list is
empty, giving the invariant vacuously. Actual add_index_page preserves
coherence by the overwrite theorem regardless of changing or aliased maps.
Induction across the enlarged alphabet gives the invariant for **every finite
legal mixed sequence**, even with map overwrite, duplicated display IDs,
or clear. Every prefix of any indefinitely proceeding admitted trace
therefore has this local safety property, without claiming the actual app
can execute indefinitely. No finite probe establishes or bounds this proof.

Clear is not a global retirement operation: old held containers are unchanged
by that clear, and old referenced records can be reinserted into the new owner.
If a prior observer keeps a Page reference which is reinserted and indexed,
its fields change through that old alias. A lifetime guarantee across an
epoch therefore needs an extra disjointness/no-reinsertion/no-external-write
premise; we do not infer it from clear.

## 4. Exact coarsest sufficient future-safety quotient (fixed-map block)

This is the requirement-specific mathematical gain rather than a larger
catalog of source examples.

Fix $L,M$, ordinary finite types and the independently specified Boolean
query $Q$: whether the two Page reference lists agree after any given
finite word of add_index_page actions. Compare initial flag states by equality
of $Q$ for **every same admitted future action word**, including the empty
word. Set $P=R\cap\operatorname{im}M$ and $U=R\setminus P$. These are
targetable and unreachable owner references respectively, not display IDs.
The allowed finite member lists realize every subset of $P$ as the
intersection of a one-action target with $R$: choose for each desired
reference one preimage dictionary key. The set is finite, so this selection
requires no infinitary choice. No word can target a reference in $U$.

Define
\[
q(D)=
\begin{cases}
\mathrm{DOOMED}, &D\cap U\ne\varnothing,\\
D, &D\subseteq P.
\end{cases}
\]

**Sufficiency.** In the first case every future word leaves at least one
unreachable disagreement; $Q$ is always false. Otherwise residual
$D\setminus\bigcup T_a$ and $Q$ are determined by $q(D)$ and the action
targets. Equal quotients therefore give equal Boolean outcomes for every
word, including each prefix.

**Necessity.** A DOOMED state differs from every repairable state: select a
single word targeting all of $P$, which repairs the latter but not the
former. For two distinct repairable subsets $D_1,D_2\subseteq P$, take
$r\in D_1\triangle D_2$, relabeling if necessary so it belongs to $D_1$
but not $D_2$. One action with observed target $P\setminus\{r\}$
repairs $D_2$ and leaves $r$ in $D_1$. Thus no two different quotients
have equal future Boolean behavior. These arguments also cover empty
$P,R$. Since flags and optional parent admit every disagreement subset
independently on distinct ordinary Page references, the number of equivalence
classes is exactly

\[
2^{|P|}+\mathbf1_{U\ne\varnothing}.
\]

The quotient transition on an add-index action is DOOMED→DOOMED or
$D\mapsto D\setminus T_a$; the Boolean observer is true only at the
empty subset. The explicit class set need not be enumerated: compute
intersection/difference on the needed support. If there are 100 distinct
owner refs but only 2 targetable ones, the $2^{100}$ disagreement subsets
collapse to **5** future-Boolean classes in precisely this hypothetical
shape. With 100 targetable, no such compression is possible for this exact
future query: $2^{100}$ classes. Thus the algebra both identifies benefit
and proves a lower bound against optimistic compression.

For the different query "is there any future repair word?", only the
unreachable-disagreement bit matters, because one finite action can target
all of $P$. The Boolean future-query quotient is *not* sufficient for
exact result lists, parent values, ordered index append output, write
trace, dynamic add_page/clear epoch transitions, or arbitrary outside writes.
For the mixed alphabet we proved coherence preservation, not this coarsest
quotient. Distinguishing probes depend on the requirement and source-qualified
action domain, not on random sample selection.

## 5. Native mechanism qualification and source impact

The native isolated fixture uses actual extracted original dataclasses/store,
with synthetic records. Four small heap shapes include duplicated displayed
IDs, repeated object references, multiple map keys to one object, map-only
hidden referents, unreachable owner refs, and empty owner/map cases. 64
initial pair assignments × 13 representative words × 4 shapes = **3,328**
exact native endpoint comparisons with the summary, including an action
with 40 member entries and a 16-action word. All match the independently
implemented parametric summary, derived disagreement residual and grouping
law. Further **52** exact prior heap-IR trace comparisons match the ordered
write trace generator; these are not ordinary native side-effect traces.
The four tiny quotient instances have class counts 4,3,1,2 and 29 native
counterfactual repair/query comparisons. Native probes illustrate the
mechanism, not the proof for unsampled lengths. The mixed source probe also
checks 28 additional actions with actual PageStore, the duplicate-ID
dictionary behavior and clear/reinsertion held-reference witness.

Private controlled changes:

| Change | Generic endpoint rule | Mixed coherence | Actual independent query quotient |
|---|---|---|---|
| Drop parent write | remains admissible, source requalified | no; single-ref native counterexample | no |
| Set indexed=False | remains admissible, source requalified | no; single-ref native counterexample | no |
| Search pool also tests not indexed | old endpoint receipt unchanged | unchanged | comparison becomes identical predicates, old quotient theorem retired |
| Remove membership guard | shape rejected | not claimed | not claimed |
| Append inside member loop | shape rejected | not claimed | not claimed |

Native missing-key call for removed guard throws KeyError; native two
repeated-member call for append-in-loop appends twice. No attempt to recover
an invalidated universal certificate through finite replay. Actual filter
mutation changes only the observer theorem's source dependency receipt, not
the independent algebra or state-invariant receipt. The monitored assertions
are explicit scopes/semantic AST+source keys, not inferred whole-library
coverage.

## 6. What remains unknown

The theorem requires normal sequential admitted actions and ordinary types,
stable input values and structural container isolation. It does not prove
production scheduling/reentrancy/exception behavior, general Python syntax,
whole app correctness, async router or external alias frame, nonempty keyword
processing, resource-unbounded execution, or unqualified operations.
The user-facing consistency requirement here is a proposed local comparison
of the two Page filters; actual business intent and actual production
attainability of arbitrary initial flag states were not asserted. Source
admission is mechanically checked; mathematical universal results are
written proofs requiring independent review, not Lean/kernel-verification.
The mechanism can generalize to other lowerers only after their structural
and execution premises are genuinely proven.

Replay `PYTHONDONTWRITEBYTECODE=1 python3 run.py > /tmp/replay-parametric.json`
from this directory. Prior source adapters are pinned, checked and reused.
Two independent full semantic replays were byte-identical, 0.48/0.48 s real-time
on the Mac. They are tiny mechanism tests, not a production performance
benchmark. MANIFEST.sha256 seals all files.
