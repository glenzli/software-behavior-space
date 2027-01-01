# SBS Round17 — independently verified frame reduction without mandatory full IR enumeration

Private read-only experiment. Uses accepted Round16 Rust source adapter and Round15 actual source/compiler lowerer. No repo changes, Git mutations, native executable, app build, network or Codex. Stays on actual Shadow RAW denoise owned-record action at frozen revision cbc18af… and pinned exact live source. Existing source adapter genuinely parses storage with local syn and exact method with stable Rust1.96 runtime MIR. No general Rust or serde semantics claim. Here the mathematical target is more important than additional frontend breadth: remove unnecessary 4096-point enumeration on each query, not remove the proof obligation.

## Frame theorem and certificate

Let X = B^3 × {M} × U8 be the complete structural projected record (three bool fields present,bypassed,enabled; singleton model; arbitrary u8 amount), and a in B be the requested presence. We check equality of the entire returned record against an independently compiled contract, with no external effect. Let q:X×B → B^4 drop model and amount.

Cold source extraction derives exact typed acyclic runtime MIR CFG. Independent path checker re-derives every permitted primitive instruction from normalized IR: branch only on action, jump to known blocks, owned bool writes from action or literal, full returned-owner copy. Two action-specialized symbolic paths cover every block and return. For a fixed action, substitution proof by induction over ordered instructions shows returned postfield j equals the symbolic expression E_j computed by the path checker. In particular every omitted model/amount field is the original prefield unchanged; every retained Boolean output depends on the four bool coordinates only. Reusing original admitted MIR lowerer independently checks that normalized IR equals the freshly obtained exact MIR source evidence. Source certificate stores the complete symbolic paths, assignments, frame fields, multiplicity, four-coordinate support, exact source/MIR/IR digest. A missing/extra block, path cycle, type mismatch, hidden read/write or effect invalidates the claim.

A separate independent type/dependency checker validates contract expressions: prefield and typed action, bool literal, bool conjunction, exact fields/types/arity/domain/no effects. The two omitted postfields must be identity frames; any bool postfield reads only retained bool fields and action. Existing requirement compiler/evaluator is also reused independently in acceptance. For two states x,y with q(x)=q(y), all returned Boolean equalities have the same truth; both omitted frame equalities are true on both points. Therefore whole-record equality of implementation versus specification is constant on each q-fiber. For every q-value its fiber has size 256 (amount), singleton model; there are exactly sixteen q-values. Thus count of satisfying assignments = 256 × number of satisfying q-representatives, and similarly for violations. A representative with mismatch is a concrete valid typed witness and can be re-evaluated. This is an exact equality-of-returned-record proof for this observation/criterion, not a quotient that forgets observed amount values when exact amount output is requested.

Producer and independent checker each evaluate only 16 support representatives, independently check complete membership/cardinality and concrete counterexample, compare claimed counts, verdict and source/contract digests. No full comparison or old combined validation function is called in warm proof. Offline full IR comparison retained as regression only. Existing original compiler-byte source qualification performs 64 constexpr assertions (all 16 bool states/actions × amounts0/1/100/255) on exact isolated method; no native binary. These bounded assertions corroborate lowering, not proof of full typed domain in themselves; structural frame theorem establishes coverage.

Original actual contract proof: PROVED 4096 equal, 0 different; changed independent enabled-preservation requirement REFUTED 3072 equal, 1024 different. Both via 16 representatives per producer/checker, 0 full enumeration points. Offline complete4096 IR comparator performed separately for both, exactly agrees. Live source separately qualified and independently proved with equal counts but different facet identity. All source/method/IR/contract identity pin checks apply independently.

## Why hidden fields cannot always be ignored

Two controlled private Rust source edits genuinely compiled to runtime MIR and rejected by admitted parser: amount write (set to zero) and amount-dependent branch (clear enabled only when amount=0). Independent actual Rust compile-time assertions verify their outputs for a pair of states with same four bool coordinates (pre present=true,bypassed=false,enabled=true; action=false) but amount0 vs100:
- amount write: returned amount0,0; identity frame requirement passes/fails respectively.
- amount read/branch: resulting enabled false,true; original clear requirement passes/fails respectively.
- changed hypothetical contract requiring enabled=(amount==0), with unchanged original source: actual enabled false,false, required true,false, so fails/passes respectively. Old projection not sufficient. Unsupported contract operator correctly refused, not silently admitted.

Other checked negative controls: old proof under changed contract, forged frame/multiplicity, forged witness, proposed malformed contract frame write, changed source identity, simulated actual live bytes drift (private copy only), altered tool metadata fingerprint, altered strict tool digest. All rejected. Strict source/contract scope retained; no claimed product defect.

## Local warm source receipt and security boundary

In-process Session only; no persistent source proof/cache authorized. Cold qualification hashes 62 tool artifacts (compiler executable, existing syn executable, installed compiler driver dylib, target sysroot .rlib/.rmeta/.dylib), verifies no stat change during hashing, then obtains fresh actual source/IR and performs 64 compiler assertions. After cold qualification reverify file identities. Warm query checks exact source blob and SHA again, live bytes and HEAD facet if applicable, hashes registered adapter/accepted checker/requirement/result artifacts and this checker, checks exact tool dependency set plus per-file filesystem fingerprint (device/inode,size,mtime,ctime), checks in-process source and compiler receipt identities. This default stat lease is a declared trusted local environment assumption, not resistance to hostile concurrent privileged tool replacement or compromised OS/loader. Any normal file drift fails closed. Strict mode additionally rehashes complete 62 tool files per warm query; verify stat again after each file. It is available and checked empirically, with its larger cost explicitly reported. Neither mode claims race-free against an adversarial host. Source translation still depends on trusted pinned installed compiler and reviewed projection. Source qualification and contract proof remain distinct. Any new process or drift needs new cold qualification; source facets cannot be mixed. Warm query doesn't rerun compiler or enumerate 4096.

## Timing observation, not whole-system performance inference

Final bench.py measured 12 distinct declarative constraints on one freshly qualified actual fixed source, no answer memoization, randomized order across four paths. Both full IR and frame check compute same agreement populations; frame path includes producer + independent verification, full path one direct count. Median ms:

| stage | median ms |
|---|---:|
| cold source/tool qualification including hashes, MIR,64 constexpr assertions (3 runs) | 329.682 |
| frame query produce+independent check (12) | 0.3185 |
| direct full IR count (12) | 13.5922 |
| warm shared pin audit only (12) | 24.2593 |
| warm frame query incl pins (12) | 24.2547 |
| warm direct full count incl same pins (12) | 37.7695 |
| strict full cryptographic pin rehash (3) | 187.1699 |

Separate samples may have overlapping noise (do not subtract medians as if same exact run). Cold includes full tool material hash; both warm paths perform exact same source and file identity checks. Under trusted local stat lease and many distinct queries, actual scope shows a measurable warm count/check saving, despite pin overhead. Under strict rehash, tool verification dominates. No full application native, SMT solver or general system timing advantage. The source setup cost and manifest architecture matter separately from theoretical 16/4096 count compression. Timing naturally varies on replay.

Deterministic proof: PYTHONHASHSEED=0 python3 check.py > replay.json; compare results.json (pinned tool/source files must remain available). Two identical outputs verified. Timing separately PYTHONHASHSEED=0 python3 bench.py, not expected byte-identical. Only check.py, bench.py, results.json, timings.json, REPORT.md needed.
