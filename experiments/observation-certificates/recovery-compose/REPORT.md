# Composable recovery receipts, retry bounds and revision-history ambiguity

Round 20. Actual Rhythm project persistence controller, storage boundary and
native project-save protocol. The question is recovery across two durability
channels, not another byte-stream rollback experiment. The artifacts are
private; no actual project, music/media material, app, network, Git, Rust
compiler or real storage service was accessed or run.

## 1. Source evidence and admission

Exact sources are pinned in pins.json: *src/project/persistence.ts*,
*src/project/storage.ts*, *src-tauri/src/project_io.rs* and installed
TypeScript parser. The AST qualifies and extracts source positions of guards,
awaits, owner writes and returns in the actual ProjectPersistence class.
Critical safe(), needsRecovery(), recover(), run(), flush(), saveTo() and
entire persist() body shapes are separately checked. The original class,
actual encodeProject, pathHeader, writeDocument and writeProjectFile are
transpiled and run in a small Node VM. Synthetic projects contain only a
tag, empty materials and ordinary metadata. Actual header encoding and
payload forwarding are executed, but invoke and recover are mocked; timer
callbacks are not fired except explicit controller calls. No real app or
media logic is imported. The independent Python oracle checks every native
source-cut output, including ordering, public status, exact local receipts,
returned Boolean, mock effects and injected events.

For the native Rust boundary we reuse the prior pinned narrow token lexer.
Complete token-body shapes for six source functions are checked and ordered
effects anchored, not a general Rust parser or runtime. In particular:

- revision returns metadata length + modified timestamp in nanoseconds;
  no content digest.
- write_document decodes actual path and optional expected revision header,
  accepts raw binary body and forwards expected to write_file.
- write_file checks expected at destination, writes/syncs an isolated
  temporary, checks expected again, calls persist, reads metadata of the
  written file, checks expected at destination **again after publication**,
  then constructs the returned ProjectFile.
- check_expected compares a metadata token, not content, and treats absent
  expected as no comparison. The second prepublication read and persist
  are distinct source operations. File-path conversion or postpublication
  metadata/check failures can occur after target mutation. No filesystem
  atomic CAS or crash durability is inferred.

Storage recovery source is inspected as a separate local transaction cut:
WeakMap material-key allocation precedes the database transaction; the
source queues getKey checks for referenced materials, puts those missing,
deletes obsolete previous keys and puts the recovery record within the
same readwrite transaction. oncomplete resolves, onabort/onerror reject;
db.close is in finally. Actual IndexedDB execution and transaction effects
remain external contracts, not native observations in this experiment.

## 2. Independent contract and receipt algebra

For this report define an *active epoch* in which:

1. project snapshots are immutable, a strictly increasing controller
   version identifies each changed snapshot, and initial versions/receipts
   are truthful. update's sameProject reference comparison is valid only
   under that immutability premise. No reset/suspend while a persist is
   outstanding, no version precision exhaustion, no reentrant status
   callback, and exactly the admitted source methods.
2. run admits one active persistence operation, captures its project
   snapshot/version, and awaited calls settle. The actual run sets running
   to its async persist promise and clears it in finally; synchronous
   callback reentrancy before that assignment is excluded.
3. A successful recovery acknowledgement corresponds to the passed
   snapshot and metadata actually committed in the recovery record.
   A successful file acknowledgement corresponds to the passed snapshot
   actually committed at its returned file location. Previously acknowledged
   relevant data remains valid until a qualified successor write. No
   untracked external overwrite of either acknowledged channel, no
   untracked alias mutation of immutable snapshots. A reject can be
   pre-effect or ambiguously post-effect according to the declared mock
   protocol; it does not authorize an acknowledgment update.
4. The recovery mock's commit-then-reject alternative is a deliberately
   *broader opaque-dependency* contract than a strict normal atomic IDB
   transaction with trustworthy commit acknowledgement. It is not asserted
   reachable from actual saveRecovery. We separately analyze strict
   recovery-reject-means-abort with known initial record and no outside
   recovery overwrite. Rust transport loss/postpublication failure is
   likewise an explicit alternative, not a production observation.

Let V be current project version, F the optional file receipt reference,
f the last acknowledged file version, and (r,R_f,R_d) the last acknowledged
recovery version, file receipt reference and dirty flag. Identity of file
receipt objects matters because needsRecovery compares references, not just
path/revision strings. The exact controller Boolean is
\[
\mathrm{dirty}=[f\ne V],\qquad
\mathrm{safe}=[F\ne\varnothing\land f=V]\lor[r=V].
\]
It is intentionally a disjunction of *content* receipts, not an assertion
that external file and recovery record both contain the latest metadata.
A recovery attempt captures file and metadata before its await; only
normal acknowledgement updates all three recovery receipt slots. A file
attempt updates F and f only on normal return. Error with changed-source
prefix detaches F only on implicit autosave. The second recovery guard
compares the snapshot version and its new dirty state plus current file
identity. These independently qualified source effects justify the
following conditional theorem.

**Receipt soundness.** Any locally acknowledged current-version branch of
safe() yields its corresponding actual committed current project content,
and the OR yields at least one recoverable route under the active-epoch
contract. The Boolean can be false even when a hidden post-effect
rejection left the version committed; soundness is not completeness.

Proof: at reset admission the known valid initial file receipt represents
its named project when clean; dirty initial file has no current-version
receipt. Induct on source events. update creates a strictly new snapshot
version, so old receipts cease to match that version. A persist captures
one immutable snapshot and never relabels it at acknowledgement: either
successful recover sets r to exactly the captured version and record
payload, or successful write sets f/F to exactly the captured version
and returned file. Reject does not create such an ack; detachment only
removes the file branch. The serialized sequence of persist snapshots has
nondecreasing versions, with both recovery attempts within a persist
using the same snapshot. A later source write to an acknowledged channel
can therefore only use that same current version when its receipt still
equals V at the observation time (or a newer version, which would invalidate
the old equality). The external retention/receipt premise rules out
unqualified overwrite. No reset is permitted to reuse a version for another
epoch. These facts preserve the content interpretation of each equality.
The source disjunction proves the claim, independent of the number of
previous admitted updates/attempts. It is not a theorem about actual
storage liveness when dependencies repeatedly fail.

**Stronger metadata guarantee:** !needsRecovery(V,dirty) identifies the
complete current-version recovery tuple locally, hence payload and passed
file/dirty metadata under the same ack/retention premises. Merely
recoverySaved (r=V) is insufficient. Example: first recovery succeeds
while dirty and file revision is r0; write acknowledges revision r1
and clears dirty; second recovery fails before effect. Both channels
contain current content, safe true and recoverySaved true, but recovery
record still describes old r0 and dirty=true. This is an independent
observable distinction, not a claimed bug in the deliberately narrower
API safe(). In the native mock source it is exactly reproduced.

For the storage-local qualified retry structure, assume unique stable
cache keys per immutable material reference, consistent existing key
payloads, atomic transaction commit/abort, and no unqualified overlapping
writes. Allocation before the transaction may change the WeakMap even
if database transaction aborts. Retry of the same immutable refs retains
those keys; the getKey test rechecks actual presence rather than trusting
cache allocation. Every missing key is put into the transaction, every
retained key already has correct immutable payload, obsolete keys
cannot delete current keys by the source membership guard, and the
record is committed in that same successful transaction. By induction
over the arbitrary finite key list and atomic commit, all record-indexed
materials are present at a successful return. Repeated aborted transactions
leave durable data unchanged under that atomic-abort premise, although
allocated cache keys remain. This supplies a local recovery-channel
contract only under the named assumptions; mutable material refs, key
collisions, partial transaction behavior and foreign writers invalidate
it. The 216 tiny independent model checks are mechanisms, not a real IDB
run or the reason for arbitrary-length validity.

## 3. Quantitative recovery/retry bound for the compositional controller

For each normally settling persist there are **at most 2 recover attempts
and 1 file attempt**. The first recover is conditional on the tuple
mismatch. The one file attempt is conditional on target and explicit path
or a dirty snapshot. A second recover is conditional on changed tuple
after that attempt; it can repair metadata, or retry first failed recovery.
The source has no internal unbounded retry loop at this level.

Consider an isolated flush invocation in the active epoch, nonreentrant
callbacks and no independent timer/run instigators while it is active
(it may await one already-running persist first, which is not counted as
its own initiated attempt). All IO settles; at most u actual version
increments occur during the invocation after entry. Each flush loop
iteration waits existing running if applicable, captures V, possibly
initiates one run, and either returns when V is unchanged or continues
only after V changed. Since every continuation witnesses at least one
strictly increasing version step, there can be **at most u+1**
iterations and no more than u+1 persist attempts initiated by that flush.
The bound for its initiated effects is therefore
\[
N_{\rm file}\le u+1,\qquad N_{\rm recovery}\le 2(u+1).
\]
This excludes the already-running attempt and explicitly not independent
timer starts or epoch resets. With no updates and independent failures
still pending, flush may return safe=false; it does not silently loop
until storage eventually succeeds. Repeated user flush calls are further
attempts; no fairness/liveness claim is made. Infinite updates or
nonsettling IO invalidate the finite bound.

Tight mechanism family: mock a new version during each of u write awaits
and then stop edits, make all admitted IO succeed. The old snapshot can
be saved before the new one; on every run the recovery metadata is updated
before and after write. For u=0,1,2,3,4 actual controller runs were
1,2,3,4,5; writes the same, recoveries 2,4,6,8,10, all final flush returns
true. Source induction supplies the arbitrary-u bound, not this finite
family. Explicit saveTo(path) returns wroteFile for the captured snapshot,
not safe() for all possible later edits; its caller must check current
version/dirty/flush separately. No UI caller inference is made beyond
this source controller cut.

## 4. Composing revision conflict with recovery: actual failure alternatives

Native source revision equality is an observation of length and mtime.
It is not an injective observation of file contents without an additional
contract (different equal-length content can share a metadata timestamp).
Even with an injective revision token as an assumption, the source
check followed by persist is not an atomic compare-and-publish. A model
external writer can replace content between the second expected check
and persist; publication overwrites that new content and post-check can
still confirm its own new token. The second check narrows a window but
does not eliminate it. A postpublication metadata/encoding/check Err
also need not imply a prepublication failure. Strong lost-update
prevention requires an external serialization/atomic-CAS or equivalent
history contract, not this local order alone. Actual concurrency
reachability and OS behavior unknown.

Concrete source-controller witness under the declared mock transport:
first recovery acknowledged, file write publishes current payload r1
but reply rejects. Local file receipt remains r0/fv old, safe() still
true via recovery. Next flush sends the exact old revision header r0;
native-contract mock rejects because destination revision is r1. The
implicit autosave changed-prefix branch clears local file, then the
second recovery writes file=null, dirty=true. Both flush return true
in this synthetic witness; disk still has current payload but the
controller no longer treats that path as saved. The controller cannot
distinguish acknowledgement loss from external source replacement from
its local error alone, and retry with stale expected token is not
idempotent success. The recovery route preserves current content under
its own retention contract. This is not a claim that real RPC actually
lost an acknowledgement. In a narrower contract where errors strictly
precede effects, the ambiguous-commit witness is excluded.

Two further exclusions matter:
- A synthetic reset during an old recovery await reuses the version 0
  for project tag99. The outstanding old snapshot tag0 then acks both
  channels with version0; actual controller safe/flush true while neither
  payload is current. **Epoch isolation is necessary.** No actual app
  overlap/reachability is asserted.
- External mock same-token file overwrite after ack, or external
  recovery overwrite after ack, leaves the respective local receipt
  unchanged but invalidates its payload. Here the other route still
  retains current content; therefore do not mislabel either single
  overwrite as a two-channel failure. This demonstrates why each
  channel's acknowledgment needs its own retention frame. If both
  qualified supports can be externally overwritten, OR alone is no
  guarantee. No real external writer was run.

## 5. Requirement-directed minimum probes

The independent requirement is the vector: requested target physically
contains current project, recovery payload contains current project,
recovery file/dirty metadata matches local current metadata. A file
locator's receipt and the requested SaveAs target are explicitly distinct
questions: in a rejected SaveAs, the new target may have been published
even while old file remains in the local controller. For the finite
declared scenario set, compare only cases with the same mode and same
entire local controller state/returns/status sequence (even stronger than
the UI-only observation). Cases differing in the independent physical
requirement create a hitting-set obligation: at least one selected
probe must give different values on the pair.

Eight candidate unit-cost query projections: physical file exists,
revision only, grouped file payload+revision read, payload equality,
recovery exists, grouped recovery payload+metadata read, recovery
payload equality, recovery metadata equality. These are *abstract
stable-read evidence contracts*, not actual application reads, and
grouped read cost is one operation by the declared probe model, not
empirical timing. The finite exact covering calculation finds **314**
unresolved local-equivalent pairs and minimum **2** probes: either
{read_file, read_recovery} or {file_payload_match, read_recovery}.
No one listed probe suffices. Explicit lower witnesses:
- Before-effect vs commit-then-reject second recovery with same file,
  same local receipts/errors, opposite recovery presence/current metadata.
  A file read cannot distinguish this pair.
- Before-effect vs publish-then-reject file saveTo with same recovery,
  same local receipts/errors, opposite physical new target presence/current
  payload. A recovery read cannot distinguish this pair.
- A separate same-token external overwrite has identical file revision
  but different content, showing revision-only is not a substitute for
  payload qualification.

Conditional narrower alphabet: remove recovery commit-then-reject
alternatives and outside recovery overwrite, retaining mock file
publication ambiguity and external same-token file probe. Known initial
recovery none and truthful atomic recovery ack/error imply actual
recovery payload and metadata determined by its local acknowledged
receipt (no hidden committed recovery effect). The exact finite cover
then has 35 unresolved pairs and drops to **1** probe, either file read
or file payload equality. This is the concrete reduction when one local
recovery contract is strong enough to compose. It does not assert that the
strict IDB contract has been established in the installed application.

For a different requirement, "no external overwrite history during the
guard/persist gap", **no complete endpoint projection of file and recovery
state plus local controller receipts suffices** under the declared
environment. Compare the otherwise identical control save and synthetic
intermediate external write after second check but before persist, then
ordinary successful publication. Both source-cut local states/statuses
and all final mock file/recovery data are equal. Histories differ by
that lost external update. Any deterministic endpoint-only probe has the
same result on equal endpoint data. A targeted intervention at that
source-qualified gap can falsify unconditional CAS assumptions with a
single external-change trace; guaranteeing absence universally requires
a qualified atomicity/exclusion/history contract, not more repetitions
of endpoint probes. The actual source gap is statically located; actual
production race is not proven reachable.

## 6. Verified mechanism, mutation and evidence reuse

The actual TS source under boundary mocks versus independent Python oracle
matches every result field for **384** rows (192 original / 192 private
overlay deleting only second recovery). Fixtures include 180 single-run
grid per mode plus retry, finite interleaved update bursts and explicit
frame/epoch exclusions above. Strictly scoped 189 rows per mode exclude
reset-overlap and two outside overwrites; conditional local safe is true
in 161 original /147 overlay, always backed by at least one current
located file or recovery payload in these admitted mocks. Safe=false
despite matching located content in 22/24 rows: witness of incomplete
ack knowledge with broad ambiguity. Counts are relation table
cardinalities, not production fault frequency.

Original/overlay safe=true and recoverySaved=true yet actual recovery
metadata mismatch occurs 8/33 rows in full declared model (including
explicitly broader failure contracts). Second recovery is not an
unnecessary duplicate effect. For metadata it strengthens the relation;
it can fail, and strong guarantee remains conditional. The exact
single-run, fixed-version grid permits reuse of common file payload,
file receipt and write trace; the later recovery source change
cannot change those effects under the declared no-interference frame.
Existing generic RowCache/query_update compare full and incremental
receipts exactly: 540 recomputed, 540 reused among 1080 cells; 68 recovery
metadata, 40 recovery payload and 14 safe values change, while file
payload/receipt/write trace are unchanged. This reuse is not extended
to outer repeated flush/changed versions where later decisions may differ.

Replay from artifact directory:
node ts-cut.mjs > ts-check.json (compare ts-results.json); Python:
PYTHONHASHSEED=101 PYTHONDONTWRITEBYTECODE=1 python3 run.py > check.json
(compare results.json). TS actual source/mocks and default Python plus
independent hash seeds 101/202 are byte-identical. All evidence is
sealed in MANIFEST.sha256.

Universal results above are written conditional proofs, not Lean/kernel
verification or real native disk/IDB validation. Source revision
tokens, actual IPC semantics, OS CAS/persist, storage crash durability,
IndexedDB abort/commit behavior, external windows, reentrancy,
snapshot mutation or version exhaustion and actual app lifecycle
reachability remain UNKNOWN unless separately qualified.
