import {PINS,sha,digest,same,need,bytes,load,FILE,SHA} from './admission.mjs';
import {SORT,DOMAIN,domain,MIN,MAX,N,value,isValue,partition,checkTemplates,cellFor,materialize} from './model.mjs';
import {assess} from './monitor.mjs';
import {prepareIR,stepModel,exact,singleton} from '../compile/ir.mjs';
import {decoration} from '../symbolic_roster/tape.mjs';
const FORMAT='sbs.abstract-safe-int-guarded-table-symbolic-certificate/1';
export const CONTRACT='ABSTRACT_ISOLATED_EXACT_BUILTIN_PYTHON_SAFE_INT_TABLE_CALL_V1';
const reqPath='experiments/safe-int/request.json';
const exactKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&same(Object.keys(o).sort(),[...ks].sort());
const tools=()=>Object.fromEntries(['admission.mjs','frontend.py','model.mjs','monitor.mjs','certificate.mjs']
 .map(p=>'src/safe_int/'+p).concat('scripts/safe_int.mjs').map(p=>[p,sha(bytes(p,262144))]));
function request(){
 const r=JSON.parse(bytes(reqPath,262144));
 need(exactKeys(r,['format','scopeContract','source','entry','caller','domain','monitors'])&&
  r.format==='sbs.abstract-safe-int-symbolic-request/1'&&r.scopeContract===CONTRACT&&
  same(r.source,{language:'Python',file:FILE,sha256:SHA})&&r.entry==='_orientation'&&r.caller==='abstract-safe-exact-int-caller'&&
  same(r.domain,{kind:DOMAIN,min:MIN.toString(),max:MAX.toString()})&&Array.isArray(r.monitors)&&r.monitors.length>0&&
  r.monitors.length<=16&&new Set(r.monitors.map(m=>m.id)).size===r.monitors.length,'SAFEINT_REQUEST');
 return r;
}
function scope(r){
 return {contract:CONTRACT,source:r.source,entry:r.entry,caller:r.caller,actorKind:'ABSTRACT_DECLARED_SERIAL_CONTROL_CALLER',
  clockKind:'SERIAL_FUNCTION_CALL_COMPLETION',clock:'one abstract complete direct invocation, RETURN or typed RAISE to caller',
  domain:domain(),observedExitProjection:'typed RETURN int or typed builtins.ValueError + exact message; not exception object identity, traceback, stack or physical allocation',assumptions:[
   'selected unique ordinary function body in a clean isolated declaration namespace, no application module/import/annotation evaluation; builtin int annotation is type information only',
   'exact builtin Python int argument represented by a canonical mathematical integer in bounded safe interval, not bool/float/int subclass/coercible object',
   'ideal standard exact-int equality/hash and fresh literal dict with extensional membership/lookup; no custom equality/hash, altered dictionary or dynamic binding',
   'ideal standard default f-string formatting of exact safe int by canonical decimal (at most sixteen magnitude digits), fixed prefix; standard builtin ValueError construction with exact message and RAISE',
   'these primitive operations have their total mathematical semantics in the admitted abstract contract; complete RETURN or RAISE follows by finite AST source structure, not an assumed completion',
   'mapping to physical Python separately requires actual representability, unchanged builtin/namespace, successful allocation/formatting/exception construction, resource/stack availability and no asynchronous interruption'],
  exclusions:['old finite8 caller scope unchanged; not arbitrary mathematical integers or general Python',
   'actual module/caller/monkeypatch, object/subclass/bool/float/coercion, outside declared bound, real allocation/resource/formatting failure or interruption',
   'other call/exception/formatting semantics, actual event identity, physical memory, multiple invocation composition and unqualified monitor bridges'],
  policyFiltered:false,composition:'NOT_QUALIFIED',actualRuntime:'UNKNOWN',mayPromoteLive:false};
}
function shape(identity,P){
 return {format:'sbs.safe-int-symbolic-conditional-relation/1',identity,x:{sort:SORT,domain:DOMAIN},
  stateProjection:{before:[],after:[],meaning:'fresh local table not persistent projected state; physical allocation outcomes unknown'},
  condition:'exact abstract builtin integer, standard ideal total primitive-operation and clean binding contract',
  cells:P.cells.map(c=>({id:c.id,guard:c.guard,schemaRef:digest({scopeRef:identity.scopeRef,actionRef:identity.actionRef,
   cell:c.id,guard:c.guard,journal:c.journalTemplate,outcome:c.outcomeTemplate,exit:c.exit}),before:{},after:{},journalTemplate:c.journalTemplate,
   outcomeTemplate:c.outcomeTemplate,exit:c.exit,clockConsumption:1,
   argumentIdentity:'each row indexed by exact symbolic x and ordered events; not one actual invocation per cell'})),
  relation:{kind:'EQUAL_CONDITIONAL_LOWER_UPPER_SYMBOLIC_SCHEMAS_OVER_BOUNDED_ABSTRACT_DOMAIN',
   meaning:'disjoint literal singleton and parameterized complement cover the exact declared ideal typed return/raise and ordered source-effect projection',
   physicalUpper:'OPEN',outsideContract:'OPEN_NOT_A_SOURCE_REJECTION'},
  physicalObservations:0,actualRuntime:'UNKNOWN',mayPromoteLive:false,composition:'NOT_QUALIFIED'};
}
function compareOriginal(D,P){
 const r=D.r,name=r.request.caller.parameter,guard=prepareIR(r.guardIR),ret=prepareIR(r.returnIR),
  oldLocation=D.oldTape.locationRef,newLocation=P.guardedTape.locationRef,rows=[],w={expressionVisits:0,modelSteps:0};
 for(const old of r.rows){
  const x=old.params[name],input=value(x),c=cellFor(P,input),d=decoration(r,D.oldTape,x);
  need(c&&same([d.journal,d.outcome,d.exit,d.branch],[old.journal,old.outcome,old.exit,old.branch])&&
   c.branch===old.branch&&same(c.activeSlots,d.activeSlots)&&same(c.exit,old.exit),'SAFEINT_OLD_PROJECTION');
  const g=stepModel(guard,new Map([[name,exact(x)]]),w);
  need(g.type==='outcome'&&singleton(g.result)===(old.outcome.kind==='RAISE'),'SAFEINT_OLD_GUARD');
  if(old.outcome.kind==='RETURN'){
   const z=stepModel(ret,new Map([[name,exact(x)]]),w);need(z.type==='outcome'&&singleton(z.result)===old.outcome.value,'SAFEINT_OLD_RETURN');
  }
  function oldWire(v){
   if(Array.isArray(v))return v.map(oldWire);
   if(v&&typeof v==='object'){
    if(isValue(v))return Number(v.decimal);
    return Object.fromEntries(Object.entries(v).map(([k,z])=>[k,k==='locationRef'&&z===newLocation?oldLocation:oldWire(z)]));
   }
   return v;
  }
  const projectedJournal=oldWire(materialize(c.journalTemplate,input)),projectedOutcome=oldWire(materialize(c.outcomeTemplate,input));
  need(same(projectedJournal,old.journal)&&same(projectedOutcome,old.outcome),'SAFEINT_FULL_DECORATED_PROJECTION');
  rows.push({input,cell:c.id,oldPointRef:old.pointRef,oldRelationRef:old.relationRef,oldJournalRef:digest(old.journal),
   projectionMatches:true,historicalTransfer:'NONE_NEW_SCOPE_DISTINCT'});
 }
 // The same source position can be related as a projection when comparing
 // journals, not equated as physical object/occurrence identity.
 need(newLocation!==oldLocation,'SAFEINT_OLD_LOCATION_CONFLATION');
 const outside=stepModel(guard,new Map([[name,exact(4)]]));
 need(outside.type==='unknown'&&D.unknown.status==='UNKNOWN'&&D.unknown.rows.every(x=>x.outcome===null&&x.Rplus.kind==='OPEN'&&!x.Rplus.carrierClosed),
  'SAFEINT_PRIOR_OPEN_SCOPE');
 return {oldSourceRef:r.sourceRef,oldScopeRef:r.scopeRef,oldSemanticRef:r.semanticRef,oldQualificationRef:r.qualificationRef,
  oldActionRef:r.actionRef,oldReceiptSeal:D.old.seal,oldSymbolicSeal:D.oldSymbolicSeal,rows,
  localityProjection:{oldLocationRef:oldLocation,newLocationRef:newLocation,physicalIdentity:'NOT_QUALIFIED',comparison:'same source-position role only'},
  oldFinitePointBILWork:w,oldOutsideGuardResult:outside.type,oldMatrixOpen:D.unknown.rows.map(x=>({oldPointRef:x.pointRef,outer:x.Rplus.kind})),
  oldHistoricalObserved:D.old.historical.archivedObserved,newActualRows:0,
  authority:'original eight-point projected comparison only; old native evidence not transported'};
}
export function profile(P,input,context){
 if(context!==CONTRACT||!isValue(input))return {status:'UNKNOWN',reason:'outside-exact-safe-int-or-unqualified-binding',
  outcome:null,after:null,exit:null,journal:null,Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false},actualRuntime:'UNKNOWN'};
 const c=cellFor(P,input);
 return {status:'ABSTRACT_CONDITIONAL_PROFILE_ONLY',input,cell:c.id,outcome:materialize(c.outcomeTemplate,input),
  exit:c.exit,journalTemplateRef:digest(c.journalTemplate),meaning:'mathematical symbolic x, not actual invocation or runtime witness',actualRuntime:'UNKNOWN'};
}
export function issue(){
 const t=tools(),r=request(),D=load(),scopeObject=scope(r),sourceRef=digest(r.source),scopeRef=digest(scopeObject),P=partition(D,scopeRef),
  pathProof=checkTemplates(D,P,scopeRef),semantic={language:'Python ideal selected body',parserConfig:D.source.parserConfig,
   exactInt:'bounded canonical decimal mathematical int; not inferred runtime Python type',primitiveOperations:'standard ideal exact-int dictionary membership/lookup, default canonical decimal f-string, ValueError constructor and RAISE',
   resource:'actual stack/allocations/formatting/interruptions and representability OPEN; abstract completion derived not assumed',tools:t},
  semanticRef=digest(semantic),qualificationRef=digest({sourceRef,scopeRef,semanticRef,source:D.source,pathProof}),
  actorRef=digest({scopeRef,actor:r.caller}),actionRef=digest({scopeRef,sourceRef,qualificationRef,actorRef,entry:r.entry}),
  identity={sourceRef,scopeRef,semanticRef,qualificationRef,actorRef,actionRef,scopeContract:CONTRACT};
 need(sourceRef===D.r.sourceRef&&scopeRef!==D.r.scopeRef&&semanticRef!==D.r.semanticRef&&
  qualificationRef!==D.r.qualificationRef&&actionRef!==D.r.actionRef&&actorRef!==D.r.actorRef,'SAFEINT_SCOPE_SEPARATION');
 const relation=shape(identity,P),original=compareOriginal(D,P),monitors=r.monitors.map(m=>assess(P,m,identity));
 const examples=[
  {name:'min',input:value(MIN),context:CONTRACT},{name:'max',input:value(MAX),context:CONTRACT},
  {name:'member5',input:value(5),context:CONTRACT},{name:'zero',input:value(0),context:CONTRACT},
  {name:'one-old-raise',input:value(1),context:CONTRACT},{name:'old-domain-outside-four',input:value(4),context:CONTRACT},
  {name:'bool',input:{sort:'BOOL',value:true},context:CONTRACT},
  {name:'float',input:{sort:'FLOAT',value:1.0},context:CONTRACT},
  {name:'int-subclass',input:{sort:'INT_SUBCLASS',decimal:'1'},context:CONTRACT},
  {name:'outside-max',input:{sort:SORT,decimal:(MAX+1n).toString()},context:CONTRACT},
  {name:'outside-min',input:{sort:SORT,decimal:(MIN-1n).toString()},context:CONTRACT},
  {name:'noncanonical-decimal',input:{sort:SORT,decimal:'07'},context:CONTRACT},
  {name:'altered-builtin',input:value(1),context:'UNQUALIFIED_VALUEERROR_BINDING'},
  {name:'actual-env',input:value(0),context:'UNQUALIFIED_ACTUAL_MODULE'},
 ].map(x=>({...x,profile:profile(P,x.input,x.context)}));
 need(examples.slice(0,6).every(x=>x.profile.status==='ABSTRACT_CONDITIONAL_PROFILE_ONLY')&&
  examples.slice(6).every(x=>x.profile.status==='UNKNOWN'&&x.profile.outcome===null&&!x.profile.Rplus.carrierClosed),'SAFEINT_EXAMPLE_SCOPE');
 const body={format:FORMAT,requestRef:digest(r),request:r,sourcePins:PINS,tools:t,identity,scope:scopeObject,semantic,
  independentSourceProof:D.source,partition:P,pathProof,relation,originalProjection:original,monitors,examples,
  liveRuntime:'UNKNOWN',mayPromoteLive:false,applicationExecution:'NONE',newActualSourceRows:0};
 need(same(t,tools()),'SAFEINT_TOOL_DRIFT');return {...body,seal:digest(body)};
}
export function check(c){
 need(c?.format===FORMAT&&c.liveRuntime==='UNKNOWN'&&c.mayPromoteLive===false&&c.requestRef===digest(request())&&
  same(c.sourcePins,PINS)&&same(c.tools,tools()),'SAFEINT_RECEIPT_SCOPE');
 const {seal,...body}=c;need(seal===digest(body),'SAFEINT_RECEIPT_SEAL');need(same(c,issue()),'SAFEINT_RECEIPT_RESULT');
 return {checked:true,seal:c.seal,scopeRef:c.identity.scopeRef,oldScopeRef:c.originalProjection.oldScopeRef,
  cardinality:c.partition.domain.cardinality,complementCount:c.partition.proof.complementCount,cells:c.partition.cells.length,
  checkedSymbolicPaths:c.pathProof.cells,enumeratedComplementForCoverage:0,oldPoints:c.originalProjection.rows.length,
  oldOutsideGuardResult:c.originalProjection.oldOutsideGuardResult,
  monitors:c.monitors.map(m=>({id:m.id,status:m.status,refinedCells:m.refinedCells?.length??null,counts:m.counts??null})),
  actualRuntime:'UNKNOWN',mayPromoteLive:false,newActualSourceRows:0};
}
