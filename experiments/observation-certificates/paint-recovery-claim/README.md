# Private experiment: Paint current-slot consume qualification

## Source and question
Pinned Paint commit `6f740969ae0c6188e6845a9d62995f7890981669`, `src-tauri/src/recovery.rs` lines 136–142 (exact src SHA256 eac2405df23cf1240ed5f7d0c7e4250ebf577c9db61b5a4e70816b5e736b356d). Its generic `take_session<T>` transfers one owned payload out of one caller-supplied `Mutex<Option<(u32,T)>>`. We ask whether this function qualifies the typed fixed-resource/fixed-epoch theorem:

- **owner** the same concrete mutex/slot instance (not simply a numeric ticket).
- **epoch** from a given initial slot value until an outside writer replaces it.
- **identity** a successful operation requires the caller's exact u32 ticket to equal the currently stored ticket. This is not an assertion that the key authenticates a generation across reuse or wraparound.
- **atomicity** lock acquisition, occupancy/ticket check, destructive `Option::take`, payload move and release occur within one lexical guard's lifetime; mismatches, empty slot and poisoned lock return an error without writing the slot in this operation.
- **count** put credit 1 on Some, 0 on None. The only success transition consumes one credit, every rejected transition preserves credit. In every finite history without replenishment, `number of success_take events + current credit = initial credit ≤ 1`.
- **scope** the observable event is a successful *take*, not successful downstream commit/publication. No progress/fairness implication.

This exploits identity/atomicity theorem qualification, rather than deriving a claim from matching a text fragment or testing only a few requests. The current source really contains separate refill writers at recovery.rs L116 and L221, and take followed by commit at L244–245; the epoch and downstream frame cannot be erased. With the same numeric ticket reinserted in a new epoch, two successful takes are possible.

## Backend scope and evidence
`parser-effect.rs` is a private additive extension of the existing syn frontend at SBS revision 901d34b28f851c343c8d77e24d93ca81cadbe2df. The base parser's existing output marks this function generic and its local, closure, and calls opaque. The extension records a separate span-anchored effect AST, including try propagation, closure patterns, mutable bindings, calls, tuple fields and generic signature, without changing the original normalizer. Unsupported grammar is explicitly opaque.

`qualify.mjs` checks exact std imports, lexical bindings, narrow signature and *every* operation/branch. It extracts the state read/write footprint and the guard/control-flow/linearization witness. A separate closed transition verifier checks all eight classes (empty/present × equal/different exact u32 × normal/poisoned lock) against an independent contract, and verifies credit conservation. This establishes a finite-prefix induction from the recognized language primitive semantics, not a general Rust compiler correctness proof.

`probe.rs` compiles the verbatim AST-identified source in a std-only isolated test (no full app build). It exercises 12 single transitions, 484 short sequences/1704 calls, a 16-thread shared-slot test, explicit lock poison and a separate-epoch counterexample. Mutation `!=`→`==` changes exactly one expression in the same source slice; an actual mismatched key is wrongly consumed. The unrelated real `with_session` function is deliberately UNKNOWN because its arbitrary callback is not in the supported grammar.

Dependencies: original Paint blob, exact module declaration and Cargo edition, existing syn AST frontend/rustc toolchain, and four already-built offline rlibs. No package download or Cargo build. Output's `QUALIFIED_FIXED_EPOCH` status requires source, full AST, abstract transition verification and native isolated probe; a missing or unhandled premise is UNKNOWN, an explicitly reversed guard is PREMISE_FAIL. Do not conflate abstract relation coverage, concrete runtime sample checks, and enclosing application proof coverage.
