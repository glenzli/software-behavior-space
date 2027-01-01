# Source-qualified typed effect dispatcher, stage 1

This private executable research prototype unifies three actual Rust/C++ source
experiments through typed semantic roles and a separate mathematical verifier.
It does not claim arbitrary source-code recognition, whole-application safety,
cross-epoch identity, external-call correctness, global liveness or product
production readiness. No production source was modified; no new compiler run
is needed for this replay.

## Pipeline and exact scope

1. Fixed, known source archives are checked against immutable manifest hashes,
   every artifact SHA/size, then their original offline language-specific
   validation and independent replay. Only exact freshly minted input
   identities confer source authority. Arbitrary model input, copied labels,
   ASTs with local role renamings and unregistered source snapshots do not
   inherit it. Source/AST proof provenance and previously archived native
   probes are distinctly recorded.
2. The dispatcher matches **operation structure and typed roles**, not app or
   method names. Three intentionally narrow supported schemas:
   - `mutex-optional-consume-fixed-epoch/1`: Rust typed Mutex+Option, exact
     lexical lock/error guard, presence/key predicate, destructive take.
     Eight comparison/occupancy/lock cells. Fixed physical mutex/one grant,
     no regrant or outside mutation; unknown callback, key/epoch remapping.
   - `atomic-monotone-terminal-claim-lineage/1`: Rust two-stage strong
     compare_exchange, exact state role pattern and approved u8 0/1/2 encoding,
     explicit AcqRel/Acquire; same Arc allocation premise, cancel prefix
     independently source-validated. Nine microcells, one conditionally
     impossible because same-object monotone modification and read-read
     coherence after failure Acquire observing Cancelled; no reset/writer.
     Neither FFI cancellation signal nor publication is proven.
   - `serialized-generation-token-status-epoch/1`: actual verified lowered
     Clang effect IR for serialized C++ owner, typed optional/generation/token
     checks, phase-membership helpers, max and sticky OR, terminal reset,
     separate fail path. 80 compressed role cells plus full native u8 phase
     partition and exact typed u16 max behavior. No reset/lifetime/wrap claim,
     no arbitrary concurrent C++ guarantee; hidden identity/encoded equality
     are explicitly separate. This consumes the already source-verified
     Clang effect IR; it is not a replacement C++ frontend.
3. Independently authored scopes and obligations plus a separate checker
   reconstruct complete admitted finite cells, compare mathematical properties,
   and derive local safety for arbitrary finite histories by credit conservation
   (initial credit 0/1 and admitted operations no new grant), or by monotonicity,
   admission predicate and exact frame. Recognition does not confer theorem
   validity. Unsupported source is UNKNOWN. Mutants may refute some properties
   without refuting other independent ones. Model-only inputs are BOUNDED and
   scope changes UNKNOWN. This is executable conditional mathematical checking
   with exact archived source bindings, not proof by a finite set of native tests.
4. A versioned content-addressed graph keeps SOURCE, SEMANTIC, OBLIGATION, PROOF
   and PROBE distinct. Node id is canonical SHA256 of its object excluding id;
   artifact and scope canonical bytes are stored as `payloads/<sha>.json` and
   `scopes/<sha>.json`. Empty selector is the root JSON pointer. SOURCE does
   not contain native observation payload; PROBE points to SOURCE;
   PROOF points only to SOURCE+SEMANTIC+OBLIGATION, or SOURCE+OBLIGATION for
   unsupported UNKNOWN. Content hash is identity, not trust. Structural
   verification alone is insufficient: trusted archive replay and full
   deterministic rederivation are also required.

## Actual case results

Nine actual source cases: each of Paint take_session, Shadow AtomicU8 claim,
Shadow C++ edit foundation has the original, a deliberately mutated source,
and one genuine unsupported source slice. Six recognized effect schemas;
three UNKNOWN (opaque callback, lookup-only handle, reset_context).
All three originals qualify their narrowly scoped local properties.
The ticket predicate mutation refutes admission while still conserving epoch
credit. The A->A terminal CAS mutation refutes linear consumption while the
prior-cancellation exclusion remains conditional. The generation omission
mutant refutes numeric admission and intended stale full frame while actual
rejection frame, max/sticky and fixed-epoch credit remain conditional. No
cross-epoch freshness or downstream claim becomes proven.

Graph: 82 unique nodes = 9 SOURCE, 6 SEMANTIC, 20 OBLIGATION, 41 PROOF,
6 PROBE; 55 unique canonical payloads, 4 independently declared scope payloads.
41 individual proof statuses: 16 PROVED_CONDITIONAL, 4 REFUTED, 21 UNKNOWN.
Separate native probes are archived observations, not rerun or used as proofs.
Sixteen recognition/authority negative controls include alpha role renaming,
scope widening, copied authority labels, tampered semantic rows, altered proof
status and false manifest pins; eight distinct structural negative controls
include a rehashed PROBE-as-proof substitution, scope mismatch, invalid status,
self/forward reference, wrong checker/obligation, duplicate node and unsupported
case upgrade. Proof receipt replay independently rederives serialized graph.

## Offline replay

Requires Node.js (structuredClone and findLast) and the three exact sealed source
directories from `archives.json`. By default use their recorded absolute paths.
If extracted together in another directory, set `SBS_EFFECT_ARCHIVES_ROOT` to
their common parent (retain exact directory basenames); manifest pins stay
fixed. No package install, network, compiler, source checkout or native binary.

Run from this directory:

    ./offline-replay.sh

This checks all sealed files against MANIFEST.json, runs an independent structural
graph verifier and all its tamper controls, then replays each pinned language
source archive and derives every certificate and its controls again, requiring
byte equality of both recorded results and the full graph. The source verifier
executes only previously sealed scripts the three fixed manifest pins authorize.
An external caller must authenticate this manifest hash before trusting this
local replay; hashes alone do not certify arbitrary supplied code.
