# Amendment: deterministic row-table receipt

The original seal was **not independently accepted**. Root replay differed
only in native_word_table_sha256 (reported root value prefix 54b04f3e0e).
The source calculations, graph signatures, mathematical claims, counterexamples
and other result fields agreed. The entire original artifact set was copied,
without modification, to private /tmp/sbs-astra62-dynamic-quotient-0101-original
before this amendment; PREVIOUS-MANIFEST.txt records its original full hashes.

Cause: mech_words iterated a frozenset A directly, and native comparison
records were hashed as an ordered list. Python hash randomization can change
the order of otherwise identical words; matching two initial runs did not
justify root reproducibility.

Original sealed results.json SHA:
b27175eeb47b1f22e4526622e15d877956875e03160dd8d4d9cb5087d7137669

Original native-word digest:
29f442996291310e0db1483951c4cd60df16295cbc2d1eec3000443c85f4cd21

Original unmodified code independently rerun in the original directory:
- PYTHONHASHSEED=101 native-word digest:
  7a209e5be25100e2f129ca50822368d6cf43149f33b7f7085e5ca97067b39551
- PYTHONHASHSEED=202 native-word digest:
  29f442996291310e0db1483951c4cd60df16295cbc2d1eec3000443c85f4cd21

No result field other than the table digest changed between these runs.
An independent digest wrapper over the original code's full 368-row list
sorted each entire row by canonical compact sorted-key JSON, preserving
multiplicity. Both original seed runs gave exactly:
4af40e6e75f8eb6b660cc837b488fa01535e6f75af6dd4a08c2e12affc127644

Amendment: explicitly iterate sorted(A); sort the entire comparison record
list canonically before hashing it. The canonical row digest from amended
code is exactly the independently canonicalized **original** digest above,
not merely the same record count. All other result keys/values are exactly
equal to the original sealed JSON. No transition, native test, fixture,
assertion, theorem or conclusion was changed.

Amended independent replays:
- PYTHONHASHSEED=101, 0.15s real, seed-101.json
- PYTHONHASHSEED=202, 0.15s real, seed-202.json
- default hash seed, default-replay.json

All three JSON outputs and results.json/replay.json are byte-identical,
SHA f60b4485b9872656e7a6443d5b1d9a401f89001805041e78350a3492f60f3e23.
Amended run.py SHA:
e80b0abde1c091d2e408b9bdccc4bdb6b1b70026789d59b5fc9cf772458752c8

Await independent root re-acceptance. No claim of prior acceptance.
