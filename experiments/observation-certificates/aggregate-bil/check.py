"""Independent typed BIL interpreter, ordered local effects and native source row audit."""
import json,hashlib,itertools,os,copy
from pathlib import Path
BASE=Path(os.getenv('SBS_LAB','/Users/g4i/lab'));SRC=BASE/'rhythm/src/music/midiCapture.ts';BYTES=SRC.read_bytes()
HERE=Path(__file__).parent;ARC=BASE/'code-formalization/experiments/observation-certificates/ts-state-inventory'
def h(b):return hashlib.sha256(b).hexdigest()
def digest(x):return h(json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode())
def ck(x,m='check'):
 if not x:raise ValueError(m)
def anchors(v):
 if isinstance(v,dict):
  if set(('bytes','lines','sha256','kind'))<=v.keys():
   a,b=v['bytes'];ck(0<=a<b<=len(BYTES) and h(BYTES[a:b])==v['sha256'],'source anchor')
   ck(v['lines']==[BYTES[:a].count(b'\n')+1,BYTES[:b].count(b'\n')+1],'source lines')
  for x in v.values():anchors(x)
 elif isinstance(v,list):
  for x in v:anchors(x)
def typ(e,ir,scalar):
 ck('source' in e,'missing expression source');anchors(e['source']);op=e['op'];types=ir['storage_fields'];args=ir['args']
 if op=='state':t=types[e['field']]
 elif op=='arg':t=args[e['field']]
 elif op=='undefined':t='undefined'
 elif op=='int':ck(type(e['value']) is int,'integer');t='exact-int'
 elif op=='bool':ck(type(e['value']) is bool);t='bool'
 elif op in ('eq','neq'):
  ts=[typ(a,ir,scalar) for a in e['args']];ck(len(ts)==2 and (ts[0]==ts[1] or set(ts)=={'option-int','undefined'}),'equality type');t='bool'
 elif op=='call_qualified_owner':
  ck(e['target']=='position' and e['dependency_ir_sha256']==digest(scalar)==ir['dependencies']['position'],'call dependency')
  ck([typ(a,ir,scalar) for a in e['args']]==['exact-int'],'call arg');t='exact-int'
 else:raise ValueError('unsupported expression')
 ck(t==e['type'],'forged expression type');return t
def program_check(ir,scalar):
 ck(ir['method']=='sustain' and ir['args']=={'down':'bool','timeMs':'exact-int'},'method/arg port')
 ck(ir['storage_fields']=={'last':'exact-int','limitMs':'exact-int','pedalDown':'bool','startedAt':'option-int'},'state port')
 ck(set(ir['schemas'])=={'pedal'} and [[x['field'],x['type']] for x in ir['schemas']['pedal']['element_schema']]==[['time','exact-int'],['down','bool']],'array schema')
 ck(ir['dependencies']=={'position':digest(scalar)},'dependency checks')
 def visit(program):
  for n in program:
   op=n['op'];anchors(n)
   if op=='if':ck(typ(n['cond'],ir,scalar)=='bool','guard');visit(n['then'])
   elif op=='return_undefined':continue
   elif op=='write_owner_slot':ck(n['effect_region']=='owner-local-slot' and n['field'] in ('pedalDown',) and ir['storage_fields'][n['field']]==typ(n['value'],ir,scalar),'slot write contract')
   elif op=='append_owner_array':
    ck(n['field']=='pedal' and n['effect_region']=='owner-local-referent','append region')
    obj=n['value'];ck(obj['op']=='allocate_record' and obj['type']=='fresh-plain-record','fresh record')
    fs=obj['fields'];ck([f['field'] for f in fs]==['time','down'] and [typ(f['value'],ir,scalar) for f in fs]==['exact-int','bool'],'ordered record port')
   else:raise ValueError('unknown BIL statement')
 visit(ir['program'])
 ck(ir['program'][-1]['op']=='return_undefined' and ir['program'][-1]['implicit'],'explicit fallthrough cut')
def scalar_call(scalar,state,arg,journal):
 def ev(t):
  p,*a=t
  if p=='state':return state[a[0]]
  if p=='arg':ck(a==['timeMs']);return arg
  if p=='undefined':return None
  if p=='int':return a[0]
  if p=='eq':l,r=map(ev,a);return type(l) is type(r) and l==r
  if p in ('min','max','sub'):
   l,r=map(ev,a);ck(type(l) is type(r) is int,'noninteger')
   return min(l,r) if p=='min' else max(l,r) if p=='max' else l-r
  raise ValueError('scalar expression')
 def step(ops):
  for n in ops:
   if n['op']=='if':
    if ev(n['cond']):
     k,v=step(n['then'])
     if k:return True,v
   elif n['op']=='assign':
    field=n['field'];ck(field=='last','scalar effect scope')
    v=ev(n['value']);journal.append(['owner-local-slot-write',field,state[field],v]);state[field]=v
   elif n['op']=='return':return True,ev(n['value'])
   else:raise ValueError('scalar statement')
  return False,None
 tag,value=step(scalar['program']);ck(tag and type(value) is int,'scalar value terminal');return value
def execute(ir,scalar,inp):
 state=copy.deepcopy(inp['before']);args={k:inp[k] for k in ('down','timeMs')};journal=[]
 old_item_ids=['pre-item-'+str(i) for i in inp['pre_item_alias_partition']];ck(len(old_item_ids)==len(state['pedal']),'alias partition shape');ids=list(old_item_ids)
 def expr(e):
  op=e['op']
  if op=='state':return state[e['field']]
  if op=='arg':return args[e['field']]
  if op=='undefined':return None
  if op in ('int','bool'):return e['value']
  if op in ('eq','neq'):
   a,b=map(expr,e['args']);v=type(a) is type(b) and a==b
   return v if op=='eq' else not v
  if op=='call_qualified_owner':return scalar_call(scalar,state,expr(e['args'][0]),journal)
  if op=='allocate_record':
   # Evaluate field expressions in exact source order. Nested qualified call can write
   # owner-local state before fresh record value and before aggregate append.
   v={}
   for f in e['fields']:v[f['field']]=expr(f['value'])
   journal.append(['transient-record-value-ready',[v['time'],v['down']]])
   return v
  raise ValueError('expression')
 def step(ops):
  for n in ops:
   op=n['op']
   if op=='if':
    q=expr(n['cond']);ck(type(q) is bool)
    if q and step(n['then']):return True
   elif op=='return_undefined':return True
   elif op=='write_owner_slot':
    f=n['field'];v=expr(n['value']);journal.append(['owner-local-slot-write',f,state[f],v]);state[f]=v
   elif op=='append_owner_array':
    f=n['field'];r=expr(n['value']);value=[r['time'],r['down']]
    journal.append(['owner-local-referent-append',f,len(state[f]),value])
    state[f].append(value);ids.append('fresh-item-'+str(len(ids)))
   else:raise ValueError('statement')
  return False
 ck(step(ir['program']),'missing undefined result')
 identity={'before_alias_partition':[old_item_ids.index(x) for x in old_item_ids],'after_alias_partition':[ids.index(x) for x in ids],'same_outer_array':True,'prefix_item_refs':ids[:len(old_item_ids)]==old_item_ids,'same_held_handle':True,'same_notes_handle':True,'added_count':len(ids)-len(old_item_ids),'new_item_fresh':ids[-1] not in old_item_ids if len(ids)>len(old_item_ids) else None}
 return state,journal,identity
def expected_input():
 histories=[([],[]),([[0,False]],[0]),([[0,True]],[0]),([[0,True],[0,False]],[0,1]),([[0,True],[0,True]],[0,0])]
 for L in range(3):
  for S in (None,0,1):
   for l in range(L+1):
    for pd in (False,True):
     for d in (False,True):
      for t in range(4):
       for H,ids in histories:
        yield {'before':{'startedAt':S,'last':l,'limitMs':L,'pedalDown':pd,'pedal':H,'notes':0,'held':0},'pre_item_alias_partition':ids,'down':d,'timeMs':t}
def oracle(inp):
 s=copy.deepcopy(inp['before']);j=[];down=inp['down'];t=inp['timeMs']
 if down!=s['pedalDown']:
  j.append(['owner-local-slot-write','pedalDown',s['pedalDown'],down]);s['pedalDown']=down
  if s['startedAt'] is not None:
   old=s['last'];s['last']=min(s['limitMs'],max(old,t-s['startedAt']))
   j.append(['owner-local-slot-write','last',old,s['last']])
   value=[s['last'],down];j.append(['transient-record-value-ready',value])
   j.append(['owner-local-referent-append','pedal',len(s['pedal']),value]);s['pedal'].append(value)
 k=len(j)
 ids=inp['pre_item_alias_partition'];idt={'before_alias_partition':ids,'after_alias_partition':ids+[len(ids)] if k==4 else ids,'same_outer_array':True,'prefix_item_refs':True,'same_held_handle':True,'same_notes_handle':True,'added_count':int(k==4),'new_item_fresh':True if k==4 else None}
 return s,j,idt
def compare(d):
 scalar=d['scalar_dependency'];ir=d['qualified_ir'];program_check(ir,scalar)
 expected=list(expected_input());native=d['native_rows']
 ck([r['input'] for r in native]==expected,'incomplete or forged coverage')
 counts={'total':0,'same_down_zero_effects':0,'changed_before_start_one_write':0,'changed_started_two_slot_writes_record_append':0,'actual_native_array_and_item_identity_agree':0}
 sample_journal={}
 for row,inp in zip(native,expected):
  state,j,identity=execute(ir,scalar,inp)
  s0,j0,id0=oracle(inp)
  ck(state==s0==row['after'] and j==j0,'source-BIL and independent oracle/native mismatch')
  ck(row['returned_undefined'] is True and identity==id0==row['identity'],'native return or identity mismatch')
  ck(0<=state['last']<=state['limitMs'])
  ck(state['pedalDown']==inp['down'])
  group={0:'same_down_zero_effects',1:'changed_before_start_one_write',4:'changed_started_two_slot_writes_record_append'}[len(j)];counts[group]+=1;counts['total']+=1;counts['actual_native_array_and_item_identity_agree']+=1
  if group not in sample_journal:sample_journal[group]={'input':inp,'post':state,'ordered_derived_local_journal':j}
 return counts,sample_journal
def verify(d):
 ck(H_SOURCE==d['pins']['source'][1],'source pin')
 for f,h0 in d['basis']['archive_pins'].items():ck(h((ARC/f).read_bytes())==h0,'basis pin')
 prior=json.loads((ARC/'inventory-results.json').read_text())
 ck(d['scalar_dependency']==prior['scalar_bil'] and digest(d['scalar_dependency'])==d['prior_scalar_ir_hash'],'scalar dependency changed')
 anchors(d['qualified_ir']);anchors(d['scalar_dependency']);anchors(d['source_span'])
 counts,j=compare(d)
 # Source inventory was accepted separately. This native alias proof concerns only actual class
 # fixture; no external caller allowed to mutate aliases while admitted aggregate step runs.
 a=d['alias_scoped_probe'];ck(a=={'snapshot_distinct_list':True,'first_snapshot_length':1,'second_snapshot_length':2,'first_item_shared':True,'first_item_stable':[1,True],'retained_outer_alias_observes_append':True},'alias fixture')
 u=d['outside_admission_override'];ck(u=={'pedal_length':0,'last':1,'pedalDown':True,'opaque_event':[{'time':1,'down':True}]},'outside admission counterexample')
 diagnostic=d['controlled_trace_diagnostic'];ck(diagnostic['admitted'] is False)
 tx=diagnostic['events'];ck(tx==[{'kind':'slot-write','field':'pedalDown','before':False,'after':True},{'kind':'slot-write','field':'last','before':0,'after':1},{'kind':'local-array-append','record':[1,True]}],'instrumented diagnostic')
 controls={}
 def test(name,change):
  x=copy.deepcopy(d);change(x)
  try:compare(x)
  except (ValueError,KeyError):controls[name]='refused'
  else:raise ValueError('false acceptance '+name)
 test('forged_scalar_dependency',lambda x:x['qualified_ir']['dependencies'].__setitem__('position','0'*64))
 test('missing_native_row',lambda x:x['native_rows'].pop())
 test('durable_effect_fabrication',lambda x:x['qualified_ir']['program'][2]['then'][0].__setitem__('effect_region','durable-publication'))
 def drop_call(x):
  n=x['qualified_ir']['program'][2]['then'][0]['value']['fields'][0]['value'];src=n['source'];n.clear();n.update(op='arg',field='timeMs',type='exact-int',source=src)
 test('drop_position_side_effect',drop_call)
 def reorder(x):p=x['qualified_ir']['program'];p[1],p[2]=p[2],p[1]
 test('reorder_append_before_pedalDown_with_same_final_value',reorder)
 return {'schema':'SBS.AggregateBIL.Audit.1','source_sha256':H_SOURCE,'source_evidence_sha256':digest(d),'scalar_dependency_sha256':digest(d['scalar_dependency']),'aggregate_ir_sha256':digest(d['qualified_ir']),
 'native_points':counts,'journal_examples':j,'alias_probe':a,'outside_scope_probe':u,'controlled_trace_diagnostic':diagnostic,'refused_AST':d['refused'],'negative_checker_controls':controls,
 'handoff':{'status':'SCOPED_OWNER_AGGREGATE_BIL_RELATION_WITH_NATIVE_CORROBORATION','port':'owned class-state exact typed scalar+pedal record array, Boolean down, exact integer timeMs','cut':'sustain method success returns undefined+post owner+ordered local journal','basis':'actual source AST spans, prior exact position IR plus ordinary owner aggregate type fields','identity_scope':'same owner array, prefix item identities retained and fresh appended record; isolated standard JS fixture','durable_effect':'NOT_ADMITTED in primitive relation; no durable claim from local writes or returned snapshot','alias_scope':'existing item identities may appear in shallow snapshots; external aliases of mutable outer array or overridden push require separate observer relation or UNKNOWN','terminal_scope':'normal synchronous admitted execution only; allocation failure, thrown/overridden methods and unconstrained aliases remain UNKNOWN','compatibility':'one shared relation Value/Terminal + effect envelope with typed owned-slot and referent append; do not treat owner field assignment vs aggregate reference mutation as identical effect'},
 'limitations':'native ordinary finite fixture exact compare, derived ordered local journal checked independently, instrumented accessors/push outside scope only diagnostic; no production React/device/async/audio, arbitrary Map lowering, exceptions or whole-app/native proof'}
H_SOURCE=h(BYTES)
if __name__=='__main__':print(json.dumps(verify(json.loads((HERE/'source-results.json').read_text())),sort_keys=True,indent=2))
