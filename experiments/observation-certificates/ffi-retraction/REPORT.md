# SBS: when does a requirement survive a real representation boundary?

Dot-only local research, 2027-01-01. Self-contained experiment outside both shared repositories. No application build, Qt, Cargo project, network, Lean, Git write or Codex. Two tiny generated source-fragment probes are compiled in a disposable directory with the installed Rust 1.96.0 and Apple Clang 21.0.0. Public result is a *scoped source-projection and native-value proof*, not a claim about all production control flow or a confirmed product bug.

## Claim (and why this goes past another language adapter)

An ordinary product type or a name match between Rust and C++ is not the interface. A serializer/decoder can collapse distinguishable inputs even when its two field lists are identical. Treat a boundary as a **partial normalization** with explicit rejects, an image invariant, and a proof of which observations descend to that image. This project checked this mechanism on a real Shadow boundary, not on an invented link between two signatures.

Take raw wire values W, successful inputs V ⊆ W, decoder D, compatible encoder E and N = E∘D: V→V. Explicitly prove N²=N; then C=image(N)=Fix(N). For any Boolean query q:V→{0,1}, the following are equivalent:

1. There is a unique h:C→{0,1} with q=h∘N.
2. q is constant on every N-fiber.
3. q(x)=q(Nx) for every successful x.

Proof: (1)⇒(2) by evaluation at equal images. (2)⇒(3) since x and Nx have equal N-image. (3)⇒(1) using h=q restricted to C; uniqueness by surjectivity onto C. For a query that fails this test, the **unique strongest sound answer from just an image c** is the set {q(x): Nx=c}; must=all and may=any. A mixed fiber containing contradictory preimages is a literal counterexample to exact recovery; no better answer can be justified by that image alone. On an externally justified input precondition P, compute the fiber ranges on P∩N⁻¹(c), not all V (empty domain is inaccessible, not success). The most permissive per-input assumption for preserving the *same* q before and after the boundary is q=q∘N; this is distinct from demanding the entire representation already canonical.

For arbitrary finite traces: if D(E(s))=s on canonical **physical** records and each action on that region returns a canonical record or an explicitly typed terminal, any number of encode/decode boundaries can be inserted or removed anywhere in a finite word of these actions without altering the returned record, terminal tag, or intervening pure measurements of that record. Proof by induction on the word: an identity hop changes no state, a success leads to another state where the premise holds, and a terminal ends the word. No claim of fairness or infinite progress. No assumption that a failed consuming setter returns an unchanged owner. A state outside this region or an action with an unverified effect is not covered.

The module laws.py only knows finite normalizers, fibers, Boolean predicates, and total retained value-or-terminal edges. check.py and evidence.py provide typed source data and independent native checks. This rule is not new algebra; its payoff is a checkable interface obligation that separates legitimate proof composition from silent information loss.

## Concrete source-to-source chain

All paths relative to Shadow. results.json records the exact seven source file hashes, 24 source-file slices (line bounds+sha256), two accepted SBS artifact hashes, generated probe source and native evidence stream hashes, and compiler versions. Wrong pins refuse evaluation.

1. C++ apps/desktop/src/backend/edit_types.hpp 414–422 types each member; backend/edit_settings_projection.cpp 522–526 exports five product members, 688–694 imports them. Separate named-field assertions on first direction and return-field equality on the other prevent a pair of cancelling permutations from passing the simple roundtrip test. Both checked on every typed wire point.
2. Rust crates/shadow-desktop-bridge/src/lib.rs 1753–1778 identifies typed FFI bool/byte ports. recipe_v1/ffi_adapter.rs 760–775 first validates model enum then constructs added(model).with_present(p).with_enabled(e).with_bypassed(b).with_amount_percent(a). Lines 793–806 export model and the actual public getters, not raw fields. Non-denoise fields are not part of the projection.
3. crates/shadow-domain/src/recipe/raw_foundation_denoise.rs 119–214: with_present(false) clears bypass and enable; setting enabled or bypassed true forces presence, false does not remove the node. is_present() is storage.present || storage.enabled for legacy data. with_amount_percent rejects >100. is_effective = enabled && !bypassed && amount>0. All these exact source bodies go into a native probe, not guessed from method names. A hand-written anyhow adapter maps outcome to only the original type of model/amount rejection, not its detailed error string. Model variant has unique wire ID 0.
4. apps/desktop/src/edit_preview_contract.hpp 96–102: G(p,e,b) = !p || !e || b. edit_detail_render_controller.cpp 359–372,374–407: both helpers call G with grade_stack_.raw_ai_denoise.{present,enabled,bypassed} in that order. Both have **other admission checks**: a true G is not a proof that work is scheduled. Source slices do not prove when/if a roundtrip occurs in the event loop.
5. Earlier accepted Rust MIR with_present and Clang predicate table at the exact same source file hashes independently agree (16 bool/action environments and all 8 gate inputs). This is not cold requalification of the entire old system. New experiments compile the isolated actual Rust methods/order/projected export plus the actual C++ field maps/predicate. No generated FFI, ABI, serialization, Qt, unrelated fields, whole-app traces, or arbitrary Rust/C++ support was claimed. Hashes pin source, they do not prove semantics.

## Exact finite evidence and symbolic conclusion

Represent wire state by (p,e,b,m,a) with 3 booleans, u8 model and u8 amount. There are 8×256×256=524,288 points. First validate m=0: 522,240 other cases terminate as unsupported model even if a is invalid. With m=0, 1,240 a>100 inputs terminate as invalid amount. The remaining 808 (=8×101) reach a value. For these, applying the above setters in their actual order gives

    N(p,e,b,0,a)=(p∨e∨b, e, b, 0, a).

This follows by substitution: with_present clears or retains initial e=b=false, with_enabled(e) then sets e and lifts p if e, and with_bypassed(b) sets b and lifts p if b; these setters and the final amount setter preserve previously fixed coordinates. E uses p∨e on the resulting owner; now e⇒p, so no new change occurs there. N²=N. The canonical representation predicate is p ∨ (!e ∧ !b); 505 points (=5×101) are fixed, 303 raw valid inputs change. Of 505 image fibers, 202 have size one, 303 have size two. The fixture compared full field results across every wire input, and also probed E on 2,048 independently constructed physical Rust records (3 bools × u8 amount, supported singleton model). Changing E.is_present() to a raw p read would pass all 505 canonical image tests but disagree on 512 physically representable records. This is *not* evidence those records arise in the UI.

The original C++ G does **not** descend from all valid raw wire inputs. G∘N = !e || b. It preserves the same before/after result precisely when p || !e || b; i.e. exactly 101 original weakly typed inputs (p=false,e=true,b=false and any a=0..100) flip. For each, the opposite observation at p=true,e=true,b=false has the same normal image. Strongest answers on C when raw origins are free: 404 must-true, 0 must-false, 101 mixed; may-true all 505. This is a source/interface information loss, **not** a production bug: those raw inputs have not been proved reachable in the app. With canonical inputs G is exact; no 101 uncertainty remains.

Different genuine policy edge: on C, !G equals e&&!b while the Rust renderer’s is_effective additionally tests a>0. They agree at 504/505 canonical inputs. At (p,e,b,m,a)=(true,true,false,0,0), the C++ predicate denies warmup while Rust returns ineffective. A native test proves one can construct exactly this object via added(single_supported_model).with_enabled(true).with_amount_percent(0); physical and encoded fields are verified. Distinct policies may intentionally disagree. This is a candidate product decision, not a claim that the complete warmup routine ran or a suggested patch.

All 505 canonical input states × 262 edit parameters were actually replayed (six bool setters plus all u8 amount assignments). 54,035 canonical successes and 78,275 tagged terminal invalid amounts; total 132,310 edges. For each success, the independent Python evaluator and original Rust source agree on the *physical owner*, projected wire flags, amount/model and effective predicate. D(E(s))=s on C was checked using both decoded physical and encoded results, not just one-way equality of wire bytes. Thus the above arbitrary-finite-word induction applies to this sub-API. No timing benefit claimed; the exhaustive native oracle establishes this instance, while the symbolic law states why no enumeration of sequences is needed.

## Controls matter

In a private native-source counterfactual only, we moved with_present to last before with_amount_percent during Rust decode. Both versions remain idempotent and have the *same 505 fixed points*. Yet they differ at 303 valid inputs; current output and mutant differ in C++ guard value at 101. Example input absent+disabled+bypassed=true, amount=0: original creates a present bypassed node, mutant's final remove clears bypass. Thus a generic “test roundtrip twice” or equality of canonical counts would bless a materially wrong port transformation. Case-specific preservation of e,b,m,a must be separate evidence. Six additional negative controls reject non-idempotence, missing image state, missing API row, noncanonical API successor, claiming all-input exactness for G, and promoting the reordered map to the original contract.

## Replay

From this directory on the connected Mac:

    python3 -B check.py > /tmp/sbs-ffi-retraction-replay.json
    cmp results.json /tmp/sbs-ffi-retraction-replay.json

Two runs independently regenerated, compiled, executed and deleted the tiny native fixtures and yielded byte-identical results.json. Both SBS/Shadow repositories remain read-only. SHADOW_ROOT and SBS_CERT_ROOT can override checkout locations; content must match the frozen pins. Includes no native executable, original application sources, network dependencies or signed third-party data in the delivery. All scratch probes are scoped to the temporary directory and closed before returning.
