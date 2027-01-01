// External archive pins and immutable source/clock/identity, separate from the requested observation family.
import {readFileSync,statSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {check as oldCheck} from '../state_erasure/certificate.mjs';
import {archive as waveArchive} from '../state_erasure/admission.mjs';
import {checkSource} from '../state_erasure/certificate.mjs';

export const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const sha=value=>createHash('sha256').update(value).digest('hex');
export function need(ok,reason){if(!ok)throw Error(reason);}
export function canonical(value){
 if(value===null||typeof value==='string'||typeof value==='boolean'||Number.isSafeInteger(value))return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 need(value&&Object.getPrototypeOf(value)===Object.prototype,'FAMILY_NON_JSON');
 return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
}
export const digest=v=>sha(canonical(v));
export function bytes(name,max=8388608,root=ROOT){
 const file=join(root,name),st=statSync(file);need(st.isFile()&&st.size<=max,'FAMILY_INPUT_LIMIT');return readFileSync(file);
}
export const PINS={
 'experiments/state-erasure/receipts/proof.json':'45338b934e291928c8f98309046ba1b3ea0bf4512a7861613fb32a5ea321a82b',
 'experiments/obligation/receipts/storybook-proof.json':'5831c303accf28cfc756aec86040e182153b4993071c8411c17d83e0ec49adf2',
 'experiments/obligation/receipts/storybook-source.json':'3c451e4d3d7da4a7c8e280f0b242aa80e7469dfa8fdb8dfc1e5056ab4e059cdc',
 'experiments/capabilities/controls.json':'6304a544d76c67c15c0f0d3ddc1592a278e134c39076c136b4f99dfec3db9565',
 'experiments/call-link/receipts/proof.json':'bc688efd8d2d614053b76ce5a6f7817bf59d78ddb45fd7a5e161f50effcea899',
 'src/feedback/monitor.py':'ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4',
 'src/contracts/quotient.mjs':'55da0d196962042230d6ff6a8f7e14103334f4cd10c36c7786f95e9611c2d4da',
 'src/behavior/difference.mjs':'2f216bb83665cb1c221b86f724fdcacb232a2c015561adad7862b4f474f1796c',
};
export function pinned(name,root=ROOT){
 need(Object.hasOwn(PINS,name),'FAMILY_UNKNOWN_PIN');
 const b=bytes(name,8388608,root);need(sha(b)===PINS[name],'FAMILY_SOURCE_OR_TOOL_DRIFT');return b;
}
export function python(file,input){
 need(['archive.py','labels.py'].includes(file),'FAMILY_UNKNOWN_BRIDGE');
 const p=spawnSync('python3',['-I','-S','-B',join(ROOT,'src/observation_family',file)],{
   input:input===undefined?undefined:JSON.stringify(input),encoding:'utf8',timeout:30000,maxBuffer:16777216,
 });
 need(!p.error&&p.status===0,'FAMILY_PINNED_BRIDGE: '+(p.stderr||String(p.error||p.status)).slice(-1200));
 return JSON.parse(p.stdout);
}

function wave(){
 const proof=JSON.parse(pinned('experiments/state-erasure/receipts/proof.json'));
 const old=oldCheck(proof);
 need(old.checked&&old.liveRuntime==='UNKNOWN'&&old.finite.actualRows===1402&&old.projections.valid.valid,'FAMILY_WAVE_ADMISSION');
 const graph=JSON.parse(waveArchive('graph.json.gz')), native=JSON.parse(waveArchive('native.json.gz'));
 const map=new Map(graph.requests.map((r,i)=>[r.i+':'+r.action,native.results[i]]));
 const states=graph.full.states.map((values,i)=>({id:String(i),values,evidence:digest({values,path:graph.paths[i]})}));
 const rows=graph.full.rows.map((r,i)=>({value:r.value,edges:Object.fromEntries(Object.entries(r.edges).map(([a,e])=>{
  const actual=map.get(i+':'+a);need(actual&&digest(actual.before)===digest(graph.full.states[i])&&
    digest(actual.after)===digest(graph.full.states[e.to])&&digest(actual.out)===digest(e.out),'FAMILY_WAVE_ACTUAL');
  // Return values and retired identity are actual fixture boundary values;
  // no asserted destructors, memory effects or physical-time events.
  return [a,{...e,facts:{actualReturn:actual.out},evidence:{archivedRow:digest(actual),prefix:graph.paths[i]}}];
 }))}));
 return {authority:'ISOLATED_NATIVE_FIXTURE',sourceIdentity:{kind:'SOURCE_BYTES',path:proof.scope.source,sha256:proof.scope.sourceSHA},source:{sourceSHA:proof.scope.sourceSHA,sourceIRSHA:proof.scope.sourceIRSHA},
  scope:{capture:{clock:proof.scope.clock,ownerCount:proof.scope.ownerCount,readerSlots:proof.scope.readerSlots,
    publicationFuel:proof.scope.publicationFuel,identities:proof.scope.identities,retainedExternalOwners:proof.scope.retainedExternalOwners,
    allocationAssumption:proof.scope.allocationAssumption,actions:proof.scope.actions,
    exclusions:proof.scope.excludes.filter(x=>x!=='precise resource identity/destructor observation')},
   archivedObservationDomain:'only actually recorded abstract A/B/N/X states, method returns and derived finite predicates; not concrete resource IDs, destructors or memory effects',
   priorObservation:"Stage38 complete-return quotient did not certify new retirement observations; the old receipt remains unchanged",
   mayPromoteLive:false,liveRuntime:'UNKNOWN'},states,rows,initial:graph.full.initial,
  bases:{complete:{returns:true,expectedMap:proof.result.projections.valid.map,checkedMinimal:true},
         'return-hidden':{returns:false}},oldProof:proof.seal,
  coverage:{actualRows:map.size,states:states.length,sourceFields:old.source.typedFields,sourceAnchors:old.source.operationAnchors,
            genericLower:old.source.genericLower}};
}

export function load(){
 for(const k of Object.keys(PINS))pinned(k);
 const w=wave(),others=python('archive.py');
 return {wave:w,storybook:others.storybook,vox:others.vox};
}
export function checkWaveSource(path){return checkSource(path);}
