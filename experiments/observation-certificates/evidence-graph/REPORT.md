# Long-chain source evidence graph: Vox script selection, private edits and stale-application guards

Round 21. Actual Vox sources; independently scoped source proofs and native
synthetic source-cut probes. New contribution is a typed, content-addressed
AND/OR evidence dependency graph with exact minimum requalification groups,
including an actual cross-contract counterexample. No app launch, Rust
compiler, model calls, user text/audio data, network, Git or shared edits.

## 1. Source-qualified chain and explicit unknown edges

Source pins are in pins.json. TypeScript AST qualifies the real
scriptText functions, ScriptWorkspace EditorView.updateListener's edit and
selection branches, ConversationPanel.send's captured selection/saved text
guard/forwarding, actual api.chat header fields, proposalIsCurrent and
sameDocument, and useProject.flush path/project guard. The scriptText and
listener arrow are actual extracted native TS/Node source; the send function
and api.chat are executed with synthetic React-like getters/setters, flush
result and mock invoke. The UI current predicate and sameDocument are native
isolated originals with synthetic ordinary JSON. The actual CodeMirror
library, React event scheduling, real project save and external model
invocation are **not executed**. Stub update positions and inserted text
are declared inputs, not proof that a production callback is reachable.

Rust uses the prior exact pinned token lexer to qualify complete narrow
byte_offset, Draft::new, proposal, project-id, assistant_resolve,
Project.save/lock/update/write bodies, exact selected replace-script
dispatch prefix and commit suffix, and assistant-chat project/version
prefix. These are conditional source-order/structure receipts, not Rust
runtime or general parser verification. Ordinary Rust UTF8 string semantics
are explicit proof prerequisites. Actual IPC representation, manifest
identity and version lifetime, validation purity and result validity,
project lock discipline, persistence/durability/acknowledgement and
assistant history-storage transactionality remain unqualified external
obligations.

The chain to the independent requirement "only the intended source
selection may change in a subsequently applied proposal" includes:

1. newline normalization and logical→stored UTF16 offset;
2. raw splice and alignment of editor logical doc with current raw text;
3. capture of selection against rawSource.current;
4. pin the raw text used at send against the saved text after flush;
5. forward saved project identity/version and effective selection to chat;
6. native project/version guard and UTF16→UTF8 scalar-boundary validation;
7. private selected replace and range carry across successful calls;
8. proposal base identity/draft, native resolve guard, lock/recheck version
   before project write.

The independently useful UI advisory gate is **not** the native stale guard.
Keeping these source and claim boundaries distinct is important: a failure
in an early map or pin need not invalidate the downstream stale guard,
but that downstream guard cannot repair editing the wrong yet otherwise
valid range. A save can occur before the conversation history write,
so full apply/history failure atomicity is not implied.

## 2. A real compositional failure despite locally correct normalization/map

Define N on raw UTF16 sequences by replacing a CRLF pair by one LF and a
lone CR by LF. Tokenize raw units left-to-right with CRLF as one token and
every other unit as a singleton token. For any logical boundary k in
[0, len(N(raw))], let M(k) be the raw length of the first k tokens.

**Exact map theorem.** The actual sourceOffset returns M(k) in the stated
domain. In its loop, maintain i = consumed raw units, extra = count of
collapsed CRLFs in those consumed tokens. The number of consumed logical
units is i-extra. The test i < logicalOffset+extra is therefore the test
that fewer than k logical units have been consumed. A singleton advances i
by 1, and a paired token advances i by 2 and extra by 1. Each iteration
advances exactly one logical unit; from i=extra=0, exit at k units with
i=k+extra, the exact M(k). In particular a logical boundary never splits a
CRLF token. The result covers arbitrary finite ordinary valid string length
within exact JS integer arithmetic; an out-of-domain offset is not
qualified. For k≤l in range, normalizing the raw slice [M(k),M(l)) gives
the exact normalized slice [k,l), because both cuts are token boundaries.
Supplementary Unicode scalar pairs are unaffected by CRLF normalization
but a UTF16 offset can still split such a scalar; native Rust must reject
that case rather than blindly index UTF8.

Now take the actual listener docChanged branch. It uses mapped offsets of
the **old** raw string, sorted nonoverlapping supplied change intervals,
and concatenates untouched raw pieces with inserted editor text whose LF
units are rewritten using insertionEnding(old) (first raw line-ending
token, or LF). For ordinary normalized inserted text, each inserted piece
individually normalizes to the editor insertion, and each unchanged piece
normalizes to the corresponding logical slice by the exact map theorem.
This proves *individual fragment* correctness and raw untouched-slice
preservation. It does **not** prove concatenation alignment.

In fact for finite fragments P1,...,Pn which individually tokenize as
above, remove empty fragments. Relative to concat N(Pi), N(concat Pi)
deletes exactly one of the two adjacent LF tokens at each original fragment
boundary whose left ends in CR and whose right begins in LF. A CR ending
a nonempty fragment could not have formed CRLF within that fragment; a LF
starting one is not preceded by CR within it. Their new adjacency creates
exactly one cross-boundary CRLF token. No other adjacency changes within
any fragment, and such pairs are disjoint. Thus by direct tokenization,
\[
|\operatorname{concat}_i N(P_i)|-|N(\operatorname{concat}_iP_i)|
=\#\{\text{cross-boundary CR--LF pairs}\}.
\]
Equality of the entire normalized output with the editor logical splice
holds iff this count is zero, given the stated normalized inserted text
and mapped source intervals. The iff follows because zero makes token
streams identical and positive changes their lengths. For mixed endings
the condition is genuinely nontrivial, not solved by M.

**Minimal real source mechanism counterexample:** old raw CR, X, LF
("\rX\n") normalizes to LF,X,LF. Delete logical X. The admitted native
listener returns raw "\r\n", whose normalization is one LF while the
mock editor result is two LFs. Its subsequent selection callback on logical
[0,2] emits raw UTF16 [0,3], beyond raw length 2. The sourceOffset
out-of-domain behavior is diagnostic only, not evidence of a valid
map. The actual native Rust boundary would reject such a range under the
ordinary UTF8/UTF16 contract. A second witness retains unrelated CRLF in
prefix, old raw "A\r\nB\rX\nC", and delete logical X. Editor normalized doc
has two neighboring LF units while the raw splice has just one pair at
that boundary. These are source-mechanism mock callbacks, **not a statement
that an actual CodeMirror event sequence triggers a persistent app bug**;
a real later parent resynchronization may change the situation. The
qualification gap is at this immediate callback chain.

There is an actual tradeoff: when the only new adjacency is untouched
lone CR and untouched LF caused by deletion, preserving both exact raw
pieces forces CRLF; it is impossible to simultaneously preserve these
raw bytes, perform the requested *empty logical insertion*, and retain
two logical newline tokens. A private fallback change intentionally
normalizes the candidate to the editor doc on mismatch. Under the
contract that editor doc is normalized and is the exact stipulated
logical splice, it guarantees callback raw→logical alignment, and on
match it preserves the original source splice. But fallback can change
unrelated raw newline encoding: for "A\r\nB\rX\nC" it emits
"A\nB\n\nC", changing the untouched A CRLF. Thus it is **not** a proposed
production fix for raw preservation. One could instead impose no cross-
boundary merging, reject/repair a boundary under a new contract, or
explicitly allow such newline representation changes. The original two
requirements cannot be silently conflated.

## 3. Downstream source obligations and independent counterexamples

Native byte_offset iterates scalar positions in a Rust str, testing the
UTF16 prefix length before consuming each scalar, adding len_utf16, and
rejecting overshoot. Induction on scalar count gives exact byte offset
for every scalar-boundary prefix and error for a mid-surrogate or
out-of-range logical UTF16 limit; the final equal-unit branch handles
the end. Draft::new resolves both boundaries and rejects empty/reversed
ranges. For valid raw text and aligned, nonempty scalar-boundary logical
selection, the composition of M and byte_offset selects exactly the
desired raw range. Strings containing unpaired UTF16 surrogates and
arbitrary JS↔Rust wire coercion are not qualified.

Two independent source changes demonstrate why the whole chain needs more
than this correct native boundary:

- Drop the extra count increment in sourceOffset (private alternative
  actual TS). For raw "A\r\nB", logical [2,3) should map to raw [3,4),
  selecting B. The mutated map returns [2,3), selects a valid LF byte
  instead, and the native byte-offset range arithmetic does not reject it.
- Drop only the send's saved-text comparison. Capture raw "A\r\nB"
  selection B at [3,4), then the mock flush returns saved "A\r\nC" (same
  project and a new valid saved version). Actual send rejects
  selection_changed; the private mutant forwards the same positions and
  new valid saved snapshot identity/version, selecting C. Native current
  project version and range guards cannot know the pre-flush intended
  character. Real send capture freshness before the flush and native
  transport remain external required premises, not implied by this example.

Private Draft replacement invariant: Let the checked selection split the
original byte string into prefix P, selected W, suffix S. In selected
vox_replace_script branch the source rejects format change, clones the
document, replaces precisely the stored byte range, sets new_range to its
start plus replacement UTF8 byte length, invokes validation, then assigns
self.document and self.selection on normal completion. Under ordinary
owned strings, validators without side effects on the old document,
normal evaluation and successful selected-replace calls only,
\[
\text{private text after each admitted replace}=P+W_j+S
\]
with range covering W_j exactly. Induct on replacements: the old range
covers W_j, the replace changes only those bytes and computes a valid new
range even for an empty W_j; successful commit preserves the invariant.
Reject before self assignment does not consume the old range under the
named frame. Arbitrary other tool effects/validation/panic are not
covered. This invariant is about the *captured native range*, so a
wrong-but-valid initial range remains wrong relative to the user's
intended selection.

Proposal creation copies the original manifest id/version/digest/before
and current edited Document. Native resolve requires proposed status and
compares id/version/digest/exact before to freshly read manifest, then
calls save(expected current version, document) if changed. Core save
validates, calls update(expected) which locks, rereads, compares version,
uses checked increment and writes. Conditional stale-write theorem:
if project identity stable, all writes use the same effective exclusive
lock, every relevant manifest change increments version without
overflow/reuse, and read/write contract is coherent, a successful
changed-document publication cannot use a stale version after an
intervening cooperative mutation. Exact-before check additionally
rejects mismatches at resolve snapshot. The later under-lock version
guard closes the intervening version-changing window; uncooperative
external writes, identity replacement/reused versions, lock semantics,
publication error/durability are not qualified. No-op apply may skip
project save, and history update is separate; no unconditional
"applied status = atomically changed project" statement. Native source
effect order is statically qualified only.

UI proposalIsCurrent compares id/version and two sameDocument predicates;
it is an advisory predicate over ordinary typed document JSON, not a
native authority. Private mutation drops UI version comparison:
stale-version same-before input becomes UI-current while **all native
resolve/lock evidence remains unchanged**. This branch must not poison or
be mistaken for the independent native stale-write certificate.

## 4. Typed AND/OR evidence planner (reusable tool, not row cache)

planner.py contains the generic mechanism. Each claim has exact identity
and contract type (conditional source theorem, derived conditional
statement, named finite diagnostic, or unqualified production effect).
Each recipe names its specific output claim and required premise claims
with exact contracts, source-fragment supports, immutable rule version
and optional requalification group. Validate the DAG, reject cycles and
type/unknown-source mismatches. Sources include semantic token/AST
fingerprints of the particular boundary fragments and canonical observed
values for named finite diagnostic facts, not just whole-file hashes.
Exact complete source pins separately establish which material was read.

A registered receipt binds output contract, recipe version, exact source
support tokens, group and premise receipt hashes. On revision, recursively
validate prior receipts against the current source and *current valid
premise receipts*. Changed source invalidates direct and transitive
dependent claims; unchanged source independent proofs remain valid.
A derivation recipe can be reused to rebind a conditional output for
updated qualified premises, but the old dependent receipt cannot be
presented as still live. A content-addressed forged receipt relabeling
finite diagnostic evidence as a universal map proof is rejected even
when its own hash is recomputed. Unknown production effect leaves have
no qualifying recipes; finite probes cannot fill them.

A newly planned group is **not earned evidence**. The planner separately
computes counterfactual closure if authorized groups later succeed;
source admission and actual checks must supply their receipts before
production registration. Rewriting a proof rule must update its rule
version; the sealed source/report provide the actual proof used here.
Current tool is a finite proof registry, not automated theorem discovery
or a proof kernel.

Define a plan as a subset of proof/check groups. A group has a declared
nonnegative cost, here one per source qualification or named fixture
probe invocation. Several outputs can share a group. For a given goal
set, closure from valid reused receipts and acquired groups repeatedly
adds admitted recipes with all premise claims and source tokens. A plan
is sufficient iff this least fixed point contains the required typed
claims. The primary optimizer searches exact group subsets, restricted
to ancestors of the missing goals. An independent AND/OR derivation
oracle recursively unions alternative premise group sets, dropping
strict supersets, and takes minimum union cost for all goals. In this
acyclic monotone registry both are exact: structural induction gives
every derivation's required group union; conversely each enumerated
union realizes those recipes; addition of acquired groups cannot
invalidate evidence. Superset pruning is justified by nonnegative
group costs and union monotonicity. This is a generic shared-group
minimum, not greedy sum of individual minimum plans. It is exponential
in worst case; a larger implementation needs scalable search/ILP or
decomposition, not an unsupported complexity claim.

Current graph has 34 typed claims, 31 recipes, 26 previous registered
receipts. Goal costs below are declared source/probe units, not elapsed
time. The conditional apply goal assumes no cross-boundary CRLF merging,
ordinary valid captured input, coherent snapshot and transport contracts
and cooperating lock/write discipline. The all-edits goal replaces the
no-merge assumption with fallback logical alignment. The combined raw
frame goal retains untouched raw slices. Stale native guard is its own
conditional subgoal, independent of UI/source offsets.

| version | retained / retired prior receipts | conditional apply requal | all-edits apply | raw-frame+conditional apply | native stale guard |
|---|---:|---:|---:|---:|---:|
| actual | 26 / 0 | 0 | unavailable | 0 | 0 |
| equivalent offset refactor | 16 / 10 | 1 | unavailable | 1 | 0 |
| incorrect offset | 16 / 10 | unavailable | unavailable | unavailable | 0 |
| fallback normalization | 20 / 6 | 1 | 1 | unavailable | 0 |
| send pin removed | 22 / 4 | unavailable | unavailable | unavailable | 0 |
| UI version removed | 24 / 2 | 0 | unavailable | 0 | 0 |

The equivalent offset refactor changes extra++ to extra+=1: all actual
native rows agree, but the old affected receipts are retired (not
automatically accepted by numerical agreement). One source proof group
requalifies its structural theorem and derived chain receipts can be
rebound; downstream native stale contracts need no such work. Both
mapping/capture finite diagnostics can be re-established with one
integrated select-only fixture probe: actual selection callback calls
the same offset function on the known A-CRLF-B boundaries and emits the
same pair as the direct mapping probe. Independent map and capture groups
would cost two. Full conditional apply plus these diagnostic claims
would therefore be 1 source qualification + 1 shared probe, not a
claim one finite probe proves exact mapping. All-edit fallback reuses
selection, send, native range/private replacement/stale logic, and
changes only the edit formula/derived alignment and raw-preservation
obligations. UI no-version invalidates its advisory proof but not native
authority. Send pin removed and wrong offset cannot be restored by
spending on unrelated valid contracts. Full production apply is
unavailable for **every** version due unqualified external leaves.

A second exact covering calculation for known adverse actual source
variants (finite diagnostic, distinct from universal proof) uses native
fixture differences. Across 19 detecting named cases, four distinct
variant-detection masks, minimum 3 probe invocations distinguish all
four behavior-changing private variants: one merge-delete listener
case detects the incorrect offset and normalization fallback, one
changed-saved-selection send case detects removed pin, one stale-version
UI case detects UI guard removal. Equivalent offset refactor has no
difference in any native row. These are minimum **within the declared
candidate probes and detection task**; neither count nor fixture coverage
is a universal assurance measure.

## 5. Exact mechanism comparisons and result boundary

Six source versions (actual, equivalent offset refactor, drop extra
increment, fallback logical alignment, remove saved-text gate, remove
UI version gate). For each, 86 mapping strings with every normalized
UTF16 boundary, 10 listener scenarios, 4 sends, 4 UI checks. **624**
source-cut result rows (mapping rows contain offsets arrays) match a
separate Python UTF16 token-splice/send/UI oracle. An additional 645
finite normalized-subselection/UTF8 scalar boundary model pairs check
the declared conversion relation; no Rust original execution. The
source surgery, matching adapter boundaries, diagnostic result values,
graph receipt registration, both exact planning algorithms, finite
detection cover and explicit witnesses are in the replay. All data
synthetic (no music/audio/text material used).

Replay from artifact directory:
node native.mjs > native-check.json (compare native-results.json);
PYTHONHASHSEED=101 PYTHONDONTWRITEBYTECODE=1 python3 run.py > check.json
(compare results.json). Two native runs and Python default/101/202
are byte-identical. MANIFEST.sha256 seals all outputs.

The parametric CRLF and replacement/guard theorems are written,
conditional mathematical proofs and source qualification, not a formal
Rust/Lean/kernel or full app correctness certificate. Unknown external
effects, actual UI reachability/selection synchronization, model
interaction, runtime Rust semantics, real persistent history, lock/IO
and transport remain UNKNOWN. No claim of production bug, deployed
fix or blanket validation coverage is made.
