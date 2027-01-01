const aggregate=JSON.parse(fs.readFileSync(new URL('aggregate.json',import.meta.url),'utf8'));
const original=lowerAggregate(inv,'sustain',{position:scalar});
assert.deepEqual(canonical(original),canonical(aggregate.qualified_ir));
const needle='if (down === this.pedalDown) return;';
assert.equal(source.split(needle).length,2);
const variants={
 actual:source,
 delete_duplicate_guard:source.replace(needle,'/* private counterfactual: duplicate accepted */'),
 clock_only_duplicate:source.replace(needle,'if (down === this.pedalDown) { this.position(timeMs); return; }')
};
const cases=[
 {id:'duplicate_clock_advance',start:0,last:0,limit:2,old:false,down:false,t:1},
 {id:'normal_changed_control',start:0,last:0,limit:2,old:false,down:true,t:1},
 {id:'duplicate_unstarted_control',start:null,last:0,limit:2,old:false,down:false,t:1}
];
const out={};
for(const [name,text] of Object.entries(variants)){
 const fresh=inventory(text,'MidiCapture'),sc=lowerScalar(fresh,'position');
 const candidate={facet:name,source_sha256:sha(text),scalar_ir:sc,qualification_scope:name==='actual'?'actual pinned source isolated class':'private counterfactual actual source plus stated exact single-site edit; no application changes'};
 assert.deepEqual(sc,scalar);
 try{candidate.aggregate_ir=lowerAggregate(fresh,'sustain',{position:sc});candidate.aggregate_lowering='ADMITTED_FRAGMENT_CANDIDATE';}
 catch(e){candidate.aggregate_lowering='UNKNOWN';candidate.unknown_reason=e.message}
 const c=ts.transpileModule(fresh.klass.getText(fresh.ast),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
 assert.equal(c.diagnostics.length,0);
 const ctx=vm.createContext({exports:{}});vm.runInContext(c.outputText,ctx,{timeout:1000});const Cls=ctx.exports.MidiCapture;
 candidate.native_source_sha256=sha(fresh.klass.getText(fresh.ast));candidate.isolated_js_sha256=sha(c.outputText);
 candidate.probes=cases.map(input=>{
  const cap=new Cls(input.old,input.limit);cap.startedAt=input.start===null?undefined:input.start;cap.last=input.last;
  const target=cap.sustain(input.down,input.t);
  return {id:input.id,input,returned_undefined:target===undefined,after:{last:cap.last,pedalDown:cap.pedalDown,pedal:cap.pedal.map(r=>[r.time,r.down]),capacity:cap.limitMs},same_owner_array_native:true};
 });
 // actual owner array identity corroboration separately; avoid false strength from constant flag.
 for(const w of candidate.probes){
  const c=new Cls(w.input.old,w.input.limit);c.startedAt=w.input.start===null?undefined:w.input.start;c.last=w.input.last;const prior=c.pedal;c.sustain(w.input.down,w.input.t);
  assert(c.pedal===prior);
 }
 out[name]=candidate;
}
assert.equal(out.actual.aggregate_lowering,'ADMITTED_FRAGMENT_CANDIDATE');
assert.equal(out.delete_duplicate_guard.aggregate_lowering,'ADMITTED_FRAGMENT_CANDIDATE');
assert.equal(out.clock_only_duplicate.aggregate_lowering,'UNKNOWN');
pinned('source');pinned('test');pinned('caller');pinned('compiler');
console.log(JSON.stringify({schema:'SBS.EvaluabilityVariantNative.1',source_pin:pins.source,compiler:ts.version,original_source_sha256:sha(source),unchanged_method_span:scalar.source,variants:out,
 scope:'isolated actual source and two private counterfactual source variants; not production tests/semantics or proof for arbitrary variants'},null,2));
