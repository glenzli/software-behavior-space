# TS source impact graph and incremental proof reuse across actual Paint modules

Dot-only local SBS research, 2027-01-01. This extends the preceding Wave C++/Rust source evidence cache with a *different language and actual app path*. Static inputs from Paint; private source overlays only. Live source unchanged. After parent granted low-resource operation, two tiny installed-TypeScript transpiles/Node VM evaluation replays plus lightweight Python validation completed sequentially, no app/webpack/Vite/native builds, no image pixel allocations, Tauri/DOM/IO or network, no Codex/Git/shared writes. System load before/after those operations approximately 3.15→3.19. Semantics and timing are separately recorded.

## 1. Real cross-module source root

Paint `src/editor/image-size.ts` exports MAX_EDGE=8192, MAX_PIXELS=64,000,000, and `checkImageSize(width,height)`, which throws its actual error message if either number is not an integer, out of range, or product exceeds the limit. On ordinary accepted number arguments and pristine Number.isInteger/Error semantics, the function normally returns undefined or throws, with no modelled mutable state. This is a real shared numeric guard, not a synthetic example.

The actual `src/editor/png16.ts` imports the numeric guard. Its real `encodeProfiledRgba16` starts with checkImageSize(width,height), then if rgba.length!==width*height*4 throws a different real error. The next operation allocates header memory; it and subsequent async image compression/IO are explicitly outside the admitted source cut. We isolate the two consecutive entry statements; width,height are exact numeric arguments and length is an observed ordinary nonnegative integer length, not a generated actual typed array. A throw in the real async function would reject its Promise; the isolated diagnostic observes the synchronous prefix outcome and its source origin, not actual external app behavior.

The installed exact TS 6.0.3 parser source hash is pinned (same compiler as earlier research). Lightweight createSourceFile parsing scans **109 actual TS/TSX files** (all source text hashes in pins.json). No TypeScript Program, full-project compilation or app import. Named local imports and named reexports resolved by exact relative paths; identifiers bound to a known imported root are checked for occurrence and conservative local shadow/alias ambiguity. Direct call syntax and its enclosing function/block and arguments are bound to source spans. Namespace/star/dynamic-import routes to identified roots would be unknown, not assumed direct. Scan is restricted to this TS/TSX source inventory, no arbitrary dynamic module resolution, analysis of external packages or full compiler symbol semantics.

Automatic source graph discovered:
- **13** imported root aliases, **3** named reexports in raster.ts.
- **15** actual direct checkImageSize call sites in document, openraster, PSB/photoshop, png16, project, raster, style-library, wide-color. Three nested/unanalysed control locations; the rest direct function-body calls. At *all* of these other callers, argument evaluation, header/async reads, guard reachability, later effects remain unknown except the specifically admitted post-argument-evaluation call cut. This is not proof other functions finish or do not allocate.
- **6** direct imported constant reads through the reexport in smart-object/frameForLayers and text/textImage (four MAX_EDGE and two MAX_PIXELS). The later consumer expression/control/effect of these reads is explicitly unqualified. A change in one such root identifies the dependent source functions as needing further analysis; an unchanged sibling constant read is not proof of whole function equivalence.
- PNG source owner has the one qualified composite guard prefix. It is intentionally not qualified as a general async function or entire PNG writer.

## 2. Automatic source→effect port and semantic dependency boundary

Finite syntax lowerer traverses actual AST for the numeric guard expression: typed number parameters, numeric export constants, direct typed parameter/observed-property reads, exact number literals, supported arithmetic/comparison/equality, pure short-circuit boolean and/or/not, pristine Number.isInteger, one guard and direct throw new Error(literal). Type checker rejects unsupported expression/operator, nonboolean guard, changed parameters or nonliteral error. Implicit normal return is represented by the typed RETURN tag, distinct from terminal THROW(message). The local PNG prefix is admitted only when actual resolved imported call is directly the first function-body statement and actual next statement is the finite supported guard. The next unsupported source statement is a separately pinned UNKNOWN boundary.

For exact declared ordinary source semantics, recursive evaluation of these expression nodes agrees with their standard numeric/boolean semantics; short-circuit is retained. Source program effects of this cut are only the observed return/throw, no proven real external sink. We do not assign arbitrary TS getters, proxies, overloaded methods or dynamic dispatch a guessed semantic value. Source argument expressions at direct call sites that use DataView fields or other owner objects are conditioned on already-observed numeric arguments; not lowered as their own source control or allocation.

Two qualified semantic stage keys:
- shared guard key = normalized source guard IR + the referenced constant values + declared observation/environment semantics;
- local PNG size guard key = normalized actual length condition/throw + its local observed bound.

Raw source file hash and UTF8 anchored source intervals are tracked separately. Caller port keys contain resolved origin route, root semantic key, exact argument expression and direct/nested control classification. A changed imported root therefore automatically reaches dependent port keys even if the calling function's own text did not change. A changed local condition affects the specific caller-prefix relation, even if its import identity stays unchanged.

The same language-neutral `RowCache`, checked boundary hash, and `query_update` implementation from the preceding C++/Rust incremental-source experiment is imported by exact accepted code SHA. A separate Python bridge independently reconstructs the generic stage reuse decisions and every composed observation from the supplied qualified TS source tables, verifies they agree with the TS driver and full replay, and rejects stale cache keys if semantic source/domain/observer changes. No second application-specific "common framework." The TS parser and native source evaluation form its registered source-side authority; neither a hash nor the Python cache alone proves real source semantics.

## 3. Private source edits and automatic impact graph

All edits are isolated string overlays on exact unique AST node spans with one file changed (no actual disk write). Every other source file remains byte-identical. The same frontend re-parses and derives new IR and dependency graph from changed source, rather than selecting semantics by edit name. Three comparisons (plus fail-closed controls):

| Source edit | Source/semantic effect detected | Automatic root impact |
|---|---|---|
| MAX_EDGE 8192→4096 (actual image-size export) | guard source body unchanged, referenced constant changes semantic guard key | all 15 actual call ports + 4 direct MAX_EDGE reads; 2 downstream constant-consuming functions remain UNKNOWN |
| actual PNG size multiplier 4→3 | local guard key changes, shared guard key identical | only local PNG composed prefix; 0 changed imported root call or constant port keys |
| comment-only before actual shared guard | raw file/hash/offset provenance changes, parsed normalized semantics identical | no changed semantic guard or port key |

The limit mutation deliberately does not alter the original literal error text; it is a counterfactual state predicate comparison, not a suggested product change. The PNG multiplier mutation is likewise no recommendation to alter actual image channel count. Every variant rebinds source provenance after fresh AST extraction. For comment-only raw source drift, prior semantic relation may be reused **because the same recognized AST/constant/typed scope has been verified**, not by applying an old raw-file receipt.

Two additional private invalidation controls: replace actual PNG call with an aliased function value (detected as function-value escape; no admitted direct source call); or put actual call inside an unanalysed conditional branch (shared dependency discoverable but prior straight-line prefix admission fails). No native execution of either unsupported variant, no false semantic safety claim. Unrecognised import/export mechanisms that could refer to a known root are separate unknowns; scanned inventory is not a full dependency graph of arbitrary dynamic app code.

## 4. Exact finite native/IR comparisons

Declared finite domain: 17 dimension samples (negative, zero, fractional, low and near 4096/8192/64M edges) independently combined = **289 width/height pairs**. Each adds several distinct nonnegative observed integer length values around 3× and 4× dimensions, zero/one/one-above as meaningful, yielding **1,252** observed width/height/length tuples. These are structural numeric fixtures only; no huge typed arrays or real images allocated, and no assertion they occur in the application.

For baseline and each edit, independent native scoped source program uses tiny transpile of exact original guard declarations/function and actual caller guard statements into isolated Node VM. No full module or app imported; observed `rgba.length` is supplied as immutable plain data (prerequisite of the model), no ArrayBuffer allocation or image. Diagnostic phase tag identifies which actual guard throws, not a business operation. Full route separately validates 289 shared guard rows, 1,252 local guard rows and 1,252 actual direct combined source prefix rows against neutral AST interpretation. Incremental route revalidates only changed semantic stage:
- limit: native shared guard 289 rows; all 1,252 local rows reused; compose exact checked outputs; 114 of 289 shared terminal observations change.
- PNG multiplier: native local guard 1,252 rows; all 289 shared guard rows reused; 437 local guard outcomes change, but only 300 combined prefix outcomes change. The others are hidden behind earlier shared rejections, not evidence local predicate is unchanged.
- comment: no native stage requalification; exact recognized semantic keys unchanged and source provenance refreshed. All 1,541 component rows reused.

Every full and incremental complete combined query table is identical for its corresponding edit; direct full combined source prefix confirms composition, and independent Python generic evidence bridge checks all resulting observation cells. No test count presented as app/model accuracy or universal runtime coverage.

Combined exact statuses on this fixture:
| Facet | shared guard terminal | local guard terminal | reaches next UNKNOWN allocation boundary |
|---|---:|---:|---:|
| original | 502 | 600 | 150 |
| limit | 1072 | 144 | 36 |
| PNG multiplier | 502 | 600 | 150 |
| comment-only | 502 | 600 | 150 |

The multiplier edit has identical aggregate result counts to the original, yet **300 exact input outcomes change**. Counts alone cannot characterize behavioral equivalence. Shared limit edit changes 570 combined observations. Source root dependency change is distinct from input rows on which actual value changes, and local changed rows can be masked at the ordered prefix. The generic bridge independently renews dependency cells only where selected qualified guard/local outcomes change, but all values are rechecked by a cheap full oracle; these are evidence/dependency counts, not a claim of proportional time savings. Reaching UNKNOWN boundary is not an encoding success.

## 5. Measured full/incremental cost, same scope

Both routes re-read/verify exact live baseline source pins, parse/re-index current source graph, qualify the finite source IR, and check the same combined conditional prefix relation. Full reparses all 109 sources, independently executes both native stages plus actual combined prefix. Incremental parses only edited file text (1), reuses immutable ASTs for the 108 identical file texts, rebuilds root graph, checks semantic stage keys, executes only new native semantic boundaries, then composes and validates complete resulting query table. No initial baseline qualification cost in either measurement and no Python independent bridge timing included. Therefore measured benefit is for repeated *already-seeded* evidence pipeline queries on equal scoped outputs, not general cold compilation or app speed.

| Edit | Full native rows (guard/local/combined) | Incremental native rows | Full trial #1 / #2 | Incremental trial #1 / #2 |
|---|---:|---:|---:|---:|
| limit | 289/1252/1252 | 289/0/0 | 160.41 / 155.08 ms | 43.90 / 42.29 ms |
| PNG multiplier | 289/1252/1252 | 0/1252/0 | 143.41 / 140.34 ms | 48.08 / 47.20 ms |
| comment | 289/1252/1252 | 0/0/0 | 139.98 / 139.20 ms | 38.53 / 37.10 ms |

Approximately 3.7× / 3.0× / 3.6–3.8× lower elapsed time in these two tiny trials, with alternate full/incremental ordering for the local-edit case. Actual measured stages and totals retained separately. Two trials are not a rigorous universal latency benchmark. Full/partial dynamic source graph outside scanned inventory, application build and actual encoding/DOM/IO not measured.

## 6. Replay and limits

    node static.mjs > /tmp/ts-static-replay.json
    cmp static-results.json /tmp/ts-static-replay.json
    node run.mjs --timings /tmp/ts-impact-times.json > /tmp/ts-impact-replay.json
    cmp results.json /tmp/ts-impact-replay.json
    python3 -B bridge.py /tmp/ts-impact-replay.json > /tmp/ts-bridge-replay.json
    cmp bridge-results.json /tmp/ts-bridge-replay.json

Standalone static parser and two tiny native + generic bridge replays finished byte-identically for semantic outputs. Timings naturally vary and intentionally excluded from semantic JSON hashes. Pinned source drift is refused. All actual generated JS runs in local isolated VM, no app runtime or source changes. Unknown source/effect boundaries remain visible; neither import graph discovery nor exact guard regression implies a whole-system software assurance claim.
