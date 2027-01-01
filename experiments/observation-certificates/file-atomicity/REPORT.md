# Partial writes, logical-prefix contracts and publication ambiguity across a source-defined file-stream boundary

Round 19. Real Paint source, not actual user data or file operations. New
boundary is failure/atomicity across the TS file-stream driver and its Rust
save-stream owner. Source proof separates physical temporary effects, logical
committed-prefix state, pending ownership, target publication and RPC
terminal. No app build, Rust compiler, Git, network, or real filesystem write
was performed apart from this private synthetic experiment's own artifacts.

## 1. Source-qualified effects and explicit limits

Exact pins in pins.json: Paint src/editor/file-stream.ts and
src-tauri/src/save_stream.rs; installed TypeScript parser pinned as well.
The TypeScript compiler parser extracts the actual appendFileChunks for-loop,
writeFileStream try/catch paths, cancelFileStream and filePacket; exact AST
statement/guard/await shape is checked. It rejects an unadmitted loop change.
The isolated actual TS functions are transpiled and run in a Node VM with
declared synthetic transport and packet-size metadata, **not** Tauri.
A separate original filePacket helper uses six synthetic bytes to verify
little-endian ticket/header encoding. Large chunk sizes are symbolic Blob
metadata, not allocated arrays.

For Rust, there is no native execution or AST/MIR compiler claim.
rust_cut.py lexes the source, matches the complete exact token bodies for
11 narrow routines, extracts anchored ordered effects, and conservatively
rejects additional effects or unmatched control. It qualifies the same source
ordering and early-exit structure but not opaque callees' runtime semantics.
Distinct typed IO/transport contracts are explicitly registered. Important
source facts:

- start has the busy/pending guard, creates temporary output in the target's
  parent directory, and inserts a Pending with length 0 and spool None.
  Temporary isolation from the target and actually empty new files are
  external contract premises, not filesystem observations.
- append: file_packet validates nonempty chunks within MAX_CHUNK, decodes
  ticket, locks/looks up pending, reserve checks logical capacity, calls
  file.temporary.write_all(&bytes) with early error propagation, **then**
  increments file.length. It does **not** seek/truncate.
- stage: reads offset from logical spool.length (or 0), reserve, conditionally
  acquires and installs a spool, seeks to the offset, then write_all, **then**
  increments spool.length. An error can occur after spool installation.
- take_file removes Pending; finish calls publish(take_file(...)?) in
  that order. publish refuses zero logical length, syncs, then calls
  NamedTempFile.persist(target). Cancellation removes only the pending
  registry entry and has no target operation.
- assemble rejects busy before taking Pending, but validates nonzero
  output length and spool availability **after the take**. It sets
  assembling and constructs AssemblySlot; its drop tries a lock and clears
  assembling only if successful. Bytes/range guards and writes occur
  before eventual publish. No partial branch reinserts the ticket.

These are actual source anchors, not proof of underlying OS atomic rename,
crash durability, lock reliability, real transport errors or real file IO.

## 2. Arbitrary-length prefix algebra: physical bytes are not logical bytes

Define a declared normal writer contract on an isolated temporary byte word
with cursor. On successful write_all(w), it writes exactly w at the cursor
and advances by its length. On error it may have written and advanced by an
arbitrary prefix p of w (including empty), without reverting those effects.
This is the allowed nondeterministic model, **not** a claim that every
error has a particular effect. A successful seek establishes the exact
requested cursor; a failed seek does not write file contents and the
and_then prevents write_all, but its eventual cursor may be unknown.
Sequential normal operations, no other writers, ordinary read/write offset
semantics, no arithmetic overflow, no alias of separate temporary/target,
no unexpected panic. Reserve admits $|w|\le L_\mathrm{limit}-L$ from
$0\le L\le L_\mathrm{limit}$. Each successful guarded increment preserves
that invariant. All assertions are conditional on these contracts.

Let W be concatenation of successfully logically accounted input words
(initial committed prefix included), and L its length. First consider the
actual append to an initially clean positioned-at-EOF temporary, with
initial physical word W. Assume subsequent admitted append calls do not
seek/truncate and each success/error has the declared sequential prefix
effect. Then for every finite sequence of guarded append attempts the
physical word is the ordered concatenation of actual success words **and
failed-write prefixes**, while W contains only successes. In particular,
\[
\operatorname{len}(\mathrm{physical})-L
=\sum_{\text{failed write attempts}} |p|.
\]

Proof by induction on calls. Reserve rejection causes no physical or logical
effect. On full write success both lengths increase by |w| and the physical
and logical words append w. On write failure the source early return skips
the increment, while the external write may have appended p. Cursor at EOF
is preserved in each case by the stated writer semantics. The base is a
clean isolated temporary. Thus a positive drift cannot be removed by an
ordinary later append retry; it is not in the source's logical capacity
counter. This shows full physical exactness of the success-word output is
not guaranteed even when logical capacity is maintained. A particular
logical prefix can coincidentally remain correct (e.g. failed bytes at the
end or identical token values), so we do **not** assert every positive
drift implies a wrong prefix. Counterexample: failed write "ab" writes "a",
then successful "d" -> physical "ad", logical length 1, expected word "d".
The actual front-end writeFileStream does not retry the failed append inside
the same invocation: it stops and attempts cancellation. The arbitrary
backend retry word is a separate capability-level admission, not a claim
that current caller retries it.

Now consider stage_file_stream_chunk. For ordinary spool creation into an
empty file and the seek contract above, the stronger invariant is
\[
\operatorname{len}(\mathrm{physical})\ge S,\qquad
\mathrm{physical}[0:S]=W,\qquad S=|W|,
\]
where S is spool.length. This holds after **every finite legal sequence
of attempts**, including reserve/seek/write failure and retries, without
requiring physical file length = S.

Proof: base S=0 and empty logical word, including before the first spool
is acquired. Reserve/creation reject causes no committed-prefix change.
On seek failure the content is unchanged and no write runs; the next
attempt seeks again. A successful seek sets cursor S. Any partial prefix
write at S changes no byte of [0,S), and error propagation leaves S
unchanged. A successful full write at S establishes the exact extended
prefix Ww, then and only then the source adds |w| to S. A residual physical
tail may remain beyond the new S if an earlier failed write was longer
than a subsequent retry, but cannot alter the new committed prefix.
This provides the inductive closure and does not assert full physical
rollback or transactional spool acquisition. Source range checks
offset≤spool.length and size≤spool.length−offset admit only this logical
prefix, not the stale tail. Both seek and write behavior are contract
assumptions; real storage corruption/exception conditions are unknown.

The exact observation requirement matters: **stage has conditional
logical-range integrity, but not physical failure atomicity**. For fully
accounted bytes, no need to observe every residual tail byte. For a query
about full file length, temporary contents, cursor or resource ownership,
that quotient is invalid. A private no-seek source overlay destroys the
logical-prefix theorem. The identical injected write plans (successful
seeks, no seek errors) now operate at the current physical cursor and
can repeat the append drift counterexample. Its actual Rust body is
statically recognized as the different boundary, not executed.

## 3. Assembler publication gate and resource frame

Actual assemble consumes pending ownership before testing file.length and
spool presence. Thus a failure can be target-safe but **not failure-atomic
in the pending-ticket space**, even prior to a byte write. Busy/missing
guards earlier have different effects. Given a sound admitted stage
prefix, nonnegative exact offset/size, and ordinary isolated output with
logical length zero and empty physical word, any admitted finite part
sequence that completes its guards and IO successfully yields the physical
output concatenation of the inline words and the selected spool slices.

Proof: induct on completed parts. Inline budget and capacity are checked
before its output write, and logical length increases only after successful
write_all. For a Range, the source's subtraction-form range guard gives a
slice inside the logical spool prefix; capacity is checked before copy.
Its positive COPY_BUFFER bounds each successful read_exact/write_all chunk,
and remaining decreases by that exact positive length, with no zero
progress. Induction on successful chunks gives the requested slice in
the output; the whole range's logical length increment occurs only
once all chunks have completed. Induction over parts then gives the
concatenation, including zero-size ranges. An IO error can have left a
physical prefix of the current part, but the source returns rather than
continues past the failing cut, so **publish is not called on any such
pre-publication failure**. Under isolation and no external target write,
the target is unchanged. This is not preservation of pending ownership
(which was already consumed), nor guaranteed deletion of all temporary
resources. After slot acquired, Drop clears assembling only under successful
lock; poisoning/abort/drop cleanup failure remains unknown.

The final publish has a separate gate: zero length fails before sync,
sync failure exits before persist, and persist is an opaque publication
effect. No assertion of target nonmutation is drawn from persist Err
without an independent filesystem/library contract. If persist succeeds
and the outer RPC loses the acknowledgement, the caller can observe
rejection although publication occurred. A cancellation after that
cannot remove the target, because the pending owner was already taken and
cancel contains no target effect. Actual reachability of this transport
history is not asserted; this is a declared alternative contract outcome.
Even for a pre-persist error, source ownership may already have changed.
No false universal statement "Err means no file publication" or "cancel
success means original target restored" is warranted.

The small assemble model's explicit alternatives include busy, missing
ticket, prewritten length and no-spool failure after take, range guard
after prior inline, range rejecting physical tail, capacity guard after
prior prefix, a partial range copy, successful concatenation, empty
output, sync failure, opaque persist failure, and Drop lock failure.
They are synthetic **contract-model** probes, not actual Rust IO.

## 4. Cross-language front-end driver contract

The actual TS source loops from offset 0 in 4 MiB increments, slicing
ordinary immutable Blob data (clamped final slice) and awaiting packet
encoding then each append invoke. For an exact nonnegative safe-integer
Blob size B and normal arithmetic/Blob slicing, the slices cover the
ordered word in ceil(B/C) calls for C=4 MiB; the loop prefix after i
successes has already completed the first i transport operations.
Induction on i gives this relation without a fixed number of chunks;
the JavaScript numeric/Blob admission is explicit, not an infinite
physical memory guarantee. A rejected packet or append skips all later
append/finish attempts. Only after the iteration finishes does the
source await finish.

The catch attempts cancel and swallows the cancellation rejection before
rethrowing the original error. With the declared contract that external
calls return settled promises rather than synchronously throwing or
never settling, the rethrown error is identical. The absence of
cleanup success information means a failed returned operation may still
have pending dirty temporary state. Once cancellation actually removes
the pending capability, the registry projection is different even if
the cancellation acknowledgement is lost; no reversal of publication
is implied. The target-frame guard applies only before publication or
with an independently established publication contract. Actual backend
Rust execution, IPC delivery/ordering and filesystem effects not qualified
by this mock remain unknown.

Private TS overlay removes only the catch cancellation line while
retaining throw(error). Native source-cut VM versus independent oracle:
144 declared plans per mode (0–3 chunks; packet, append-before-effect,
append-partial, append-after-effect, finish-before, sync-error,
publication-error OLD/NEW alternatives, post-publication loss, and
three cancellation outcomes). The physical side effects are *mocked*,
not inferred from the front-end source. All 288 source-cut outputs match
the declared independent model.

| Mode | rows | rejected | rejected/pending remains | rejected/target NEW | rejected/dirty pending |
|---|---:|---:|---:|---:|---:|
| actual cleanup | 144 | 135 | 28 | 18 | 6 |
| no-cancel source overlay | 144 | 135 | 84 | 18 | 18 |

Counts combine explicitly chosen alternatives, not probabilities or
native production failure frequencies. Both rethrow the same original
error in all 135 rejected rows of each mode. Cleanup improves the pending
capability projection under these contracts, but cannot change a
publication outcome. Some publication-error alternatives explicitly allow
OLD or NEW because the persist error contract has not been qualified;
the actual source does not imply either.

## 5. Independent finite model checks and incremental dependency effects

1170 finite attempts-word rows per append/stage/seek-removed mode (two
initial clean prefixes, lengths 0–3, eight synthetic write-outcome
types, guards). Independently checked algebraic success-word/length and
status recurrence in every row. No Rust native execution.

| Model | rows | logical-prefix violations | physical length differs from logical |
|---|---:|---:|---:|
| append | 1170 | 345 | 908 |
| stage with seek | 1170 | 0 | 623 |
| stage no-seek overlay | 1170 | 345 | 908 |

Actual stage's nonzero physical divergence and zero logical-prefix
violations illustrate the distinction; the written induction proves the
arbitrary finite-length contract, while the finite executable model checks
its mechanics. For a shorter retry after partial "xy" of "xyz" then success
"d", stage physical "dy" with logical length 1 and qualified prefix "d":
the extra "y" must be excluded from range reads.

Existing generic RowCache/query_update is reused with distinct typed
source/dependency receipts; the registered stage evidence is explicitly
mocked source evidence or finite contract-model evidence, not native Rust.
TS cleanup overlay shares the actual try/packet/append operation and
opaque-publication contracts; settled cleanup only affects pending
and cleanup trace. Full vs incremental tables agree exactly:
288 cells recomputed, 576 reused (135 changed trace cells, 56 pending,
0 error/target/logical/physical changes).
Rust seek overlay changes only its whole-body semantic source boundary.
For the fixed injected write outcomes (no seek errors), logical guards,
increments, spool allocation and success-word recurrence have equal
source effect premises; physical byte/cursor prefix obligations require
requalification. Full vs incremental tables agree exactly:
4680 recomputed, 5850 reused; changed prefix-validity cells 345,
physical/drift 732, cursor 774, no logical/guard/status changes. This
does not assert an actual runtime speedup or a guarantee for removed
seek-error behavior. A separate unknown mutation of Rust logical counter
is rejected by whole-body matcher.

## 6. Remaining unknown and replay

No actual source production error was demonstrated. Source order is
qualified statically on the Rust side and native-with-mock on TS.
Physical disk persistence/atomic replacement/cleanup destruction/crash
durability, lock poison, panic, transport acknowledgement semantics,
unbounded scheduling and resource constraints, actual state of any user
file, and external concurrent operations remain UNKNOWN. This distinction
is essential. The universal algebra above is a written mathematical proof
for explicitly typed external contracts, not a Rust/Lean/kernel proof or
a production safety claim.

Replay from artifact dir:
node ts-cut.mjs > ts-check.json (compare with ts-results.json);
PYTHONHASHSEED=101 PYTHONDONTWRITEBYTECODE=1 python3 run.py > check.json
(compare results.json). Both TS replays identical. Python default and
distinct hash seeds 101/202 are byte-identical. MANIFEST.sha256 seals
source, report, pins and outputs. No shared repository writes.
