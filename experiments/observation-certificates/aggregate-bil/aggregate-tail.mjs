// Appended exactly to the pinned prior inventory.mjs at the source-only extractor boundary.
const prior=JSON.parse(fs.readFileSync(new URL('prior.json',import.meta.url),'utf8'));
const inv=inventory(source,'MidiCapture');
const scalar=lowerScalar(inv,'position');
assert.deepEqual(scalar,prior.scalar_bil);
assert.deepEqual(inv.fields,prior.state_candidates);
assert.deepEqual(inv.edges,prior.call_edges);
const req=(b,m)=>{if(!b)throw Error(m)};
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const irHash=x=>sha(JSON.stringify(canonical(x)));
const scalar_seal=irHash(scalar);
function recordArraySchema(inv,field){
 const {ast,klass}=inv;
 const declaration=klass.members.find(m=>ts.isPropertyDeclaration(m)&&ts.isIdentifier(m.name)&&m.name.text===field);
 req(declaration&&inv.fields[field].storage_candidate_kind==='array-aggregate','known source array candidate only');
 req(ts.isArrayLiteralExpression(declaration.initializer)&&declaration.initializer.elements.length===0,'fresh empty array declaration');
 const t=declaration.type;
 req(t&&ts.isIndexedAccessTypeNode(t)&&ts.isTypeReferenceNode(t.objectType)&&ts.isIdentifier(t.objectType.typeName)&&ts.isLiteralTypeNode(t.indexType)&&ts.isStringLiteral(t.indexType.literal),'narrow declared record array type');
 const name=t.objectType.typeName.text,key=t.indexType.literal.text;
 const decls=ast.statements.filter(n=>ts.isInterfaceDeclaration(n)&&n.name.text===name);
 req(decls.length===1,'unique record interface');
 const members=decls[0].members.filter(n=>ts.isPropertySignature(n)&&ts.isIdentifier(n.name)&&n.name.text===key);
 req(members.length===1,'declared interface member');
 const tt=members[0].type;req(ts.isArrayTypeNode(tt)&&ts.isTypeLiteralNode(tt.elementType),'typed record-array element');
 const fields=tt.elementType.members.map(n=>{
  req(ts.isPropertySignature(n)&&ts.isIdentifier(n.name)&&n.type&&!n.questionToken,'plain required member');
  const ty=n.type.kind===ts.SyntaxKind.NumberKeyword?'exact-int':n.type.kind===ts.SyntaxKind.BooleanKeyword?'bool':null;
  req(ty,'unsupported record scalar type');
  return {field:n.name.text,type:ty,source:inv.span(n)};
 });
 req(new Set(fields.map(x=>x.field)).size===fields.length,'duplicate record fields');
 return {field,declared_interface:name,declared_member:key,element_schema:fields,source:inv.span(declaration),member_source:inv.span(members[0]),allocation:'fresh array at constructor under admitted standard JS class initialization'};
}
function lowerAggregate(inv,method,deps){
 const {ast,nodes,span,thisPath,fields,check}=inv;
 const m=nodes.get(method);req(m&&ts.isMethodDeclaration(m),'method');
 const vars={};for(const p of m.parameters){req(ts.isIdentifier(p.name)&&p.type&&!p.initializer&&!p.questionToken&&!p.dotDotDotToken,'plain typed parameters');
  const ty=p.type.kind===ts.SyntaxKind.BooleanKeyword?'bool':p.type.kind===ts.SyntaxKind.NumberKeyword?'exact-int':null;
  req(ty,'unsupported parameter type');vars[p.name.text]=ty;
 }
 const fieldTypes={};
 for(const [k,v] of Object.entries(fields)){
  if(v.type_syntax==='boolean')fieldTypes[k]='bool';
  if(v.type_syntax==='number'||v.storage_candidate_kind==='number-inferred-literal')fieldTypes[k]='exact-int';
  if(v.type_syntax==='number | undefined')fieldTypes[k]='option-int';
 }
 const schemas={};const calls=[];
 function ex(n){
  const anchor=span(n),p=thisPath(n);
  if(p&&p.length===1&&fieldTypes[p[0]])return {op:'state',field:p[0],type:fieldTypes[p[0]],source:anchor};
  if(ts.isIdentifier(n)){if(n.text==='undefined'&&!(check.getSymbolAtLocation(n)?.declarations?.length))return {op:'undefined',type:'undefined',source:anchor};req(vars[n.text],'unknown identifier');return {op:'arg',field:n.text,type:vars[n.text],source:anchor};}
  if(ts.isNumericLiteral(n)){const val=Number(n.text);req(Number.isSafeInteger(val),'exact integer');return {op:'int',value:val,type:'exact-int',source:anchor}}
  if(n.kind===ts.SyntaxKind.FalseKeyword||n.kind===ts.SyntaxKind.TrueKeyword)return {op:'bool',value:n.kind===ts.SyntaxKind.TrueKeyword,type:'bool',source:anchor};
  if(ts.isBinaryExpression(n)&&[ts.SyntaxKind.EqualsEqualsEqualsToken,ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(n.operatorToken.kind)){
   const a=ex(n.left),b=ex(n.right);
   req(a.type===b.type||new Set([a.type,b.type]).has('option-int')&&new Set([a.type,b.type]).has('undefined'),'typed strict equality');
   return {op:n.operatorToken.kind===ts.SyntaxKind.EqualsEqualsEqualsToken?'eq':'neq',args:[a,b],type:'bool',source:anchor};
  }
  if(ts.isCallExpression(n)){
   req(ts.isPropertyAccessExpression(n.expression),'computed/indirect callee');
   const p=thisPath(n.expression);
   req(p&&p.length===1&&deps[p[0]]&&n.arguments.length===deps[p[0]].args.length,'unknown/unqualified class method');
   const a=n.arguments.map(ex);req(a.every(v=>v.type==='exact-int'),'bad scalar call arguments');
   calls.push({method:p[0],ir_sha256:irHash(deps[p[0]]),source:anchor});
   return {op:'call_qualified_owner',target:p[0],args:a,dependency_ir_sha256:irHash(deps[p[0]]),type:'exact-int',source:anchor,cut:'value+owner-local writes; opaque external/durable effects not admitted'};
  }
  throw Error('unsupported expression '+ts.SyntaxKind[n.kind]);
 }
 function obj(n,schema){
  req(ts.isObjectLiteralExpression(n),'record literal only');
  const fields=n.properties.map(p=>{
   req((ts.isPropertyAssignment(p)||ts.isShorthandPropertyAssignment(p))&&ts.isIdentifier(p.name),'spread/accessor/dynamic record key unsupported');
   const v=ex(ts.isPropertyAssignment(p)?p.initializer:p.name);
   const d=schema.element_schema.find(f=>f.field===p.name.text);req(d&&d.type===v.type,'record property type');
   // Shorthand is actual function arg; not a dynamic property lookup.
   return {field:p.name.text,value:v,source:span(p)};
  });
  req(new Set(fields.map(f=>f.field)).size===fields.length&&fields.length===schema.element_schema.length,'duplicate/missing object fields');
  return {op:'allocate_record',fields,source:span(n),type:'fresh-plain-record',allocation_region:'owner element candidate after publication into local aggregate'};
 }
 function statement(n){
  if(ts.isReturnStatement(n)){req(!n.expression,'only undefined terminal return supported');return {op:'return_undefined',source:span(n)}}
  if(ts.isIfStatement(n)){req(!n.elseStatement,'else unsupported');const cond=ex(n.expression);req(cond.type==='bool','guard type');return {op:'if',cond,then:ts.isBlock(n.thenStatement)?n.thenStatement.statements.map(statement):[statement(n.thenStatement)],source:span(n)}}
  if(ts.isExpressionStatement(n)&&ts.isBinaryExpression(n.expression)&&n.expression.operatorToken.kind===ts.SyntaxKind.EqualsToken){
   const p=thisPath(n.expression.left),v=ex(n.expression.right);req(p&&p.length===1&&fieldTypes[p[0]]===v.type,'unqualified target or type');
   return {op:'write_owner_slot',field:p[0],value:v,source:span(n),effect_region:'owner-local-slot'};
  }
  if(ts.isExpressionStatement(n)&&ts.isCallExpression(n.expression)){
   const call=n.expression,e=call.expression;req(ts.isPropertyAccessExpression(e)&&e.name.text==='push','unknown aggregation target');
   const p=thisPath(e);req(p&&p.length===2&&call.arguments.length===1,'direct one-element append only');
   const schema=schemas[p[0]]??(schemas[p[0]]=recordArraySchema(inv,p[0]));
   return {op:'append_owner_array',field:p[0],value:obj(call.arguments[0],schema),source:span(n),
      evaluation_order:['receiver-handle+standard-method lookup (admitted effect-free)','evaluate arguments/field expressions left-to-right','append after successful argument evaluation'],
      effect_region:'owner-local-referent',alias_obligation:'standard dense ordinary array; provided ownership/alias contract; no overridden push/proxy/accessors/reentrancy'};
  }
  throw Error('unadmitted statement '+ts.SyntaxKind[n.kind]);
 }
 return {format:'SBS.OwnerAggregate.BIL.1',method,source:span(m),args:vars,storage_fields:fieldTypes,schemas,calls,dependencies:Object.fromEntries(Object.entries(deps).map(([id,p])=>[id,irHash(p)])),program:m.body.statements.map(statement).concat([{op:'return_undefined',implicit:true,source:span(m.body)}]),
 assumptions:['ordinary fresh class receiver and same actual method dispatch; not mutated class/prototype/getters','array field same standard dense JS Array handle while action runs, standard push unchanged; no custom methods or reentry/throwing accessors','all numeric values exact finite safe integers and declared subtraction/range safe; limit>=0 and last∈[0,limit]','preexisting ordinary typed record elements may share identity; this action does not edit them; external alias observations require separate relation/closure, not hidden','bounded finite aggregate, allocation succeeds; exceptions/OOM/external callback and durable state not covered']};
}
const ir=lowerAggregate(inv,'sustain',{position:scalar});
assert.deepEqual(Object.keys(ir.schemas),['pedal']);assert.deepEqual(ir.schemas.pedal.element_schema.map(x=>[x.field,x.type]),[['time','exact-int'],['down','bool']]);
const refused={};
for(const [key,variant] of [
 ['computed_push',source.replace('this.pedal.push({ time: this.position(timeMs), down });','this.pedal["push"]({ time: this.position(timeMs), down });')],
 ['map_wrong_receiver',source.replace('this.pedal.push({ time: this.position(timeMs), down });','this.held.push({ time: this.position(timeMs), down });')],
 ['arbitrary_callback',source.replace('time: this.position(timeMs), down','time: custom(timeMs), down')],
 ['duplicate_member',source.replace('time: this.position(timeMs), down','time: this.position(timeMs), down, down')],
 ['spread_record',source.replace('time: this.position(timeMs), down','time: this.position(timeMs), ...other')],
]){try{lowerAggregate(inventory(variant,'MidiCapture'),'sustain',{position:scalar});throw Error('accepted invalid')}catch(e){assert(e.message!=='accepted invalid');refused[key]='UNKNOWN: '+e.message;}}
for(const key of ['keys','finish']){try{lowerAggregate(inv,key,{position:scalar});throw Error('accepted invalid')}catch(e){assert(e.message!=='accepted invalid');refused[key]='UNKNOWN: '+e.message;}}
const compiled=ts.transpileModule(inv.klass.getText(inv.ast),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
assert.equal(compiled.diagnostics.length,0);const context=vm.createContext({exports:{}});vm.runInContext(compiled.outputText,context,{timeout:1000});
const Cls=context.exports.MidiCapture, makeRecord=vm.runInContext('(time,down)=>({time,down})',context);
const histories=[{values:[],ids:[]},{values:[[0,false]],ids:[0]},{values:[[0,true]],ids:[0]},{values:[[0,true],[0,false]],ids:[0,1]},{values:[[0,true],[0,true]],ids:[0,0]}];
const samples=[];
function snap(c){return {startedAt:c.startedAt??null,last:c.last,limitMs:c.limitMs,pedalDown:c.pedalDown,pedal:c.pedal.map(r=>[r.time,r.down]),notes:c.notes.length,held:c.held.size};}
for(let limit=0;limit<=2;limit++)for(const start of [undefined,0,1])for(let last=0;last<=limit;last++)for(const old of [false,true])for(const down of [false,true])for(let t=0;t<=3;t++)for(const hist of histories){
 const c=new Cls(old,limit);c.startedAt=start;c.last=last;const made=new Map();for(let i=0;i<hist.values.length;i++){const [tm,dl]=hist.values[i],id=hist.ids[i];if(!made.has(id))made.set(id,makeRecord(tm,dl));c.pedal.push(made.get(id));}
 const before=snap(c),container=c.pedal,refs=Array.from(container),held=c.held,notes=c.notes;
 const ret=c.sustain(down,t),after=snap(c);
 const aliases=list=>{const a=Array.from(list);return a.map(x=>a.indexOf(x))};
 const identity={before_alias_partition:aliases(refs),after_alias_partition:aliases(c.pedal),same_outer_array:c.pedal===container,prefix_item_refs:refs.every((r,i)=>c.pedal[i]===r),same_held_handle:c.held===held,same_notes_handle:c.notes===notes,
  added_count:c.pedal.length-refs.length,new_item_fresh:c.pedal.length>refs.length?!refs.includes(c.pedal[c.pedal.length-1]):null};
 samples.push({input:{before,pre_item_alias_partition:hist.ids,down,timeMs:t},after,returned_undefined:ret===undefined,identity});
}
// Existing snapshots own different outer array but share object elements; append doesn't mutate
// previous elements. An actual source instance is used, not an abstract copied data array.
const c=new Cls(false,5);c.startedAt=0;c.sustain(true,1);const first=c.finish(1),outer=c.pedal,item=first.pedal[0];
c.sustain(false,2);const second=c.finish(2);
const aliases={snapshot_distinct_list:first.pedal!==c.pedal&&first.pedal!==second.pedal,first_snapshot_length:first.pedal.length,second_snapshot_length:second.pedal.length,first_item_shared:item===c.pedal[0]&&item===second.pedal[0],first_item_stable:[item.time,item.down],retained_outer_alias_observes_append:outer.length===2};
assert(aliases.snapshot_distinct_list&&aliases.first_item_shared&&aliases.retained_outer_alias_observes_append&&aliases.first_snapshot_length===1&&aliases.second_snapshot_length===2);
// Explicit out-of-admitted-domain control: overridden method (legal JS, not admitted). This
// demonstrates why syntactic method-name matching alone cannot qualify append semantics.
const z=new Cls(false,5);z.startedAt=0;const marker=[];
z.pedal.push=function(value){marker.push({time:value.time,down:value.down});return 0};
z.sustain(true,1);const override={pedal_length:z.pedal.length,last:z.last,pedalDown:z.pedalDown,opaque_event:marker};
assert.equal(override.pedal_length,0);assert.equal(override.opaque_event.length,1);
// Controlled instrumented order diagnostic, OUTSIDE ordinary owner admission.
// Delegate unchanged values to native push after recording; never use this as a
// universal trace proof of the uninstrumented program. This is a diagnostic for
// the AST effect order in an explicit wrapper environment.
const tr=new Cls(false,5);tr.startedAt=0;const events=[];
for(const field of ['pedalDown','last']){
 let value=tr[field];Object.defineProperty(tr,field,{get(){return value},set(v){events.push({kind:'slot-write',field,before:value,after:v});value=v},configurable:true});
}
const push=tr.pedal.push;tr.pedal.push=function(x){events.push({kind:'local-array-append',record:[x.time,x.down]});return push.call(this,x)};
tr.sustain(true,1);
const trace_diagnostic={events,result:snap(tr),admitted:false,reason:'instrumented accessors and delegating push override; corroboration under wrapper only, not ordinary source proof'};
assert.deepEqual(events.map(e=>e.kind==='slot-write'?e.field:e.kind),['pedalDown','last','local-array-append']);
// Read-only pins after whole evidence collection.
pinned('source');pinned('caller');pinned('test');pinned('compiler');
console.log(JSON.stringify({schema:'SBS.AggregateSourceEvidence.1',pins,compiler:ts.version,prior_scalar_ir_hash:scalar_seal,scalar_dependency:scalar,inventory_source_fields:Object.keys(inv.fields),source_span:inv.span(inv.klass),qualified_ir:ir,
 refused,actual_source_sha256:sha(inv.klass.getText(inv.ast)),isolated_js_sha256:sha(compiled.outputText),native_rows:samples,
 alias_scoped_probe:aliases,outside_admission_override:override,controlled_trace_diagnostic:trace_diagnostic,
 evidence_scope:'actual isolated class/TS compiler/ordinary typed fresh receiver fixtures; no application/React/MIDI or audio runtime; no arbitrary alias/dynamic dispatch/exception/durable proof'},null,2));
