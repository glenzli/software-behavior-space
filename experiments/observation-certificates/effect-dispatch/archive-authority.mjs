import assert from 'node:assert/strict';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {join,basename} from 'node:path';
const sha=b=>createHash('sha256').update(b).digest('hex');
const hashObject=x=>sha(JSON.stringify(x));
const trusted=new WeakMap();
const known={
 paint:'4798dde562c79fda2c03887a06033b7e251ff6acf92d0207604536d57f6f5f17',
 cas:'05f9b39f482c8404c222942d4fd8a89986b9964efcf5a79417b5c55520c68195',
 cpp:'1469c19b11801feacfe44f479979548dbf9f73dcd1ec04b1966d7a880663b0d4'};
const config=JSON.parse(readFileSync(new URL('./archives.json',import.meta.url)));
const logicalName=p=>!p.startsWith('/')&&!p.includes('\\')&&p.split('/').every(v=>v&&v!=='.'&&v!=='..');
function files(dir,d=''){return readdirSync(join(dir,d),{withFileTypes:true}).flatMap(x=>x.isDirectory()?files(dir,d+x.name+'/'):[d+x.name]);}
export function verifySeal(dir,pinned){
 const b=readFileSync(join(dir,'MANIFEST.json'));assert.equal(sha(b),pinned,'unapproved manifest');
 const m=JSON.parse(b);assert.equal(m.compiled_binaries,0);assert.deepEqual(files(dir).sort(),[...Object.keys(m.files),'MANIFEST.json'].sort());
 for(const [p,x] of Object.entries(m.files)){assert(logicalName(p));assert(lstatSync(join(dir,p)).isFile(),'archive artifact not a regular file');const b=readFileSync(join(dir,p));assert.equal(b.length,x.bytes);assert.equal(sha(b),x.sha256,p);}
 return m;
}
function mint(input,receipt){
 trusted.set(input,{digest:hashObject(input),receipt:structuredClone(receipt)});
 return input;
}
export function sourceAuthority(input){
 const r=trusted.get(input);
 return r&&r.digest===hashObject(input)?{kind:'PINNED_SOURCE_REPLAY_PASS',...structuredClone(r.receipt)}:{kind:'SEMANTIC_ONLY',reason:'not minted by fixed archive replay or input changed'};
}
export function loadVerifiedArchives(){
 const out=[];
 for(const [archiveId,expectedPin] of Object.entries(known)){
  const def=config[archiveId];assert.equal(def.manifestSha256,expectedPin);
  const dir=process.env.SBS_EFFECT_ARCHIVES_ROOT?join(process.env.SBS_EFFECT_ARCHIVES_ROOT,basename(def.directory)):def.directory,M=verifySeal(dir,expectedPin);
  const replay=execFileSync('sh',['offline-replay.sh'],{cwd:dir,encoding:'utf8',timeout:25_000,maxBuffer:8*1024*1024});
  // The pinned offline proof scripts recompute source/AST qualification and
  // independently check evidence. Stored native receipt is not a new run.
  assert(replay.includes('PASS'),'source replay missing success');
  const j=p=>JSON.parse(readFileSync(join(dir,p)));
  const E=j(def.evidence),L=j(def.ledger);
  for(const sel of ['original','mutant','unsupported']){
   let input,astFile,source;
   if(archiveId==='paint'){
    astFile=sel==='original'?'effect-ast.json':sel==='mutant'?'effect-mutant-ast.json':'effect-unsupported-ast.json';
    input={language:def.language,ast:j(astFile)};
    source={revision:E.version.sourceRevision,path:E.version.sourcePath,sourceSha256:sel==='mutant'?M.files['recovery-mutant.rs'].sha256:E.version.sourceFileSha256,
      span:sel==='unsupported'?null:E[sel].proof.source};
   }else if(archiveId==='cas'){
    astFile=sel==='original'?'claim-ast.json':sel==='mutant'?'mutant-ast.json':'lookup-ast.json';
    input={language:def.language,ast:j(astFile),cancelAst:j('cancel-ast.json')};
    source={revision:E.version.revision,path:E.version.path,sourceSha256:sel==='mutant'?M.files['registry-mutant.rs'].sha256:E.version.sourceSha256,
      span:sel==='unsupported'?null:E[sel].source};
   }else{
    astFile=def.evidence;
    input={language:def.language,extracted:sel==='unsupported'?{functions:{scope: E.original.functions.reset_context}}:E[sel]};
    source={revision:E.sourceRevision,path:E.sourcePath,sourceSha256:sel==='mutant'?E.mutantSourceSha256:E.originalSourceSha256,
      headerSha256:E.headerSha256,span:sel==='unsupported'?null:E[sel].functions.accept_job_status.source};
   }
   const receipt={archive:archiveId,variant:sel,manifestSha256:expectedPin,source,astArtifact:astFile,astSha256:M.files[astFile].sha256,
    validatorArtifacts:Object.fromEntries(Object.entries(M.files).filter(([p])=>/portable\.mjs$|offline-replay\.sh$/.test(p)).map(([p,x])=>[p,x.sha256])),
    sourceEvidence:{artifact:def.evidence,sha256:M.files[def.evidence].sha256},
    ledger:{artifact:def.ledger,sha256:M.files[def.ledger].sha256},
    pureReplaySha256:sha(replay),casPrefixAuthority:archiveId==='cas'?'PINNED_PREFIX_REPLAY_PASS':null,
    nativeReceipt:sel==='unsupported'?null:{artifact:'probe-result.json',sha256:M.files['probe-result.json'].sha256,kind:'ARCHIVED_ISOLATED_OBSERVED',actualProbeReceipt:j('probe-result.json'),
      limitation:'prior stored native isolated run; replay did not execute binary, not universal proof'}};
   out.push({caseId:archiveId+'-'+sel,input:mint(input,receipt),authority:receipt});
  }
 }
 return out;
}
