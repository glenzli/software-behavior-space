"""Independent bounded typed BIL validator and oracle comparison."""
import copy,json,itertools,hashlib,os
from pathlib import Path
ROOT=Path(os.getenv('SBS_LAB','/Users/g4i/lab'))/'rhythm'
D=Path(__file__).with_name('inventory-results.json')
S=ROOT/'src/music/midiCapture.ts';SOURCE=S.read_bytes()
H=lambda b:hashlib.sha256(b).hexdigest()
def ck(x,m='check'):
 if not x:raise ValueError(m)
def digest(d):return H(json.dumps(d,sort_keys=True,separators=(',',':')).encode())
def anchor(s):
 a,b=s['bytes'];ck(0<=a<b<=len(SOURCE),'source bounds');ck(H(SOURCE[a:b])==s['sha256'],'source anchor mismatch')
 ck(s['lines']==[SOURCE[:a].count(b'\n')+1,SOURCE[:b].count(b'\n')+1],'line provenance')
def allanchors(x):
 if isinstance(x,dict):
  if set(('bytes','lines','sha256','kind'))<=x.keys():anchor(x)
  for v in x.values():allanchors(v)
 elif isinstance(x,list):
  for v in x:allanchors(v)
def sem(term,st,args):
 op,*a=term
 if op=='state':return st[a[0]]
 if op=='arg':return args[a[0]]
 if op=='undefined':return None
 if op=='int':ck(type(a[0]) is int,'literal');return a[0]
 if op=='eq':
  x,y=map(lambda t:sem(t,st,args),a);return type(x) is type(y) and x==y
 if op in ('sub','min','max'):
  x,y=map(lambda t:sem(t,st,args),a);ck(type(x) is type(y) is int,'noninteger')
  return (x-y if op=='sub' else min(x,y) if op=='min' else max(x,y))
 raise ValueError('operator')
def static_type(term,known):
 op,*a=term
 if op=='state':
  ck(len(a)==1 and a[0] in ('startedAt','limitMs','last'),'typed field')
  return 'option_int' if a[0]=='startedAt' and not known else 'int'
 if op=='arg':ck(a==['timeMs']);return 'int'
 if op=='undefined':ck(not a);return 'undefined'
 if op=='int':ck(len(a)==1 and type(a[0]) is int);return 'int'
 if op=='eq':
  ck(len(a)==2);x,y=map(lambda t:static_type(t,known),a)
  ck(x==y or set((x,y))=={'option_int','undefined'});return 'bool'
 if op in ('sub','min','max'):
  ck(len(a)==2 and all(static_type(t,known)=='int' for t in a),'numeric domain/guard')
  return 'int'
 raise ValueError('typed operator')
def type_program(program):
 known=False
 for i,op in enumerate(program):
  anchor(op['source'])
  if op['op']=='if':
   ck(i==0 and op['cond']==['eq',['state','startedAt'],['undefined']],'not supported flow refinement')
   ck(static_type(op['cond'],known)=='bool')
   ck(len(op['then'])==1 and op['then'][0]['op']=='return' and static_type(op['then'][0]['value'],False)=='int','no early return')
   anchor(op['then'][0]['source']);known=True # fallthrough implies defined startedAt
  elif op['op']=='assign':
   ck(op['field']=='last' and static_type(op['value'],known)=='int','slot type/frame guard')
  elif op['op']=='return':ck(i==len(program)-1 and static_type(op['value'],known)=='int','return')
  else:raise ValueError('program statement')
 ck(program[0]['op']=='if' and program[-1]['op']=='return' and known)
def execute(program,state,time):
 st=dict(state);events=[]
 def step(ops):
  for n in ops:
   k=n['op']
   if k=='if':
    b=sem(n['cond'],st,{'timeMs':time});ck(type(b) is bool)
    if b:
     tag,r=step(n['then'])
     if tag:return tag,r
   elif k=='assign':
    x=n['field'];before=st[x];v=sem(n['value'],st,{'timeMs':time});st[x]=v;events.append(('owner-local-write',x,before,v))
   elif k=='return':return True,sem(n['value'],st,{'timeMs':time})
   else:raise ValueError('step op')
  return False,None
 tag,v=step(program);ck(tag,'no value cut')
 return v,st,events
def expected_rows():
 for L in range(4):
  for start in (None,0,1,2):
   for last in range(L+1):
    for t in range(6):yield {'startedAt':start,'last':last,'limitMs':L,'timeMs':t}
def compare(x):
 program=x['scalar_bil']['program'];type_program(program)
 rows=x['native_rows'];exp=list(expected_rows());ck([r['input'] for r in rows]==exp,'exact full finite coverage failure')
 count={'points':0,'value_absent_start_no_writes':0,'value_defined_start_one_slot_write':0,'unchanged_frame_fields_exact_fixture':0}
 for d,row in zip(exp,rows):
  s={k:v for k,v in d.items() if k!='timeMs'}
  ret,post,e=execute(program,s,d['timeMs'])
  # Independent direct arithmetic and state-frame rule, not merely execute lowered BIL twice.
  old=s['last'];L=s['limitMs'];start=s['startedAt'];t=d['timeMs']
  expected_last=old if start is None else min(L,max(old,t-start))
  expected_ret=0 if start is None else expected_last
  expected_post={**s,'last':expected_last,'pedalDown':False,'notes':0,'pedal':0,'held':0}
  ck(ret==expected_ret==row['return'] and post=={k:expected_post[k] for k in s} and row['post']==expected_post,'native vs source-BIL/formula disagreement')
  ck(0<=old<=expected_last<=L,'bounded monotone law')
  ck((not e and post==s) if start is None else (e==[('owner-local-write','last',old,expected_last)]),'local write effect')
  if start is not None:
   if t<=start+old:ck(expected_last==old,'earlier time no change')
   if t>=start+L:ck(expected_last==L,'saturate')
   rr,ps,_=execute(program,post,t);ck((rr,ps)==(ret,post),'same-time state idempotence')
  count['points']+=1;count['unchanged_frame_fields_exact_fixture']+=1;count['value_absent_start_no_writes' if start is None else 'value_defined_start_one_slot_write']+=1
 return count
def verify(x):
 ck(H(SOURCE)==x['pins']['source'][1],'source pin')
 # Every emitted byte/line span checked independently; no broad text-only extraction claim.
 allanchors(x)
 field=set(x['state_candidates']);ck(field=={'startedAt','last','pedalDown','notes','pedal','held','limitMs'},'inventory field mismatch')
 for m,v in x['method_inventory'].items():ck(set(v['known_may']['reads']+v['known_may']['writes'])<=field,'undeclared field')
 # Independent expected method occurrence facts and call graph shape, not a proof of
 # all actual effects/owners or arbitrary alias relations.
 for m,ws in [('position',{'last'}),('finish',{'last'}),('keys',{'held','last','notes','pedal','startedAt'}),('sustain',{'last','pedal','pedalDown'})]:
  ck(set(x['method_inventory'][m]['known_may']['writes'])==ws,'missed structural write')
 ct=x['method_inventory']['<constructor>'];ck(set(ct['known_may']['writes'])==field,'initializer candidate completeness')
 local=next(k for k in x['method_inventory'] if k.startswith('keys/finish@'))
 ck({a['name'] for a in x['method_inventory'][local]['closure_captures']}=={'this','time'},'lexical capture')
 scalar=compare(x)
 # Concrete distinct native fixture histories from source inventory. These are isolated class
 # actions with synthetic single key, not a MIDI performance or actual React caller execution.
 syn=x['synthetic'];ck(syn['finish_advances_time']['before']==[10,0] and syn['finish_advances_time']['post_note_end']==[10,5] and syn['finish_advances_time']['note_count_equal']==1,'hidden last counterexample')
 ck(syn['shallow_completed_note_alias']['direct_reference_equal'] is True and syn['shallow_completed_note_alias']['after_mutating_returned_synthetic_item']==7,'alias counterexample')
 controls={}
 def refuses(key,mod,fn):
  y=copy.deepcopy(x);mod(y)
  try:fn(y)
  except ValueError:controls[key]='refused'
  else:raise ValueError('false acceptance '+key)
 refuses('changed_BIL_assign_semantics',lambda y:y['scalar_bil']['program'][1]['value'].__setitem__(0,'max'),compare)
 refuses('missing_native_row',lambda y:y['native_rows'].pop(),compare)
 refuses('forged_anchor',lambda y:y['scalar_bil']['program'][1]['source'].__setitem__('sha256','0'*64),compare)
 refuses('drop_option_guard',lambda y:y['scalar_bil']['program'].pop(0),compare)
 refs=x['caller_cut_inventory'];ck(refs and {'finish','receive','arm','stop'}<=refs.keys(),'caller inventory')
 # Caller cut has independent source pin; these AST observations are occurrence evidence,
 # not verified React scheduling/async lifetime closure.
 app=(ROOT/'src/components/MidiRecordingDialog.tsx').read_bytes();ck(H(app)==x['pins']['caller'][1])
 ck(x['mutation_inventory_controls']=={'computed_assignment_marks_unknown':True,'increment_records_slot_read_write':True,'alias_indirect_call_explicit_unknown':True,'alias_unknown_note':'read of alias handle observed, arbitrary alias mutation is not silently frame'})
 return {'schema':'SBS.SourceInventory.Audit.1','source_sha256':H(SOURCE),'compiler':x['compiler'],'inventory_evidence_sha256':digest(x),'state_candidates':len(field),'callable_nodes':len(x['method_inventory']),'call_edges':len(x['call_edges']),'scalar_verified':scalar,
 'native_scope':'finite structural owner fixture; class actual isolated TS compiler/Node, no app execution',
 'static_inventory_status':'CONDITIONAL_STRUCTURAL_OCCURRENCE_AND_CALL_CLOSURE',
 'bil_qualification':{'status':'SCOPED_LOWERED_SCALAR_RELATION_WITH_NATIVE_CORROBORATION','source_pin':H(SOURCE),'method_span':x['scalar_bil']['source'],'typed_ir_sha256':digest(x['scalar_bil']),'qualifier_assumptions':x['scalar_bil']['assumptions'],'input_port':'startedAt:option exact-int,last:bounded exact-int,limitMs:nonnegative exact-int, action.timeMs:exact-int', 'output_port':'Value(return exact-int,post owner)+local slot-write journal (no write on absent branch)', 'frame_rule':'only last changes on defined-start path; no claim of arbitrary JavaScript receiver ownership; no product callback proof','candidate_consumer':'generic scalar owned-record/frame verifier; mutable TS owner, not Rust move/return identity'},
 'probe_manifest_candidates':[{'id':'rhythm-finish-hidden-last','source_cut':'isolated class, future action after finish intentionally allowed','known_observation':'equal noteCount and held count, different last after optional snapshot','required_distinction':'same subsequent off/finish yields note end10 vs5','native_witness':syn['finish_advances_time'],'open_obligation':'caller finishes and clears reference normally; prove actual lifetime/no retained callbacks before regarding this as production risk'},
 {'id':'rhythm-finish-shallow-alias','source_cut':'isolated completed note returned by finish, direct synthetic caller mutates one item','required_distinction':'earlier snapshot shares item with owner; next snapshot sees changed field','native_witness':syn['shallow_completed_note_alias'],'open_obligation':'prove caller-level immutability/non-escape if treating returned list as immutable value; no actual app modification'}],
 'unsupported_lowering':x['unsupported'],'negative_controls':controls,'limitations':x['limitations'],'caller_scope':'occurrence AST of finish/receive/arm/stop; no React ref generation, timer, disconnect or async event proof'}
if __name__=='__main__':print(json.dumps(verify(json.loads(D.read_text())),sort_keys=True,indent=2))
