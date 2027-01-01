# Portable offline replay (no rustc, compiled objects or external services)

Run from this directory:
```sh
sh offline-replay.sh
```

The script runs three pure Node programs which:
1. Verify the exact archive manifest, all file hashes and six source boundary excerpts.
2. Re-evaluate the AST grammar and source-span evidence of the actual fixed Paint function from the sealed AST snapshots, then regenerate and check the exact symbolic eight-cell relation and accepted/failed/unknown outcomes.
3. Re-evaluate the typed causal ledger, independent finite-prefix induction check and six tampering controls.

All native compiler and runtime evidence is a **stored receipt of prior actual isolated execution**. Binary SHAs and exact flags are recorded, not included. Offline replay validates the receipt's integrity and expected counts; it does not rerun Rust, verify the compiler's correctness, prove a binary came from its source solely by a hash, or prove the entire application's behavior. Native replay requires separately rebuilt pinned artifacts, granted compiler capacity, exact local dependencies and a fresh gate. The portable qualification is conditional on std primitive semantics and a fixed isolated slot epoch. No network or project repository is needed for offline replay.

Exact source excerpts and their provenance are in `source-boundary.json`. Full small Rust module and crate root/Cargo sources are included to permit source-span/binding rechecks; they came from pinned Git blob objects, not the evolving working tree. The independent review found no conflation of identity, generation, conservation or downstream effect. The deliberate guard reversal violates **matching-ticket permission**, not credit conservation. Keep this distinction.

The native original compilation/receipt and negative controls: 12 single cases plus 484 sequences covering 1704 calls; 16 concurrent calls with exactly one success; explicit poison rejection; one mutated mismatched key consumed; same numeric ticket in two distinct epochs gives two successes. It is not a benchmark.
