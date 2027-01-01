import {PINS,sha,digest,same,need,bytes,load,FILE,SHA} from './admission.mjs';
import {verifyErasedSource,SORT,units,value,equalUnits} from './erasure.mjs';
import {partition,cellFor,boundedCorollary,checkRankTemplates,isValue,DOMAIN} from './partition.mjs';
import {assessMonitor} from './monitor.mjs';
import {prepareIR,stepModel,exact,singleton} from '../compile/ir.mjs';
import {decoration} from '../symbolic_roster/tape.mjs';
const FORMAT='sbs.erased-ts-primitive-string-symbolic-certificate/1';
export const CONTRACT='ABSTRACT_TYPE_ERASED_ISOLATED_EXACT_UTF16_PRIMITIVE_STRING_CALL_V1';
const reqPath='experiments/erased-string/request.json';
const exactKeys=(o,ks)=>o&&Object.getPrototypeOf(o)===Object.prototype&&same(Object.keys(o).sort(),[...ks].sort());
const tools=()=>Object.fromEntries(['admission.mjs','erasure.mjs','partition.mjs','monitor.mjs','certificate.mjs']
 .map(p=>'src/erased_string/'+p).concat('scripts/erased_string.mjs').map(p=>[p,sha(bytes(p,262144))]));
function request(){
 const r=JSON.parse(bytes(reqPath,262144));
 need(exactKeys(r,['format','scopeContract','source','entry','caller','domain','monitors','mathematicalLengthExamples'])&&
  r.format==='sbs.erased-ts-primitive-string-symbolic-request/1'&&r.scopeContract===CONTRACT&&
  same(r.source,{language:'TypeScript',file:FILE,sha256:SHA})&&r.entry==='isSelectionTool'&&
  r.caller==='abstract-erased-primitive-string-caller'&&r.domain===DOMAIN&&
  Array.isArray(r.monitors)&&r.monitors.length>0&&r.monitors.length<=16&&new Set(r.monitors.map(m=>m.id)).size===r.monitors.length&&
  Array.isArray(r.mathematicalLengthExamples)&&r.mathematicalLengthExamples.length<=8,'ERASEDSTR_REQUEST');
 return r;
}
function scope(r,P){
 return {contract:CONTRACT,source:r.source,entry:r.entry,caller:r.caller,actorKind:'ABSTRACT_DECLARED_SERIAL_CONTROL_CALLER',
  clockKind:'SERIAL_FUNCTION_CALL_COMPLETION',clock:'one abstract completed direct invocation boundary; inner helper remains inside outer clock',
  domain:P.domain,assumptions:[
   'standard TypeScript type erasure of the selected ordinary declarations and their parameter/return annotations only; no generated code or module initialization run',
   'new separate caller model supplies an exact primitive JS string denoted by a finite UTF16 code-unit sequence; not a String object, JS object, null, number or coercion',
   'standard strict primitive string equality iff code units match; no Unicode normalization, case folding, code-point re-encoding or coercion',
   'ordinary boolean short circuit left to right and statically bound direct local helper, same unmodified primitive argument; selected declarations are clean and immutable throughout invocation',
   'primitive parameter binding, strict equality and ordinary direct helper operations have their total ideal mathematical semantics; finite AST induction establishes abstract completion, not an assumed RETURN; mapping to a physical JS engine requires independently qualified representation, resources/stack and no interruption',
   'no actual module import, module environment or rebinding, accessors, dynamic dispatch, host APIs or external effects in the admitted closure'],
  exclusions:['old Tool syntax-domain qualification stays finite and unchanged, this is a distinct type-erased call model not a well-typed TS call extension',
   'fixed physical JS engine arbitrary string length/capacity or representation, runtime/exception/resource failure and external environment',
   'boxed/object/null/number, coercion, alternate bindings, dynamic call, actual module and unqualified monitor bridges',
   'all other TS/JS code, multi-invocation composition and actual occurrence identity'],
  actualRuntime:'UNKNOWN',mayPromoteLive:false,composition:'NOT_QUALIFIED',policyFiltered:false};
}
function shape(r,identity,P){
 return {format:'sbs.erased-string-symbolic-conditional-relation/1',identity,
  condition:'exact abstract erased primitive-string input plus admitted static clean binding and ideal total primitive-operation contract',
  stateProjection:{before:[],after:[],meaning:'only selected isolated pure body has no persistent state effect; not physical memory'},
  x:{sort:SORT,domain:DOMAIN},cells:P.cells.map(c=>({id:c.id,guard:c.guard,schemaRef:digest({scopeRef:identity.scopeRef,actionRef:identity.actionRef,
   cell:c.id,guard:c.guard,journal:c.journalTemplate,outcome:c.outcome,exit:c.exit}),before:{},after:{},journalTemplate:c.journalTemplate,
   outcome:c.outcome,exit:c.exit,clockConsumption:1,argumentIdentity:'parameter x remains in every symbolically indexed row; not one actual event per cell'})),
  relation:{kind:'EQUAL_CONDITIONAL_LOWER_UPPER_SYMBOLIC_SCHEMAS_OVER_ABSTRACT_DOMAIN',
   meaning:'union over each disjoint input cell of exact parameterized typed return and ordered event template in the abstract language contract, not physical upper relation',
   physicalUpper:'OPEN',outsideContract:'OPEN_NOT_A_SOURCE_REJECTION'},
  physicalObservations:0,actualRuntime:'UNKNOWN',mayPromoteLive:false,composition:'NOT_QUALIFIED'};
}
// Old finite source relation audit only. This comparison is NOT the
// justification for the widened domain, and does not transport old authority.
function compareOriginal(D,P){
 const r=D.r,model=prepareIR(r.returnIR),param=r.request.caller.parameter,rows=[];
 const w={expressionVisits:0,modelSteps:0};
 for(const old of r.rows){
  const x=old.params[param],input=value(units(x)),cell=cellFor(P,input),result=stepModel(model,new Map([[param,exact(x)]]),w),
   d=decoration(r,D.tape,x);
  need(cell&&result.type==='outcome'&&singleton(result.result)===cell.outcome.value&&same([d.journal,d.outcome,d.exit,d.branch],
    [old.journal,old.outcome,old.exit,old.branch])&&same(cell.activeSlots,d.activeSlots)&&same(cell.outcome,old.outcome)&&same(cell.exit,old.exit),
   'ERASEDSTR_ORIGINAL_PROJECTION');
  // Re-express varying typed fields only on the 19 original concrete strings.
  const decorated=cell.journalTemplate.map(e=>{
   function oldValue(v){
    if(Array.isArray(v))return v.map(oldValue);
    if(v&&typeof v==='object'){
     if(v.term==='EXACT_PRIMITIVE_STRING_ARGUMENT')return x;
     if(isValue(v)){return String.fromCharCode(...v.units);}
     return Object.fromEntries(Object.entries(v).map(([k,z])=>[k,oldValue(z)]));
    }
    return v;
   }
   return oldValue(e);
  });
  need(same(decorated,old.journal),'ERASEDSTR_ORIGINAL_TYPED_JOURNAL');
  rows.push({input,cell:cell.id,oldPointRef:old.pointRef,oldRelationRef:old.relationRef,oldJournalRef:digest(old.journal),
   projectionMatches:true,historicalTransfer:'NONE_NEW_SCOPE_DISTINCT'});
 }
 const outside=stepModel(model,new Map([[param,exact('unknown-tool')]]));
 need(outside.type==='unknown','ERASEDSTR_OLD_BIL_DOMAIN_NOT_PRESERVED');
 const mixed=D.mixed.rows.filter(x=>x.status==='UNKNOWN');
 need(mixed.length===2&&same(mixed.map(x=>x.params[param]),['unknown-tool',null])&&mixed.every(x=>x.outcome===null&&x.Rplus.kind==='OPEN'&&!x.Rplus.carrierClosed),
  'ERASEDSTR_OLD_MIXED_OPEN');
 return {oldSourceRef:r.sourceRef,oldScopeRef:r.scopeRef,oldSemanticRef:r.semanticRef,oldQualificationRef:r.qualificationRef,
  oldActionRef:r.actionRef,oldReceiptSeal:D.old.seal,oldSymbolicReceiptSeal:D.oldSymbolicSeal,rows,
  oldFinitePointBILWork:w,oldMixedOpen: mixed.map(x=>({input:x.params[param],oldPointRef:x.pointRef,outer:x.Rplus.kind})),
  oldOutsideBILResult:outside.type,oldHistoricalObserved:D.old.historical.archivedObserved,
  newActualRows:0,authority:'projection matches frozen Tool19 only; no old historical witness is an actual invocation in new scope'};
}
export function conditionalProfile(P,input,context){
 // Wire object is an encoding of a mathematical primitive, NOT a boxed JS
 // object argument. Unverified actual context or wrong sort remains OPEN.
 if(context!==CONTRACT||!isValue(input))return {status:'UNKNOWN',reason:'nonprimitive-or-unqualified-type-erased-context',
  after:null,outcome:null,exit:null,journal:null,Rminus:[],Rplus:{kind:'OPEN',carrierClosed:false},actualRuntime:'UNKNOWN'};
 const c=cellFor(P,input);
 return {status:'ABSTRACT_CONDITIONAL_PROFILE_ONLY',input,cell:c.id,outcome:c.outcome,exit:c.exit,
  journalTemplateRef:digest(c.journalTemplate),meaning:'template instantiated by same symbolic x; no actual row or occurrence ID',actualRuntime:'UNKNOWN'};
}
export function issue(){
 const t=tools(),r=request(),D=load(),source=verifyErasedSource(D),P=partition(source,D.tape),rankProof=checkRankTemplates(source,P,D.r);
 const scopeObject=scope(r,P),sourceRef=digest(r.source),scopeRef=digest(scopeObject),
  semantic={language:'TypeScript erased selected body',parserConfig:source.parserConfig,
   equality:'standard abstract primitive string equality by UTF16 code units, exact length and componentwise equality',
   erasure:'type-only parameter/return annotation erased only for independently verified selected closure, no type checking or emit performed',
   resource:'ideal total primitive operations; abstract completion by finite-tree induction; physical representability/resources/capacity OPEN',tools:t,
   oldTapeRuleSHA:PINS['src/symbolic_roster/tape.mjs']},
  semanticRef=digest(semantic),qualificationRef=digest({sourceRef,scopeRef,semanticRef,source,rankProof}),
  actorRef=digest({scopeRef,actor:r.caller}),actionRef=digest({sourceRef,scopeRef,qualificationRef,actorRef,entry:r.entry}),
  identity={sourceRef,scopeRef,semanticRef,qualificationRef,actorRef,actionRef,scopeContract:CONTRACT};
 need(sourceRef===D.r.sourceRef&&scopeRef!==D.r.scopeRef&&semanticRef!==D.r.semanticRef&&
  qualificationRef!==D.r.qualificationRef&&actionRef!==D.r.actionRef&&actorRef!==D.r.actorRef,
  'ERASEDSTR_SCOPE_IDENTITY_SEPARATION');
 const relation=shape(r,identity,P),original=compareOriginal(D,P);
 const monitors=r.monitors.map(m=>assessMonitor(P,m,identity));
 const examples=[
  {name:'empty',input:value([]),context:CONTRACT},
  {name:'lone-high-surrogate',input:value([0xd800]),context:CONTRACT},
  {name:'lone-low-surrogate',input:value([0xdc00]),context:CONTRACT},
  {name:'surrogate-pair-two-units',input:value([0xd83d,0xde00]),context:CONTRACT},
  {name:'composed-e-acute',input:value([0xe9]),context:CONTRACT},
  {name:'decomposed-e-acute',input:value([0x65,0x301]),context:CONTRACT},
  {name:'old-unknown-tool-string-mathematical-only',input:value(units('unknown-tool')),context:CONTRACT},
  {name:'null',input:{sort:'NULL'},context:CONTRACT},
  {name:'boxed-string',input:{sort:'BOXED_JS_STRING',units:units('select')},context:CONTRACT},
  {name:'arbitrary-object',input:{sort:'OBJECT'},context:CONTRACT},
  {name:'dynamic-binding',input:value(units('select')),context:'UNQUALIFIED_DYNAMIC_BINDING'},
  {name:'actual-module-environment',input:value(units('select')),context:'UNQUALIFIED_LIVE_MODULE'},
 ].map(e=>({...e,profile:conditionalProfile(P,e.input,e.context)}));
 need(!equalUnits(examples[4].input.units,examples[5].input.units)&&examples.slice(0,7).every(e=>e.profile.status==='ABSTRACT_CONDITIONAL_PROFILE_ONLY'&&
  e.profile.outcome.value===false)&&examples.slice(7).every(e=>e.profile.status==='UNKNOWN'&&e.profile.outcome===null&&!e.profile.Rplus.carrierClosed),
  'ERASEDSTR_ENCODING_SCOPE_CONTROLS');
 const body={format:FORMAT,requestRef:digest(r),request:r,sourcePins:PINS,tools:t,identity,scope:scopeObject,semantic,
  independentErasureProof:source,partition:P,rankProof,relation,originalProjection:original,monitors,examples,
  boundedCorollaries:r.mathematicalLengthExamples.map(L=>boundedCorollary(P,L)),
  liveRuntime:'UNKNOWN',mayPromoteLive:false,applicationExecution:'NONE',newActualSourceRows:0};
 need(same(t,tools()),'ERASEDSTR_TOOL_DRIFT');return {...body,seal:digest(body)};
}
export function check(c){
 need(c?.format===FORMAT&&c.liveRuntime==='UNKNOWN'&&c.mayPromoteLive===false&&c.requestRef===digest(request())&&
  same(c.sourcePins,PINS)&&same(c.tools,tools()),'ERASEDSTR_RECEIPT_SCOPE');
 const {seal,...body}=c;need(seal===digest(body),'ERASEDSTR_RECEIPT_SEAL');
 need(same(c,issue()),'ERASEDSTR_RECEIPT_RESULT');return {checked:true,seal:c.seal,scopeRef:c.identity.scopeRef,
  sourceRef:c.identity.sourceRef,oldScopeRef:c.originalProjection.oldScopeRef,cells:c.partition.cells.length,
  symbolicPaths:c.rankProof.exactSymbolicPaths,complement:c.partition.cells.at(-1).cardinality,enumeratedComplementForCoverage:0,
  originalToolPointsCompared:c.originalProjection.rows.length,oldOutsideBILResult:c.originalProjection.oldOutsideBILResult,
  monitors:c.monitors.map(m=>({id:m.id,status:m.status,refinedCells:m.refinedCells?.length??null})),
  boundedCorollaries:c.boundedCorollaries,actualRuntime:'UNKNOWN',mayPromoteLive:false,newActualSourceRows:0};
}
