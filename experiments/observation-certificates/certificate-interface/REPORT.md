# Minimal cross-language end-to-end certificate interface

Purpose: integrate the existing native SBS recognition, source/effect
front ends and exact region proof paths, not invent another encompassing
IR, renderer or solver. Treat each language's real source qualification
as its own authority. A thin typed evidence graph is sufficient for
dispatch, binding and invalidation; mathematical rules and front-end
semantics stay in their existing owners. This is a private compatibility
prototype consuming existing accepted or archived receipts, no shared
changes, Git, source compilation, native rerun or timing.

## 1. Small common receipt

A common envelope consists of content-addressed scoped receipts, not
a common AST or universal rewrite of prior artifact formats:

- format = sbs.certificate-node/1; kind selects SOURCE, SEMANTIC,
  OBLIGATION, PROOF, PROBE. schema is the versioned kind-specific
  payload schema, deliberately not inferred from a project/function name.
- scopeRef = exact independently declared typed scope identity. Scope
  payload states owner/resource and epoch/lineage when relevant,
  input/state domain and field interpretation, initial set,
  admitted actions/environment/external effect contracts, horizon,
  observation bounds and distinct authority limits. Scope is not a
  global product promise.
- payloadRefs = {artifact logical ID, exact bytes SHA256, selector,
  role} for typed existing payload, source/provenance, property or
  evidence. Identity of container bytes and canonical-content hash
  scheme both matter; do not substitute one for the other.
- checkerRef = {registered checker ID, program artifact ID,
  program SHA256, role}; requires = independently accepted predecessor
  node IDs; status = kind-specific result. Node ID = canonical
  digest of body. It is an identity, not a signature or automatic
  credential. The independent admission/checker registry establishes
  authority; a candidate cannot admit its own checker/premises by
  providing internally consistent hashes.
- Obligation is independently authored and versioned; its content
  includes property, target event or result, units/quantifiers,
  scope and horizon. It is not inferred from the solver's answer.
  An actual monitor compiler depends on that obligation when it
  creates pass/bad/unknown edges. Local operation semantics may
  be independent of a later property.

This is the intentionally small stable intersection. Selectors point
to original evidence with no duplicate payload reconstruction.
Keep language-specific parser/AST, source spans/declaration binding,
trusted compiler/primitive rules, actual aliases/ownership, normalized
operation semantics, result monitoring and proof algorithms as
discriminated payloads. One checker must understand its declared
payload kind; unknown ones fail closed. An optional typed cross-scope
transport/refinement receipt can authorize a bridge in a future
extension; current prototype requires exact equal scope for dependencies.
No "same name" or "same key type" cross-scope proof transfer.

## 2. Pipeline and status meanings

SOURCE: pin original revision, file/slice and recognized grammar,
frontend/checker version and actual source authority. Record typed
domain/initial state, environment, unsupported branches, provenance.
QUALIFIED / UNKNOWN / PENDING. An exact source identity by itself
does not prove semantic translation or effect closure; qualification
requires the actual registered source adapter. Unsupported source
or domain can decline graph entirely. Local syntactic/qualifier
status does not prove a theorem.

SEMANTIC: one of several independent evidence kinds:
- recognized local premise/site evidence used by native stage23;
- exact local mutex/atomic/serialized-epoch primitive operation
  relations with explicit frames/identities and ordered effects;
- scoped exact finite state transition or trace relation;
- exact typed monitored graph from a qualified relation plus
  independently stated obligation, including explicitly typed unknown
  cells. EXACT here means the normalized graph is exact as qualified
  model, NOT that unknown edges predict actual runtime results.

For each STEP relation payload common work needed by region proof
is typed fine state ID and actual source provenance, ordered action
ID and admitted environment (or explicit mask), live successor
only if exact closure and actual source return/continuation qualified,
source outcome (normal live/caught exception live/known stop/unknown),
ordered known effect journal plus typed source facts and reasons.
Monitor maps this to its own pass/bad/unknown/known-stop semantics;
first observed event terminalizes the *monitor search*, not necessarily
the execution. No standard compiler-level source syntax need be
imposed. Existing region format missing admitted cell→unknown; real
disabled/known stop requires explicit admitted mask/stop contract,
not absence/fake selfloop. Bounded depth requires per-start remaining
qualification; h out of scope cannot be promoted to safe. Preserve
fine observation and evidence/source IDs even if solver compresses.
Local identity premises/credit are not state graphs; they can support
specific registered theorems without synthesizing fake graph.

SEMANTIC exact/applicable/blocked/unknown/pending retained. Native
QUALIFIED = APPLICABLE to the local rule; contradicted premise BLOCKED
is not a product defect. For a normalized exact graph, typed unknown
is an explicitly represented lack of qualified outcome, separate
from absent SOURCE authority and unresolved proof computation.

OBLIGATION: independently DECLARED, own normalized ID/property
content and scope; node has no predecessor proof to avoid
circular "specification constructed from claimed answer." Explicit
theorem hypotheses are separate from its conclusion. A local source
qualification may admit many distinct obligations.

PROOF: independent rule-specific checker receives accepted semantic
evidence and independent obligation. Consequence PROVED_CONDITIONAL,
REFUTED_WITNESS, BOUNDED, UNKNOWN or PENDING, not automatic promotion.
Proving exact rank of a declared model is not proving safe application.
A sealed proof count/measure without its subject, event identity and
horizon is not substitutable into another rule. Counterexamples can
refute a universal claim if exact source/semantic/obligation/witness
binding is independently valid; finite successful tests alone do not
prove the universal statement. The prototype only imports supported
proof verdicts; it does not implement new theorem rules or all possible
refutation semantics (Theory registry owns those).

PROBE: separately observed isolated native/CPython check receipt with
matching source, exact fixture and execution scope. OBSERVED_MATCH,
OBSERVED_MISMATCH, UNKNOWN or PENDING. A finite point can corroborate
or supply a qualified counterexample witness, cannot substitute for
semantic proof. A probe-selection plan may cite a proof as design
provenance; the actual isolated observation's truth is not inferred
from that plan, and proof cannot accept its own prediction as native
evidence. This prototype distinguishes required logical dependencies
from such optional artifact provenance.

## 3. Reconcile actual native stage23 and other language evidence

Read-only pure stage23 qualify/check over exact archived TS+Shadow
records. Reconstructed all six record certificate families match
existing stage23 study. TS historical evidence uses sha(JSON.stringify)
rather than canonical-json seal; other study/shadow receipts use
their declared canonical seal. Do not rewrite old identifiers using
one new hash. Actual source re-extraction and native judge recovery
are upstream existing qualification, not rerun by this compatibility
pass. Imported source status is conditional on that existing archived
source authority, not fresh source requalification or newly benchmarked
native results.

Stage23 source record digests, contract digest, compiler/assumptions,
ordered premises, local/identity digests map naturally to references;
pipeline binding rules/context remain its own schema. localDigest
compares local formula, environment and release; identityDigest adds
declared key fields/domain/encoding/views. Neither alone proves same
source behavior across a revision; bind record/source, contract and
checker. TS book0 line296 has QUALIFIED local premises and whileHeld
PROVED in explicitly held-key scope; eventual release/progress remains
UNKNOWN. The actual C++ Shadow known slot recognition has
assert-absent caller precondition and unclosed gap, not a runtime
guard; local applicability/whileHeld remain UNKNOWN. Do not coerce
either into a globally admitted transition graph.

Rust Paint take_session: source adapter syn/lexical guard/type
qualification of standard Mutex/Option; exact local occupancy/ticket/
poison classes, concrete mutex and slot plus fixed no-replenishment
epoch. Numeric ticket equality is current key check, not owner or
cross-generation authority. Conditional linear credit induction proves
at most one successful take. Probe separately actual isolated generic
Rust source. Downstream commit/publication and external refill not
proved. Unsupported callback remains UNKNOWN.

Rust Shadow CAS: exact primitive strong compare_exchange and source
binding, concrete Arc<AtomicU8> allocation and fixed lineage,
monotone phase/status credit. Qualified terminal claim consumes one
credit; cancellation preserves it; first failure seeing Cancelled
only enters second phase. Count≤1 for same lineage under declared
no-reset/outside-writer microstep scope. Token wrap/lookup/ABA,
causal bridge to native stop/UI/publication and progress UNKNOWN.
This is NOT the mutex operation's theorem merely because both use
credit1, and not TS check-then-add pattern.

C++ Shadow foundation: root-accepted exact portable source/ledger replay
(pending archive at capture time). Same serialized concrete controller
object, fixed context epoch/job occurrence; generation and token
numeric guard do not establish hidden fresh identity across wrap.
Accepted terminal status/fail consume one credit; monotonic exact
typed progress-max and sticky cancellation/materialized-ready/frame
claims independently typed in original ledger, not generalized
concurrency or downstream materialization. The accepted scope is
serialized; no mutex/CAS claim added. Only this root-accepted
upper count statement imported here. Native probe separately.

C++ Shadow warmup: exact finite one-check contract graph, horizon1
only, passing self-loop encodes one complete contract check and not
source repeatability. C++ Shadow closed retry graph: true qualified
closed isolated error-only stub, distinct first-event monitor with
full post-state/journal, no production callback/worker guarantee.
Open success prefix adds typed unknown, proof is still exact rank
of this *model*; not identical safety result. Python embedding
partial-init original/open: exact scoped isolated CPython/typed AST/
independent source equations and catch-continue, specific monitor
same-identity retry after partial publication. Closed synthetic
identity aliases, exact ordered global writes, no model/fs/network;
unqualified external processor call typed unknown only if reached.
Neither Python model/worker identity nor actual external failures/
reentrant callbacks implied. Original and open graph rank proofs
bind their distinct monitored graph.

Region exact-distance proof: accept the common normalized relation
with terminal tags, then local lower-potential inequality on every
admitted edge plus finite-rank descending witness; no fine BFS needed
for numerical proof. Fine original action order for first witness,
fine graph identity/projection/source IDs preserved. Source-to-monitor
qualification and independent checker receipts remain dependencies.
Repeated query horizon within accepted scope can reuse distances
but recompute/rebind original observation/certificate/probe.
A different monitor changes semantic graph, not merely numeric goal;
explicit requalification required. The prototype does not itself
implement rank arithmetic or restart native verifiers; consumes
their exact independently accepted receipts and checks cross-binding.

## 4. Incremental invalidation and trust

Dependency graph direction matters. A source/code/tool revision or
assumptions/owner/epoch/action domain change invalidates all descendants
that rely on it. Changed obligation independent of local operation
semantics invalidates only affected proofs. If monitor compiled the
graph, obligation change invalidates semantic graph as well. Probe
observations remain observations of old source/fixture; any new use
requires compatible provenance, not automatic matching. Fine local
delta reuse (driver25/27) valid only after source adapter proves exact
unchanged relation/affected edges and scope; ranks/map or hierarchy
changes recheck their respective obligations. Unknown effects not
reclassified as no-op. Neither source-level stability nor old
mathematical proof follows from a matching function name/shape.

To support actual incremental performance, persist immutable
content-addressed predecessor receipts separately; a new proof can
reference prior verified source receipt if its domain/source meaning
unchanged. Existing monolithic archives bound full artifact hashes,
so repacking the same subobject may conservatively require fresh
reference binding. Scope payload does not intentionally bind
property-specific result bytes when source domain independent.
Optional exact subobject-content refs + verified transport can later
reduce redundant invalidation, but never bypass source/tool/monitor
qualification. Current same-scope dependency check is conservative,
does not infer scope inclusion or source equivalence.

## 5. Executable compatibility result (not new proof/native work)

The pinned compatibility fixture maps 10 groups/47 typed nodes:
two native recognition local cases, Paint, CAS, root-accepted C++
foundation, warmup one-check, retry closed/open, Python original/open.
All actual artifact/selector/checker byte refs resolved; actual
recognizer pure recomputation matches study families; region check
receipt binds correct archived artifact digest and exact graph digest.
Property declarations separately pinned in obligations.json.
Checker verifies kind-status prerequisites and exact scope / IDs /
artifact references, then reconstructs expected mapping from trusted
registered adapter inputs. Prior root accepted artifact authority
is a premise (C++ and Python pending archival write but root replay
accepted, imported from their exact portable private paths). No fresh
raw source extraction, compiler or actual app run. This is
compatibility and admission shape check, not a universal trust
registry implementation or theorem derivation engine.

Seven deliberate controls rejected:
- substitute a probe for semantic proof prerequisite;
- swap CAS scope into Paint claim;
- promote UNKNOWN Shadow local premise to proved;
- absent artifact selector;
- wrong checker version;
- proof pointer for different monitor/source graph;
- fully coherently re-seal a counterfeit token-as-owner subject and
  all descendant nodes. Generic structure alone permits a coherent
  self-seal, exact registry adapter reconstruction rejects it.
This last distinction is the important trust boundary, not a cryptographic
signature claim.

Logical descendant invalidation demo (same immutable fact nodes):
Paint SOURCE revokes source, semantic, proof, probe; obligation may
remain independent. Paint property revokes obligation/proof only.
Stateful retry monitor revokes obligation, monitored semantic graph
and proof, source authority reusable if separately requalified unchanged.
All explicit rule/assumptions/typed scope retained. No real edits.

Replay (read-only):
  node recognition-replay.mjs       # exact pure native qualifier replay
  node compatibility.mjs           # exact mapped receipts + controls
Default read roots are SBS_REPO_ROOT (~/lab/code-formalization),
SBS_CPP_ARCHIVE and SBS_PYTHON_ARCHIVE exact private accepted folders.
After root archives these files, set these two locator variables to
the corresponding archive directories with identical file hashes; no
re-pinning to make drift pass. Static pointers in pins.json explicitly
declare locator root and exact SHA. Prior receipt bytes, source
qualification and rule-specific checker registry must remain bound.
An immutable artifact locator can move without changing identity.
No source/code migration or timing claims.
