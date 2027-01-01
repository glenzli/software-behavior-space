# SBS composition support: when locally sufficient observations miss a shared owner

Dot-only research, 2027-01-01. Two actual separately source-qualified Wave language boundaries, linked by an explicit synthetic port/ownership contract. Private experiments only; no Codex, network, Git writes, Lean, application build, DSP/audio execution, product source modification or claimed product assurance.

## 1. Independent module semantics and the deliberately constructed composition

- C++ `apps/desktop/src/desktop_backend.cpp`, actual appendEffectChain: accepts an integer QVariant-like list q only when nonempty, length<=22, last token Master (4), every token a known unique enum; then appends one byte at a time to an existing owned destination d. On late rejection it may have appended a nonempty prefix before returning false. The destination's earlier contents are not checked by this source method.
- Rust `crates/echo-desktop-bridge/src/session.rs`, actual effect_chain_from_wire: lifts every byte of the **whole** slice into the known enum, then invokes actual `EffectChain::from_active_nodes` in domain adjustment.rs. That constructor checks complete input list shape, distinctness and last Master, then materializes an entire canonical 22-token record and count. It admits no unknown enum or duplicate Master.
- Earlier accepted source artifact independently qualified both fragments and typed `AssetAdjustmentWire.effect_chain: Vec<u8>` schema. Actual C++ caller lexically creates a fresh adjustment and checks append failure before further continuation. Neither this experiment nor earlier stubs establish actual CXX default initialization/ABI, complete real caller lifetime or durable scheduling. **We explicitly construct a synthetic composition with a possibly retained destination**, not an assertion that real caller reuses it or that Wave has a bug.

Define V as all valid active lists over the 22 enum values, Master last exactly once. Initial destination d is either empty or one whole previously valid list; request q is an exact integer list. The synthetic wire link sends the *complete post-destination* after a successful C++ return, not just the newly appended block. Rust does not execute if C++ rejected. Terminals carry origin; local append effects remain in the ordered journal on either kind of exit. The model assumes ordinary owned vector, no interfering alias/mutation, integer-only QVariant-like values, successful allocations, and exact typed byte adapter. The typed port metadata encodes both this identity and its limitations; it is not inference from similarly named fields.

Independent query D is the final status (normal canonical owner, C++ rejection or Rust shape/enum rejection). A second query additionally retains the returned value and ordered local append journal. A third also observes the complete local post-destination; this is a hypothetical explicit observer of the owned local vector, not a claim it actually escapes to a user.

## 2. The single missing observation, and its exact condition

For a valid q, the actual first stage returns true, appends exactly q and produces d||q. If d is empty, Rust receives q and returns its canonical owner. If d is a retained complete valid nonempty list, both d and q contain Master once, so Rust receives two Masters and rejects (whether also oversize or not). Therefore under the declared initial-domain guard:

    terminal_status(d,q) =
      CppReject         if C++ rejects q
      RustShape         if C++ accepts q and d is nonempty
      Value(canon(q))   if C++ accepts q and d is empty.

The first module's local accepted flag and exact new-block journal do not distinguish empty vs retained d. Independently validating the requested q at the Rust module is **not** validating transmitted d||q. The missing cross-boundary support is only the bit E=(d!=empty), on this precise initial-domain assumption. It is unnecessary to reconstruct all retained tokens for the status query.

Minimum illustrative pair: q=[4], d=[] versus d=[4]. Both C++ accept and both journal exactly append(4). The real resulting wire is [4] versus [4,4], so the actual Rust import returns canonical owner versus typed shape terminal. This is minimal valid request length1 and minimal nonempty complete prior-list length1 in the declared domain; native probes reproduce the exact distinction.

The assumption matters. When arbitrary prior vectors are allowed, d=[0] and d=[4] with q=[4] are both nonempty with same local result and journal; resulting wires [0,4] and [4,4] now give Value vs RustShape. Both raw source outcomes were checked independently. d=[0] is not a complete valid prior list and thus this deliberately wider pair is **outside the sufficient-bit domain**. The extra bit may not be promoted to arbitrary retained prefixes. A more general compatibility predicate or a newly qualified domain is required.

All-size symbolic consequence, independently of finite fixture frequency: number of complete valid active lists

    V = sum[k=1..22] P(21,k-1) = 138,879,579,704,209,680,022.

Over q∈V and d∈{empty}∪V the actual composite has V successful pairs and V²=19,287,537,658,817,929,274,271,414,912,687,625,920,484 RustShape outcomes, from the duplicate-Master proof. Counts match prior accepted prefix combinatorics; mathematical source-shape reasoning, not extrapolation from a sample or enumeration of enormous space. These are theoretical structural inputs to the synthetic protocol, not user states.

## 3. Exact native qualification and requirement-dependent support

Finite independent empirical fixture: all requested words of length0..3 over (-1,0,1,3,4,22,255), 400 choices including 10 valid complete lists; 11 prior destination choices (empty or one of these 10 valid lists). Exact 4,400 source pairs, not all production behavior. The prior pinned native adapter compiles the actual Rust import and typed canonical output once for every unique reachable C++ successful post-destination, 110 rows. A narrow actual C++ program checks all 4,400 source pairs plus the explicitly wider 2-row contrast; a separate private variant checks all 4,400. No application compilation. Original C++ body digest is independently matched against exact earlier accepted source-span hash; Rust source spans, literal source file hashes, result streams and generated native snippet digests are saved. The checker derives journal from the actual sequential push loop, and native poststate confirms exact retained prefix+new append sequence under ordinary vector admission; not a timestamp or app publication trace.

| Facet | normal owner | CppReject | RustShape | total |
|---|---:|---:|---:|---:|
| Actual | 10 | 4,290 | 100 | 4,400 |
| Private fresh guard | 10 | 4,390 | 0 | 4,400 |

Candidate channels: A=first-stage accepted, E=prior nonempty, J=ordered local append journal, P=full prior vector contents. Every one of the 16 candidate subsets is evaluated against the exact linked relation for each declared query; every insufficient subset gets a literal identical-observer/different-required-result pair.

| Query | Inclusion-minimal useful support, actual | Private fresh guard |
|---|---|---|
| Terminal status | {A,E}; alternatively {A,P} | {A} |
| Terminal/value/ordered journal trace | {A,E,J}; alternatively {A,P,J} | {A,J} |
| Complete local owner + above trace | {A,P,J} | {A,P,J} |

P is a richer observation and determines E; E is preferred when status or trace is the required query. Omitting A can conflate valid [3,4] and invalid [3,4,4] with the same append journal. Omitting J loses which partial appends happened on a rejected q and which canonical owner returned on success. Omitting P when observing the entire retained owner confuses different old contents with identical E, A and J. A Boolean return/rejection or same final canonical count cannot supply those missing observations. These are inclusion-minimal sets **within the explicitly registered candidate channels**, not a universal optimum over every imaginable state encoding.

The actual source has no local-clear event; terminal may retain appended prefix. The owner query reconstructs full post-destination from exactly the admitted ordered local_append journal and prior vector; source native poststates are separately compared. It would need a fresh effect algebra if a different operation could clear/replace, write through aliases or publish externally.

## 4. Change-local requalification, avoiding unnecessary downstream rebuilding

Controlled private mutation inserts a front guard `if (!destination.empty()) { return false; }` before the existing C++ checks. Under our proposed protocol this changes behavior on retained destinations; it is not a suggested product patch. It keeps the exact original Rust source, port type and source-side valid list rule. In the synthetic link a true local C++ return now implies a fresh destination, eliminating E from both status and trace support; full owner observation still requires P. For all valid lists symbolically values remain V, and previous V² RustShape outcomes now become CppReject, with source-local append suppressed.

Exact finite effect impact:
- 330 of 4,400 first-stage relation rows change, and exactly those 330 composed rows change; all changed pre-destinations nonempty.
- 100 rows change terminal origin RustShape→CppReject. Another 230 already-CppReject cases have partial local appends suppressed by the new early guard. 330 local journals differ (including the 100 changed-origin rows). Values and total success counts stay unchanged.
- All 400 empty-destination rows unchanged.
- New successful intermediate image is 10 exact vectors, a subset of the previous qualified 110. Retain all 110 Rust qualification rows, reuse the 10 reached rows; **zero new Rust rows requalified**, one total original Rust native pass for both links. C++ is independently requalified for each facet, source change invalidates its old receipt and all dependent link/query receipts; mathematically checked image inclusion lets unchanged Rust evidence be reused.

A negative control issues a genuine narrower Rust qualification covering only 109 old rows, withholding [4,4]. The actual composed link now has a missing intermediate qualification and refuses as UNKNOWN, not a fabricated Rust rejection. The controlled guard link still verifies against that narrowed domain because its image excludes [4,4]. This is a concrete dependency impact/requalification rule: requalify changed source and new reachable images/observations, not all neighboring modules merely because linked; don't silently reuse a proof if its port, domain or effect cut changed.

## 5. Operational common BIL and scope boundary

The new link.py wraps the actual earlier generic finite BIL Relation/Outcome/compose check and common trusted Issuer receipt discipline. Each stage binds source/type/domain/outcome/terminal/effect plus exact native/previous evidence; identical stage names alone cannot bridge ports. Source adapters register the checked finite rows; a link verifies complete stage evidence and successful image inclusion, then composes with terminal cut and ordered journal concatenation. The independent query is explicitly bound to the checked link and its admitted source observer channels, with a trusted row-table receipt. Arbitrary invented observations, historic source receipts, forged link certificates, hidden local effects, incomplete downstream rows, old query receipts under changed source or unqualified whole-app/durable observers are refused.

This is a reusable **operational validator of source-qualified link and observer fibers**, not automatic syntax lowering, a solver for arbitrary aliasing or infinite states, a production bug report, nor a general cross-app business reuse. The criterion for compositional adequacy is actual source output-port identity plus shared-state/effect sufficiency under independently declared requirements. The one-bit repair works for this scoped pair; no broader claim. Actual generated CXX ABI, arbitrary Qt coercion, lifetime/escape, session saving, async/DSP and real application reachability remain unknown. No source or shared repository modifications.

Replay from this directory on the connected Mac:

    python3 -B run.py > /tmp/composed-support-replay.json
    cmp results.json /tmp/composed-support-replay.json

All isolated native source/binaries are private temporary files and removed. Native replay uses only already installed rustc and Apple Clang; no external dependencies or runtime application. Earlier accepted source/validator artifacts are pinned and checked on every run.
