// Internal fixed synthetic archive intake. No source verifier or runtime input.
import {readFileSync,lstatSync} from 'node:fs';
import {ROOT,digest,sha,need} from '../src/qualified_cut/admission.mjs';
import {fixtureInputs,check} from '../src/primitive_effect/statement_certificate.mjs';
import {deriveSynthetic} from '../src/primitive_effect/statements.mjs';
import {join} from 'node:path';
const PROOF='experiments/ssa-statement/receipts/proof.json';
const SHA='7f8932f45ed2230546940227dc9f75f6b16af4c833bd83863f179134a193d134';
try{
 need(process.argv.length===2,'SYNTHETIC_READOUT_FIXED_ROUTE');
 const f=join(ROOT,PROOF),s=lstatSync(f);
 need(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=4194304,'SYNTHETIC_READOUT_PROOF_BOUND');
 const bytes=readFileSync(f);need(bytes.length<=4194304&&sha(bytes)===SHA,'SYNTHETIC_READOUT_PRIOR_DRIFT');
 const proof=JSON.parse(bytes),checked=check(proof),fixtures=fixtureInputs();
 need(checked.checked===true&&checked.seal===proof.seal&&checked.sourceASTQualification==='ABSENT_SYNTHETIC_NORMALIZED_FIXTURE_ONLY'&&checked.newActualRows===0&&checked.actualRuntime==='UNKNOWN','SYNTHETIC_READOUT_PRIOR_CHECK');
 // Withdrawal control only on the frozen variant's unique admitted clear site.
 // No submitted site roster, primitive semantics or source code is accepted.
 const clear=proof.derived.variant.roster.sites.filter(x=>x.role==='primitive:ClearOrdered');
 need(clear.length===1,'SYNTHETIC_READOUT_CLEAR_SITE');
 const withdrawn=deriveSynthetic(fixtures.variant,[clear[0].site]);
 need(withdrawn.sourceRef===proof.derived.variant.sourceRef&&withdrawn.scopeRef===proof.derived.variant.scopeRef&&withdrawn.paths.length===2&&withdrawn.paths.some(x=>x.status==='OPEN'&&x.frontier.sourceAnchorRef===clear[0].sourceAnchorRef)&&withdrawn.paths.some(x=>x.status==='COMPLETE_SYNTHETIC_CONDITIONAL_RESPONSE'),'SYNTHETIC_READOUT_WITHDRAWAL');
 const body={format:'sbs.synthetic-statement-readout-basis-check/1',priorProofSHA:SHA,priorCheck:checked,withdrawn,withdrawnSite:clear[0],actualRuntime:'UNKNOWN',newActualRows:0,currentSourceVerifierInvocations:0};
 const result={...body,seal:digest(body)};const out=JSON.stringify(result);
 need(Buffer.byteLength(out)+1<=262144,'SYNTHETIC_READOUT_BRIDGE_BOUND');console.log(out);
}catch(e){console.log(JSON.stringify({checked:false,reason:e.message,actualRuntime:'UNKNOWN',mayPromoteLive:false}));process.exitCode=2;}
