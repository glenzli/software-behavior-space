// Fixed archived mathematical replay only. Never call the source qualifier or parser.
import {openSync,closeSync,readSync,fstatSync,lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {digest,same,sha,need} from '../src/qualified_cut/admission.mjs';
import {buildRelation} from '../src/symbolic_roster/roster.mjs';
const ROOT=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const PY='experiments/python-qualification/receipts/proof.json',TS='experiments/typescript-qualification/receipts/proof.json',SYM='experiments/symbolic-roster/receipts/proof.json';
const fixed={
 [PY]:'76c36fbf1bb2d8a6be2264dcb8cc71a9dc0daa56dc8cc9eee37112fab1252efc',
 [TS]:'e7a018673ec2d13f1cfa445a77ad3aa70606ab8cd07a12ee05a42fd16b9d0124',
 [SYM]:'a325ae1b2d8df60e2f1aa312c1ecabde1bf15edf01cdf308f9244c54d0a9a959'};
const LIMIT=8*1024*1024;
function bytes(p){
 need(typeof p==='string'&&/^[A-Za-z0-9_.\/-]+$/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'),'ARCHIVED_CALL_RELATIVE_PATH');
 let path=ROOT;for(const part of p.split('/')){path=join(path,part);need(!lstatSync(path).isSymbolicLink(),'ARCHIVED_CALL_SYMLINK');}
 need(realpathSync(path)===path,'ARCHIVED_CALL_PATH_BINDING');const fd=openSync(path,'r');
 try{const f=fstatSync(fd);need(f.isFile()&&f.size>0&&f.size<=LIMIT,'ARCHIVED_CALL_FILE_BOUND');
  const b=Buffer.alloc(f.size+1);let n=0;while(n<b.length){const d=readSync(fd,b,n,b.length-n,null);if(!d)break;n+=d;}
  need(n===f.size&&n<=LIMIT,'ARCHIVED_CALL_BYTE_BOUND');return b.subarray(0,n);
 }finally{closeSync(fd);}
}
function checked(name){const b=bytes(name);need(sha(b)===fixed[name],'ARCHIVED_CALL_RECEIPT_DRIFT');const p=JSON.parse(b);
 const {seal,...body}=p;need(seal===digest(body)&&p.liveRuntime==='UNKNOWN'&&p.mayPromoteLive===false,'ARCHIVED_CALL_RECEIPT_SCOPE');return p;}
try{
 need(process.argv.length===2,'ARCHIVED_CALL_FIXED_ROUTE');
 const py=checked(PY),ts=checked(TS),sym=checked(SYM);
 need(py.seal==='18440f5a27f8887302a2761eb6424ca0abbb2d63feebaad1fd6e8e18dd313721'&&ts.seal==='e41d77ee0dcd50047e7aff9281fc0793f68c23aa4a64b06aeb416a7742e5498e'&&sym.seal==='62a510efb27fb92454ecf0f54cc77f2b582382cc23c64bd0c12afc8a4fbb272c','ARCHIVED_CALL_FROZEN_SEALS');
 const pins={...fixed};
 for(const p of [py,ts,sym])for(const source of [p.tools,p.sourcePins,p.archivePins??{}])for(const [n,h] of Object.entries(source)){
  need(!Object.hasOwn(pins,n)||pins[n]===h,'ARCHIVED_CALL_PIN_CONFLICT');pins[n]=h;}
 for(const [n,h] of Object.entries(pins))need(sha(bytes(n))===h,'ARCHIVED_CALL_TOOL_OR_ARCHIVE_DRIFT');
 const cases=[];
 for(const provider of [{language:'Python',receiptPath:PY,receipt:py},{language:'TypeScript',receiptPath:TS,receipt:ts}])for(const {id,relation:r} of provider.receipt.relations){
  // buildRelation consumes only a previously qualified fixed relation. DO NOT
  // call symbolic_roster.admission.load or either source checker.
  const x=buildRelation(provider,id,r),old=sym.relations.find(z=>z.id===id);
  need(old&&same(x.serial,old),'ARCHIVED_CALL_SYMBOLIC_ARCHIVE_REPLAY');
  const generated=new Map(x.expanded.map(z=>[z.pointRef,z]));
  need(generated.size===x.expanded.length,'ARCHIVED_CALL_GENERATED_POINT_DUPLICATE');
  const rebuilt=r.rows.map(z=>{
   if(z.status==='UNKNOWN'){
    // buildRelation independently checked exact OPEN reconstruction in this
    // same scope, with no decorated complete row or outcome supplied.
    const a=x.serial.openPoints.find(k=>k.pointRef===z.pointRef);
    need(!generated.has(z.pointRef)&&a&&a.rowDigest===digest(z)&&z.outcome===null&&z.exit===null&&z.journal===null,'ARCHIVED_CALL_OPEN_ROW');return z;
   }
   const a=generated.get(z.pointRef);need(a&&same(a,z),'ARCHIVED_CALL_REBUILT_ROW');generated.delete(z.pointRef);return a;
  });
  const relation={...r,rows:rebuilt};need(generated.size===0&&same(relation,r)&&x.serial.identity.sourceRelationDigest===digest(relation),'ARCHIVED_CALL_EXACT_RELATION');
  cases.push({id,language:provider.language,sourceReceiptSHA:fixed[provider.receiptPath],sourceReceiptSeal:provider.receipt.seal,
   serial:x.serial,relation,generatedConditionalRows:x.expanded.length});
 }
 need(same(cases.map(z=>z.id),['shadow-orientation','shadow-matrix-unsupported','paint-selection','paint-mixed-carrier','paint-dom-unsupported'])&&cases.reduce((n,z)=>n+z.relation.rows.length,0)===32&&cases.reduce((n,z)=>n+z.generatedConditionalRows,0)===28,'ARCHIVED_CALL_CASE_ROSTER');
 for(const [n,h] of Object.entries(pins))need(sha(bytes(n))===h,'ARCHIVED_CALL_REPLAY_DRIFT');
 const body={format:'sbs.archived-generated-call-basis-check/1',symbolicProofSHA:fixed[SYM],symbolicProofSeal:sym.seal,
  cases,sourceAuthority:'FIXED_ARCHIVE_CONDITIONAL_NOT_CURRENT_SOURCE',currentSourceVerifierInvocations:0,newActualRows:0,actualRuntime:'UNKNOWN',mayPromoteLive:false};
 const result={...body,seal:digest(body)},out=JSON.stringify(result);need(Buffer.byteLength(out)+1<=1048576,'ARCHIVED_CALL_BASIS_BOUND');console.log(out);
}catch(e){console.log(JSON.stringify({checked:false,reason:e.message,actualRuntime:'UNKNOWN',mayPromoteLive:false}));process.exitCode=2;}
