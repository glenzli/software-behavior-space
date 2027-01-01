"""Evaluability ledger: explicit guard-region and independent proposed requirement scopes."""
import json,hashlib,os,itertools,copy
from pathlib import Path
HERE=Path(__file__).parent;LAB=Path(os.getenv('SBS_LAB','/Users/g4i/lab'))
ARC=LAB/'code-formalization/experiments/observation-certificates'
AGG=ARC/'aggregate-bil'
if not AGG.exists():AGG=Path('/tmp/sbs-astra62-aggregate-bil-0101')
def H(x):return hashlib.sha256(x).hexdigest()
def dig(x):return H(json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode())
def ck(x,m='check'):
 if not x:raise ValueError(m)
def pinned(path,expected):b=path.read_bytes();ck(H(b)==expected,'archive pin '+str(path));return json.loads(b)
def strip(x):
 # Remove only coordinate spans; semantics, region, dependency IDs, evaluation metadata retained.
 if isinstance(x,dict):return {k:strip(v) for k,v in x.items() if k not in ('source','member_source')}
 if isinstance(x,list):return [strip(v) for v in x]
 return x
TEMP={
 'U':{'when':'startedAt=undefined','clock_mode':'absent','started':False,'delta_increases':False},
 'R':{'when':'defined start s and t-s<=last','clock_mode':'retain','started':True,'delta_increases':False},
 'A':{'when':'defined start s and last<t-s<limit','clock_mode':'advance','started':True,'delta_increases':True},
 'SN':{'when':'defined start s and t-s>last and t-s>=limit and last<limit','clock_mode':'new-saturation','started':True,'delta_increases':True},
 'SS':{'when':'defined start s and t-s>last and t-s>=limit and last=limit','clock_mode':'already-at-cap','started':True,'delta_increases':False}
}
def clauses(s,last,L,t):
 if s is None:return ['U']
 u=t-s;ck(0<=last<=L)
 return [a for a,z in [('R',u<=last),('A',last<u<L),('SN',u>last and u>=L and last<L),('SS',u>last and u>=L and last==L)] if z]
def region(s,last,L,t):c=clauses(s,last,L,t);ck(len(c)==1,'not disjoint cover');return c[0]
def scalar_region(inp):return region(inp['startedAt'],inp['last'],inp['limitMs'],inp['timeMs'])
def aggregate_region(inp):
 b=inp['before'];return ('same' if b['pedalDown']==inp['down'] else 'different')+':'+region(b['startedAt'],b['last'],b['limitMs'],inp['timeMs'])
def all_region_ids(a):return list(TEMP) if a=='position' else [c+':'+r for c in ('same','different') for r in TEMP]
def facts(a,r,variant='actual'):
 if a=='position':
  t=TEMP[r];started=t['started']
  return {'started':started,'clock_matches_clamp':True,'last_monotone':True,'within_limit':True,'last_increased':t['delta_increases'],
   'slot_writes':int(started),'local_append_count':0,'pd_write_count':0,'last_write_count':int(started),
   'same_time_second_state_change':False,'same_time_second_slot_write':started,
   'normal_undefined_return':False,'local_durable_events':0}
 c,r0=r.split(':');t=TEMP[r0];same=c=='same';started=t['started']
 active=(not same) if variant=='actual' else True
 position=active and started;append=active and started;inc=position and t['delta_increases']
 return {'same':same,'started':started,'selected_active_branch':active,'last_increased':inc,
    'pd_matches_input':True,'pd_changed':not same,'last_monotone':True,'within_limit':True,
    'last_write_count':int(position),'pd_write_count':int(active),'local_append_count':int(append),
    'slot_writes':int(active)+int(position),'transient_record_ready_count':int(append),
    'same_state_after':same and not inc and not append,'owner_array_same_identity':True,'old_elements_and_alias_partition_preserved':True,
    'normal_undefined_return':True,'clock_matches_clamp':not started or position or not t['delta_increases'],
    'policy_append_expected':int((not same) and started),'local_durable_events':0}
F=lambda k:['fact',k]
L=lambda v:['lit',v]
EQ=lambda a,b:['eq',a,b]
AND=lambda *x:['and',*x]
NOT=lambda a:['not',a]
def pred(e,f):
 op,*a=e
 if op=='fact':return f[a[0]]
 if op=='lit':return a[0]
 if op=='eq':
  l,r=map(lambda x:pred(x,f),a);return type(l) is type(r) and l==r
 if op=='and':return all(pred(x,f) for x in a)
 if op=='not':return not pred(a[0],f)
 raise ValueError('unsupported requirement op')
# Explicit research requirements, NOT inferred acceptance criteria. No product-authority claim.
def req(id,action,pre,p,interpretation,origin='independent proposed local research contract'):
 return {'id':id,'action':action,'when':pre,'predicate':p,'description':interpretation,'specification_origin':origin}
ALL=L(True)
REQUIREMENTS=[
 req('P.time-bound','position',ALL,AND(F('last_monotone'),F('within_limit')),'local time state monotone and bounded'),
 req('P.same-time-state-idempotence','position',ALL,NOT(F('same_time_second_state_change')),'repeated same time leaves state same after first call'),
 req('P.no-same-time-write','position',ALL,NOT(F('same_time_second_slot_write')),'alternative intent: second same time must cause no local write; state equality not sufficient','unratified alternative requirement'),
 req('P.unstarted-frame','position',NOT(F('started')),EQ(F('slot_writes'),L(0)),'unstarted path does not change owner slots'),
 req('S.boolean-intent','sustain',ALL,F('pd_matches_input'),'post pedalDown matches request'),
 req('S.time-bound','sustain',ALL,AND(F('last_monotone'),F('within_limit')),'local time state remains bounded and monotone'),
 req('S.transition-append','sustain',ALL,EQ(F('local_append_count'),F('policy_append_expected')),'append exactly once iff pedal state changed and capture started'),
 req('S.identity-frame','sustain',ALL,AND(F('owner_array_same_identity'),F('old_elements_and_alias_partition_preserved')),'ordinary owner array and pre-existing items maintain identity and alias classes'),
 req('S.duplicate-inert','sustain',F('same'),AND(F('same_state_after'),EQ(F('slot_writes'),L(0)),EQ(F('local_append_count'),L(0))),'alternative A: same-down message is state+effect no-op','unratified alternative requirement'),
 req('S.duplicate-clock','sustain',AND(F('same'),F('started')),AND(F('clock_matches_clamp'),EQ(F('local_append_count'),L(0))),'alternative B: same-down message advances/clamps time but never appends; not requiring no slot write','unratified alternative requirement'),
 req('S.normal-undefined','sustain',ALL,F('normal_undefined_return'),'normal admitted synchronous value return is undefined'),
 req('S.local-not-durable','sustain',ALL,EQ(F('local_durable_events'),L(0)),'no durable effect instruction in this ADMITTED isolated local cut only')
]
def applicable(req,a,r):
 if req['action']!=a:return False
 f=facts(a,r)
 return pred(req['when'],f)
def statuses(a,variant,known=True):
 rows={}
 for r in all_region_ids(a):
  f=facts(a,r,variant) if known else None
  cells={}
  for q in REQUIREMENTS:
   if q['action']!=a:continue
   if not applicable(q,a,r):cells[q['id']]={'status':'NOT_APPLICABLE','reason':'independent precondition excludes region'}
   elif not known:cells[q['id']]={'status':'UNKNOWN_UNQUALIFIED_RELATION','reason':'standalone qualified call expression statement not yet admitted by source adapter'}
   else:cells[q['id']]={'status':'PROVED_CONDITIONAL' if pred(q['predicate'],f) else 'REFUTED_IN_DECLARED_REGION','basis':'guard partition arithmetic and exact admitted scalar/aggregate IR rule, not frequency of tests'}
  rows[r]={'guard':(TEMP[r] if a=='position' else {'down_relation':r.split(':')[0],**TEMP[r.split(':')[1]]}),'mechanical_facts':f,'requirements':cells}
 return rows
def region_bundle(rows,selected):
 # Uniform region guarantee of a *set of explicitly proposed requirements*, not a
 # statistic. A point refutation rules out universal validity but is not a proof
 # that every state in that region is bad.
 out={}
 for r,v in rows.items():
  cells={q:c['status'] for q,c in v['requirements'].items() if q in selected and c['status']!='NOT_APPLICABLE'}
  ss=set(cells.values())
  if not ss:status='NO_APPLICABLE_REQUIREMENT'
  elif 'REFUTED_IN_DECLARED_REGION' in ss:status='UNIFORM_CONTRACT_VIOLATION_IN_REGION'
  elif 'REFUTED_AT_SCOPED_NATIVE_POINT' in ss:status='COUNTEREXAMPLE_POINT_ONLY'
  elif 'UNKNOWN_UNQUALIFIED_RELATION' in ss:status='UNKNOWN_REGION'
  elif ss=={'PROVED_CONDITIONAL'}:status='UNIFORM_CONDITIONAL_GUARANTEE'
  else:raise ValueError('unhandled selected obligation status')
  out[r]={'status':status,'applied_requirements':cells}
 return out

def verify_variant_source_pins(v):
 src=(LAB/'rhythm/src/music/midiCapture.ts').read_bytes()
 ck(H(src)==v['actual']['source_sha256'],'original source drift')
 needle=b'if (down === this.pedalDown) return;';ck(src.count(needle)==1,'edit anchor changed')
 texts={'actual':src,'delete_duplicate_guard':src.replace(needle,b'/* private counterfactual: duplicate accepted */'),
 'clock_only_duplicate':src.replace(needle,b'if (down === this.pedalDown) { this.position(timeMs); return; }')}
 def validate_anchors(x,b):
  if isinstance(x,dict):
   if set(('bytes','lines','sha256','kind'))<=x.keys():
    a,z=x['bytes'];ck(0<=a<z<=len(b) and H(b[a:z])==x['sha256'],'variant anchor drift')
    ck(x['lines']==[b[:a].count(b'\n')+1,b[:z].count(b'\n')+1],'variant anchor lines')
   for a in x.values():validate_anchors(a,b)
  elif isinstance(x,list):
   for y in x:validate_anchors(y,b)
 for k,b in texts.items():
  ck(H(b)==v[k]['source_sha256'],'private variant source identity')
  validate_anchors(v[k]['scalar_ir'],b)
  if 'aggregate_ir' in v[k]:validate_anchors(v[k]['aggregate_ir'],b)
 return {k:{'old_qualification_source_reusable':False,'reason':'exact source pin differs; old production scope stale; private requalification only'} for k in texts if k!='actual'}

def mechanical_shape_check(variants,scalar_original,aggregate_original):
 # New actual source and private variants are bound to fresh AST output. The only
 # relation rules accepted here are the EXACT previously qualified shape and the
 # controlled absence of only the initial guard.
 a=variants['actual'];d=variants['delete_duplicate_guard'];c=variants['clock_only_duplicate']
 ck(a['scalar_ir']==d['scalar_ir']==c['scalar_ir']==scalar_original,'changed scalar dependency')
 ck(a['aggregate_ir']==aggregate_original,'actual AST lowerer drift')
 ps=aggregate_original['program']
 ck([x['op'] for x in ps]==['if','write_owner_slot','if','return_undefined'],'actual admitted source program')
 g=ps[0]['cond'];ck(g['op']=='eq' and [(x['op'],x['field']) for x in g['args']]==[('arg','down'),('state','pedalDown')] and ps[0]['then'][0]['op']=='return_undefined','same guard')
 w=ps[1];ck(w['field']=='pedalDown' and w['value']['op']=='arg' and w['value']['field']=='down','owner slot')
 b=ps[2];ck(b['cond']['op']=='neq' and b['cond']['args'][0]['field']=='startedAt' and b['cond']['args'][1]['op']=='undefined','started guard')
 app=b['then'][0];ck(app['op']=='append_owner_array' and app['field']=='pedal' and app['effect_region']=='owner-local-referent','append cut')
 fs=app['value']['fields'];ck([x['field'] for x in fs]==['time','down'] and fs[0]['value']['op']=='call_qualified_owner' and fs[0]['value']['target']=='position' and fs[0]['value']['dependency_ir_sha256']==dig(scalar_original),'scalar composition')
 ck(fs[1]['value']['op']=='arg' and fs[1]['value']['field']=='down','record value')
 ck(ps[3]['op']=='return_undefined' and ps[3]['implicit'],'normal return')
 # Prior qualified position shape checked by exact typed IR, also check arithmetic tree.
 pp=scalar_original['program']
 ck(pp[0]['cond']==['eq',['state','startedAt'],['undefined']] and pp[0]['then'][0]['value']==['int',0] and pp[1]['field']=='last' and pp[1]['value']==['min',['state','limitMs'],['max',['state','last'],['sub',['arg','timeMs'],['state','startedAt']]]] and pp[2]['value']==['state','last'],'position rule shape')
 # Only absence of duplicate guard and changed spans may differ.
 x=copy.deepcopy(aggregate_original);x['program']=ps[1:]
 ck(strip(d['aggregate_ir'])==strip(x),'not the declared controlled edit')
 ck(c['aggregate_lowering']=='UNKNOWN' and 'aggregate_ir' not in c,'unsupported variant not opaque success')
 ck(a['source_sha256']!=d['source_sha256']!=c['source_sha256'] and a['source_sha256']!=c['source_sha256'],'distinct source version required')
def native_control(v):
 out={}
 for n,record in v.items():
  p={x['id']:x for x in record['probes']}
  ck(p['duplicate_clock_advance']['returned_undefined'] and p['normal_changed_control']['returned_undefined'],'native return')
  out[n]=p
 base=out['actual']['duplicate_clock_advance']['after'];clock=out['clock_only_duplicate']['duplicate_clock_advance']['after'];dr=out['delete_duplicate_guard']['duplicate_clock_advance']['after']
 ck((base['last'],len(base['pedal']))==(0,0) and (clock['last'],len(clock['pedal']))==(1,0) and (dr['last'],len(dr['pedal']))==(1,1),'variant native discrimination')
 ck(out['actual']['normal_changed_control']['after']==out['clock_only_duplicate']['normal_changed_control']['after']==out['delete_duplicate_guard']['normal_changed_control']['after'],'positive control equivalence')
 channel=lambda n:(out[n]['duplicate_clock_advance']['after']['last'],len(out[n]['duplicate_clock_advance']['after']['pedal']))
 partitions={}
 for idxs in [(),(0,),(1,),(0,1)]:
  key='+'.join(('last','append_count')[i] for i in idxs) or 'returned_undefined_only'
  g={}
  for n in out:g.setdefault(tuple(channel(n)[i] for i in idxs),[]).append(n)
  partitions[key]=sorted(sorted(x) for x in g.values())
 ck(len(partitions['last'])==len(partitions['append_count'])==2 and len(partitions['last+append_count'])==3,'probe partitions')
 return out,partitions
def build():
 inv=pinned(ARC/'ts-state-inventory/inventory-results.json','01f910de99080253c3f546672411426dd3f0f20c95136b791b3a22ae6510bc41')
 agg=pinned(AGG/'source-results.json','b661ba7d31ca1d8c693640df7c9849c6b8497da2970041b7925ccf8bf8a8dcc9')
 priorProof=pinned(AGG/'results.json','bf2182877ce9cce7eaeb75da37fde9cec4f0789af59e469854770b890b4e6fe9')
 vr=json.load(open(HERE/'variant-results.json'));v=vr['variants']
 ck(vr['original_source_sha256']==inv['pins']['source'][1],'actual source pin')
 stale=verify_variant_source_pins(v);mechanical_shape_check(v,inv['scalar_bil'],agg['qualified_ir'])
 # Cross-check region cover against previous actual finite native fixture (different
 # from the symbolic inequality argument in report). Provide one nonempty witness
 # per cell for scoped counterexamples. Native counts are validation only.
 scalar_w={};aggregate_w={};f_native=0
 for row in inv['native_rows']:
  inp=row['input'];r=scalar_region(inp);scalar_w.setdefault(r,row);f=facts('position',r);ck((row['post']['last']>inp['last'])==f['last_increased'],'actual scalar region mismatch');f_native+=1
 for row in agg['native_rows']:
  a=row['input'];r=aggregate_region(a);aggregate_w.setdefault(r,row);f=facts('sustain',r)
  ck(row['identity']['added_count']==f['local_append_count'] and row['after']['pedalDown']==a['down'] and (row['after']['last']>a['before']['last'])==f['last_increased'],'actual aggregate region mismatch')
  ck(row['after']['last']>=a['before']['last'] and row['identity']['same_outer_array'] and row['identity']['prefix_item_refs'],'prior actual native frame');f_native+=1
 ck(set(scalar_w)==set(all_region_ids('position')) and set(aggregate_w)==set(all_region_ids('sustain')),'every declared guard region nonempty witness in tested box')
 P=statuses('position','actual')
 S=statuses('sustain','actual')
 M=statuses('sustain','delete_duplicate_guard')
 U=statuses('sustain','clock_only_duplicate',known=False)
 probes,parts=native_control(v)
 # A valid isolated concrete probe can refute a declared requirement even when the
 # current BIL cannot qualify its whole region; positive witness can't prove universal.
 w=probes['clock_only_duplicate']['duplicate_clock_advance'];ri='same:'+region(w['input']['start'],w['input']['last'],w['input']['limit'],w['input']['t'])
 ck(ri=='same:A' and w['after']['last']!=w['input']['last'],'native isolated violation')
 U[ri]['requirements']['S.duplicate-inert']={'status':'REFUTED_AT_SCOPED_NATIVE_POINT','basis':'actual isolated counterfactual class witness, not complete new region or product reachability proof','witness':w}
 dif=[]
 for reg in S:
  cell0=S[reg]['requirements'];cell1=M[reg]['requirements']
  for q in cell0:
   if cell0[q]['status']!=cell1[q]['status']:dif.append([reg,q,cell0[q]['status'],cell1[q]['status']])
 core={q['id'] for q in REQUIREMENTS if q['specification_origin']=='independent proposed local research contract'}
 policies={'core':sorted(core),'core_plus_duplicate_inert_A':sorted(core|{'S.duplicate-inert'}),'core_plus_duplicate_clock_B':sorted(core|{'S.duplicate-clock'})}
 sets={policy:{name:region_bundle(table,set(reqs)) for name,table in [('position_actual',P),('sustain_actual',S),('sustain_delete_guard',M),('sustain_clock_only',U)]} for policy,reqs in policies.items()}
 ck(all(z['status']=='UNIFORM_CONDITIONAL_GUARANTEE' for z in sets['core']['sustain_actual'].values()),'core guarantee cover')
 ck(all(z['status']=='UNIFORM_CONDITIONAL_GUARANTEE' for z in sets['core_plus_duplicate_inert_A']['sustain_actual'].values()),'policy A guard cover')
 ck([r for r,z in sets['core_plus_duplicate_clock_B']['sustain_actual'].items() if z['status']=='UNIFORM_CONTRACT_VIOLATION_IN_REGION']==['same:A','same:SN'],'policy B scope sensitivity')
 ck(sets['core_plus_duplicate_inert_A']['sustain_clock_only']['same:A']['status']=='COUNTEREXAMPLE_POINT_ONLY','point not uniform')
 # Refuse malformed sensitivity claims: wrong controlled source shape, unsupported
 # variant promoted to qualified, or changed-source identity forged.
 controls={}
 def refuses(k,f):
  try:f()
  except ValueError:controls[k]='refused'
  else:raise ValueError('false accepted '+k)
 refuses('forged_remove_more_than_duplicate_guard',lambda:mechanical_shape_check({**v,'delete_duplicate_guard':{**v['delete_duplicate_guard'],'aggregate_ir':{**v['delete_duplicate_guard']['aggregate_ir'],'program':v['delete_duplicate_guard']['aggregate_ir']['program'][1:]}}},inv['scalar_bil'],agg['qualified_ir']))
 refuses('unsupported_clock_variant_called_qualified',lambda:mechanical_shape_check({**v,'clock_only_duplicate':{**v['clock_only_duplicate'],'aggregate_lowering':'ADMITTED_FRAGMENT_CANDIDATE'}},inv['scalar_bil'],agg['qualified_ir']))
 refuses('both_sources_same_identity',lambda:mechanical_shape_check({**v,'delete_duplicate_guard':{**v['delete_duplicate_guard'],'source_sha256':v['actual']['source_sha256']}},inv['scalar_bil'],agg['qualified_ir']))
 ledger=[]
 for k,m in inv['method_inventory'].items():
  common={'action':k,'source':m['source'],'known_occurrence_candidates':m['known_may']}
  if k in ('position','sustain'):
   ledger.append({**common,'relation_status':'SCOPED_BIL_EVALUABLE','mechanical_region_ids':all_region_ids(k),'specification_status':'independent proposed requirements only; product acceptance unset','observation_status':'local typed state and ordered local effects within stated premises; no real app runtime proof'})
  else:
   why={
    '<constructor>':'TS initialization order/implicit field/defaults, runtime ownership and allocation not fully qualified',
    'noteCount':'known array/map access names, no admitted getter/alias/prototype relation',
    'keys':'Map iteration/delete while traversing, key domain/closure/call ordering and alias/exits need qualification',
    'finish':'partial native witnesses of local owner time write and shallow returned alias; full return/Map/effect semantics not qualified'
   }.get(k,'nested callable needs lexical ownership+iterator/callback semantics; known occurrence only')
   ledger.append({**common,'relation_status':'UNKNOWN_FULL_RELATION','specification_status':'product requirement unset','blocker':why})
 ledger += [
 {'action':'MidiRecordingDialog.finish/receive/arm/stop','relation_status':'UNKNOWN_PRODUCT_RUNTIME','known_occurrence_candidates':'source occurrence shows capture.current cleared after optional finish, other async/timer/callback/phase paths','blocker':'identity generation, callback cancellation, React scheduling, external/durable effect and actual reachability not established','specification_status':'need product post-finish action and ownership semantics'},
 {'action':'whole-app durability/persistence','relation_status':'UNKNOWN_PRODUCT_RUNTIME','blocker':'isolated owner-only relation cannot establish external publication/receipt/history scope','specification_status':'actual user-facing durability definition needed'}
 ]
 refused=copy.deepcopy(v);refused['delete_duplicate_guard']['scalar_ir']['source']['sha256']='0'*64
 refuses('forged_variant_anchor',lambda:verify_variant_source_pins(refused))
 return {'schema':'SBS.EvaluabilityLedger.1','basis':vr['basis_pins'],'original_source':v['actual']['source_sha256'],'guard_partition':{'status':'CONDITIONAL_DISJOINT_COMPLETE_BY_ORDER_ARGUMENT','condition':'exact representable integer Δ=t−s; L≥0, 0≤last≤L; start option; bool old/request; ordinary owner/array/builtin/source-cut premises','clock_regions':TEMP,'proof_rule':'undefined vs defined disjoint. Defined Δ≤last else Δ>last; second split by Δ<L vs Δ≥L; saturation split L>last vs L=last. Bool equality independent. Every region witnessed nonempty in native finite box, not production coverage.'},
 'action_inventory':ledger,'proposed_requirements':REQUIREMENTS,'product_spec_unset':['whether duplicate same-down advances clock or must be fully inert','which observations constitute a user-visible successful finish and its legal continuations','what immutable snapshot ownership guarantees to downstream code','actual durability and scheduler obligations'],
 'candidate_bundle_guarantee_regions':{'candidate_sets':policies,'classification':sets,'status_meaning':'uniform conditional guarantee vs uniformly false region vs verified point counterexample vs unknown; not percentage or user-approved acceptance'},'region_ledgers':{'position_actual':P,'sustain_actual':S,'sustain_private_delete_guard':M,'sustain_private_clock_duplicate':U},'variant_sensitivity':{'delete_guard_changed_verdict_cells':dif,'clock_only_native_refutation':{'cell':['same:A','S.duplicate-inert'],'while_full_BIL_status':'UNKNOWN','witness':w},'source_pin_reuse':stale},
 'finite_validation':{'prior_native_points_checked':f_native,'scalar_nonempty_guard_witnesses':scalar_w,'aggregate_nonempty_guard_witnesses':aggregate_w,'caution':'test populations do not measure overall software guarantee; symbolic coverage limited to stated guard partitions'},
 'probe_information':{'native_observations':probes,'partition_of_three_fixed_hypotheses':parts,'actual_gain':'duplicate event with time advance distinguishes three variants when both local last and append count observed; ordinary changed-event, return-only test, or repeated same-down before start may miss. No finite probe decides which human policy is intended. Full BIL unknown variant remains unknown for universal non-refuted requirements.'},
 'negative_controls':controls,'limitations':'conditional math/source-qualified regions, research requirement not approved product spec, no broad coverage ratio or production proof; no whole-source translation or app execution'}
if __name__=='__main__':print(json.dumps(build(),indent=2,sort_keys=True))
