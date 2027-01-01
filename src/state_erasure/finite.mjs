// Independently check fixture admissibility, complete method-boundary formula,
// archived actual rows and reachability. No new search or model generator.
import assert from 'node:assert/strict';
import { SHA,PINS,RAW,need } from './admission.mjs';

export const ACTIONS=['acquire:0','acquire:1','collect','peek:0','peek:1','publish:A','publish:B','publish:N','release:0','release:1'];
const LABELS=['A','B','N'];
const stateKey=s=>JSON.stringify([s.fuel,s.current,s.callback,s.retired,s.readers,s.slots]);

function follow(full,word,start=full.initial){
 need(Array.isArray(word)&&word.length<128,'ERASURE_PATH_LIMIT');
 for(const a of word){
  const e=full.rows[start].edges[a];need(ACTIONS.includes(a)&&e,'ERASURE_PATH_NOT_ADMITTED');start=e.to;
 }
 return start;
}

function validState(s){
 need(s&&Object.keys(s).sort().join(',')==='callback,current,fuel,readers,retired,slots'&&
      Number.isInteger(s.fuel)&&s.fuel>=0&&s.fuel<=3&&LABELS.includes(s.current)&&s.callback===s.current&&
      Array.isArray(s.retired)&&s.retired.length<=3-s.fuel&&s.retired.every(x=>x==='A'||x==='B')&&
      Array.isArray(s.slots)&&s.slots.length===2&&s.slots.every(x=>x==='X'||LABELS.includes(x))&&
      s.readers===s.slots.filter(x=>x!=='X').length,'ERASURE_STATE_DOMAIN');
}

// Conditional source-view whole-method semantics, written independently of
// earlier operation interpreter. We compare this with *every* recorded
// actual isolated before/after/return row. Disabled fixture actions are
// domain definitions, not claims that underlying methods throw or reject.
function step(s,a){
 const t=structuredClone(s),[op,arg]=a.split(':');let out=null;
 if(op==='publish'){
  if(!s.fuel)return null;
  t.fuel--;
  if(s.current!==arg){
   if(s.current!=='N')t.retired.push(s.current);
   t.current=t.callback=arg;
  }
  if(!s.readers)t.retired=[];
  out=t.retired.length===0;
 }else if(op==='collect'){
  if(!s.readers)t.retired=[];
  out=t.retired.length===0;
 }else {
  const i=Number(arg);
  if(op==='acquire'){
   if(s.slots[i]!=='X')return null;
   t.readers++;t.slots[i]=s.callback;
  }else if(op==='release'){
   if(s.slots[i]==='X')return null;
   t.readers--;t.slots[i]='X';
  }else if(op==='peek'){
   if(s.slots[i]==='X')return null;
   out=s.slots[i];
  }else throw Error('ERASURE_ACTION');
 }
 return {to:t,out};
}
export function verifyFinite({graph,native,rawNative,input}){
 need(graph.format==='sbs.raii-erasure/1'&&graph.source===SHA&&graph.irSHA===PINS['source-ir.json'],'ERASURE_GRAPH_BINDING');
 const full=graph.full,{states,rows,initial}=full;
 need(initial===0&&states.length===252&&rows.length===states.length&&new Set(states.map(stateKey)).size===states.length,'ERASURE_FINITE_CARRIER');
 assert.deepEqual(states[initial],{fuel:3,current:'N',callback:'N',retired:[],readers:0,slots:['X','X']},'ERASURE_INITIAL_STATE');
 need(Array.isArray(graph.paths)&&graph.paths.length===states.length,'ERASURE_REACHABILITY_WITNESS');
 const targets=new Map();
 let edgeCount=0,disabled=0;
 for(let i=0;i<states.length;i++){
  const s=states[i],row=rows[i];validState(s);
  need(row.value===null&&Object.keys(row.edges).every(a=>ACTIONS.includes(a))&&
       Object.keys(row.edges).join(',')===Object.keys(row.edges).sort().join(','),'ERASURE_OBSERVATION_OR_ALPHABET');
  need(follow(full,graph.paths[i])===i,'ERASURE_REACHABILITY_WITNESS');
  for(const a of ACTIONS){
   const want=step(s,a),e=row.edges[a];
   if(!want){need(!e,'ERASURE_DISABLED_ACTION');disabled++;continue;}
   need(e&&Number.isInteger(e.to)&&e.to>=0&&e.to<states.length,'ERASURE_CLOSURE');
   assert.deepEqual([e.out,states[e.to]],[want.out,want.to],'ERASURE_WHOLE_ACTION_FORMULA');
   // Independently verify the projected-retired-bit recurrence for each edge.
   const before=s.retired.length>0,after=states[e.to].retired.length>0;
   if(a.startsWith('publish:')){
    const expected=(before||(s.current!=='N'&&s.current!==a.split(':')[1]))&&s.readers>0;
    need(after===expected&&e.out===!expected,'ERASURE_RETIRED_BIT_FORMULA');
   }else if(a==='collect')need(after===(before&&s.readers>0)&&e.out===!after,'ERASURE_RETIRED_BIT_FORMULA');
   else need(before===after,'ERASURE_RETIRED_BIT_FORMULA');
   const key=i+':'+a;need(!targets.has(key),'ERASURE_EDGE_DUPLICATE');targets.set(key,e);edgeCount++;
  }
 }
 need(edgeCount===1402&&graph.requests.length===edgeCount&&native.results.length===edgeCount&&native.source===SHA&&native.probeSHA===PINS['probe.cpp']&&native.graphSHA===RAW['graph.json.gz'],'ERASURE_CAPTURE_BINDING');
 const rawRows=rawNative.trim().split('\n').map(s=>JSON.parse(s));
 need(rawRows.length===edgeCount,'ERASURE_RAW_ROW_COVERAGE');
 const inputRows=input.trim().split('\n');
 need(inputRows.length===edgeCount,'ERASURE_INPUT_COVERAGE');
 const captured=new Map();
 for(let j=0;j<edgeCount;j++){
  const r=graph.requests[j],n=native.results[j],key=r.i+':'+r.action;
  need(targets.has(key)&&!captured.has(key),'ERASURE_CAPTURE_COVERAGE');const e=targets.get(key);
  assert.deepEqual(r.expected,e,'ERASURE_EXPECTED_EDGE');
  assert.deepEqual(r.path,[...graph.paths[r.i],r.action],'ERASURE_CAPTURE_PATH');
  need(inputRows[j]===[r.path.length,...r.path.map(a=>ACTIONS.indexOf(a))].join(' '),'ERASURE_CAPTURE_INPUT');
  assert.deepEqual(n,rawRows[j],'ERASURE_RAW_ROW_DRIFT');
  assert.deepEqual(n,{before:states[r.i],after:states[e.to],out:e.out},'ERASURE_NATIVE_MISMATCH');
  captured.set(key,n);
 }
 need(captured.size===targets.size&&[...targets.keys()].every(k=>captured.has(k)),'ERASURE_CAPTURE_COVERAGE');
 return {full,captured,counts:{states:states.length,edges:edgeCount,disabledFixtureActions:disabled,
                             reachabilityWitnesses:graph.paths.length,actualRows:captured.size}};
}
