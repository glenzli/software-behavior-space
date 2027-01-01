"""Language-specific receipts feeding common ledger. No new app/native execution.
Use accepted isolated adapters and independently derive narrow mapping/constraint facts.
"""
from pathlib import Path
import os,json,itertools,copy
from core import *
LAB=Path(os.getenv('SBS_LAB','/Users/g4i/lab'));ARC=LAB/'code-formalization/experiments/observation-certificates'
TSBASE=ARC/'evaluability-ledger'
if not TSBASE.exists():TSBASE=Path('/tmp/sbs-astra62-evaluability-ledger-0101')
PINS={
 'ts-ledger':(TSBASE/'results.json','4d25ab145173edec9049dc5e899eb7927e288198c04faf3735a8d8440bfd561b'),
 'ts-variants':(TSBASE/'variant-results.json','4d63c54169d3cdd1e503a1ad336311e7edb5a17dfc4b2880bee43ddfed0edf69'),
 'ts-source':(LAB/'rhythm/src/music/midiCapture.ts','a280da21fc3235dec3f6589a0c7b445074b78eac3b17f63c160c6866a5f20448'),
 'rust-proof':(ARC/'rust-frame-proof/results.json','253f00012342a9a200e81a7f10c7253d14e120f6a9be7be25bc6fb4e88391a3d'),
 'rust-source':(LAB/'shadow/crates/shadow-domain/src/recipe/raw_foundation_denoise.rs','f151dd4a960c2879a9abb07b1143e15372155014611c97a929c8a645a8017177'),
 'rust-fresh':(ARC/'rust-fresh/results.json','a8814cec619f3228d22ff07b61e0b891049f04ca0a15112196e30488539c5915'),
 'rust-requirement':(ARC/'rust-fresh/requirement.json','147c6a48d0067515d5a57daccedef3f0623465195ff8e8b6700210bb7bff3916')
}
def load(k):
 p,v=PINS[k];b=p.read_bytes();require(H(b)==v,'source/accepted proof drift '+k);return b
def js(k):return json.loads(load(k))
def pinbasis(keys):return {k:PINS[k][1] for k in keys}
LIMIT='ISOLATED_DECLARED_SOURCE_SCOPE_NO_PRODUCTION_PROOF'
OBS=lambda t,meaning:{'type':t,'meaning':meaning,'authority':'QUALIFIED_SCOPED_CHANNEL'}
UNKNOWN=lambda t,why:{'type':t,'meaning':why,'authority':'NOT_QUALIFIED_CHANNEL'}
def ts_design(scope):
 # Authored independent COARSE design proposal A. Exact allowed observations differ
 # from source state fields and intentionally omit hidden time value and array content.
 # Input abstract cells are independent of number of source numerical regions.
 rows={}
 for same,start in itertools.product((False,True),repeat=2):
  key='duplicate' if same else 'change';key+=':started' if start else ':unstarted'
  rows[key]={'input':{'same_down':same,'started':start},'allowed':{'pd_matches':True,'clock_monotone':True,'within_limit':True,
   'owner_same_state':same,'pd_writes':int(not same),'last_writes':int(not same and start),
   'append_count':int(not same and start),'array_and_old_item_identity':True,'undefined_return':True,'local_durable_count':0}}
 return {'id':'coarse-rhythm-design-A','origin':'INDEPENDENT_PROPOSED_DESIGN_NOT_PRODUCT_APPROVED','cut':scope['cut'],
  'input_projection':{'same_down':'bool','started':'bool'},
  'output_projection':{'pd_matches':'bool','clock_monotone':'bool','within_limit':'bool','owner_same_state':'bool','pd_writes':'nat','last_writes':'nat','append_count':'nat','array_and_old_item_identity':'bool','undefined_return':'bool','local_durable_count':'nat'},'allowed_rows':rows}
def ts_adapter(issuer,facet):
 ld=js('ts-ledger');vr=js('ts-variants');load('ts-source')
 key,fid={'actual':('sustain_actual','actual'),'drop':('sustain_private_delete_guard','delete_duplicate_guard'),'clock':('sustain_private_clock_duplicate','clock_only_duplicate')}[facet]
 rows=ld['region_ledgers'][key];v=vr['variants'][fid]
 authority='SCOPED_QUALIFIED' if facet!='clock' else 'UNQUALIFIED_BIL_WITH_NATIVE_POINTS'
 require((v['aggregate_lowering']=='ADMITTED_FRAGMENT_CANDIDATE')==(authority=='SCOPED_QUALIFIED'),'TS archived qualification')
 require(vr['original_source_sha256']==PINS['ts-source'][1])
 scope={'domain':{'id':'Rhythm.sustain.structural-exact-int-bool-array','fields':['startedAt: option exact-int','last: exact int constrained 0<=last<=limit','limitMs: exact nonnegative int','pedalDown: bool','pedal: dense typed local record array with old item alias partition','down: bool','timeMs: representable exact int'],
       'guards':'Boolean equality and five option/order cells with exact subtraction'},'action':'MidiCapture.sustain','cut':'isolated synchronous owner action return',
 'observations':{
    'pd_matches':OBS('bool','post owner pd matches request'),'clock_monotone':OBS('bool','local last monotone'),'within_limit':OBS('bool','last bound under domain'),
    'owner_same_state':OBS('bool','owner state unchanged; not journal equality'),'pd_writes':OBS('nat','derived local scalar pd write count'),
    'last_writes':OBS('nat','derived local scalar last write count'),'append_count':OBS('nat','local referent append count'),
    'array_and_old_item_identity':OBS('bool','ordinary local array and old item alias classes'),
    'undefined_return':OBS('bool','normal undefined return'),'local_durable_count':OBS('nat','durable instruction count within admitted local fragment ONLY'),
    'ordered_local_journal':OBS('typed local effect sequence','owner writes and local append in admitted model'),
    'product_runtime_publication':UNKNOWN('unqualified app observed history','actual React/runtime durable effects are not in this cut')
 },'premises':['ordinary receiver and standard builtins/dispatch','exact representable integer subtraction; no NaN/coercion','normal synchronous execution; bounded owner array and no mutation by reentrant external alias','allowed shared old item identities within local region; product owner lifetime not established'],
 'authority_limit':LIMIT,'horizon':{'kind':'BOUNDED_STEPS','steps':1,'initial_set':'declared structural domain for this isolated action; not reachable production states','environment':'exact admitted source-cut premises and no unmodeled environment transitions','observation_horizon':'one method return only'}}
 partition={'kind':'OptionIntegerOrder × Boolean equality exact partition','domain_ref':digest(scope['domain']),
    'regions':[{'id':r,'guard':rec['guard'],'region_semantics':'all structural values satisfying lexical arithmetic condition, not fixture frequency'} for r,rec in rows.items()],'measurement':{'kind':'declared structural region cardinality','value':len(rows),'denominator':'complete guard partition of the declared input schema only; not reachable states or software quality'}}
 basis={'adapter':'rhythm-existing-qualified-ledger','facet':v['facet'],'source_sha256':v['source_sha256'],
        'relation_authority':authority,'horizon_evidence':{'max_admitted_steps':1 if authority=='SCOPED_QUALIFIED' else 1,'composition_certificate':None,'safe_prefix_bound':None,'meaning':'one-step query admitted; universal success or safety separate from status; no multi-step closure or invariant'},'quantitative_scope':{'reachable_state_count':'UNKNOWN','guard_region_count':10,'guard_measure':'exact declared structural partition only'},'source_evidence':pinbasis(['ts-ledger','ts-variants','ts-source']),
        'ir_sha256':digest(v['aggregate_ir']) if 'aggregate_ir' in v else None,
        'partition_evidence':{'kind':'order-and-option partition proof','proof_source':PINS['ts-ledger'][1],'proof_rule':ld['guard_partition']['proof_rule'],'declared_input_only':True}}
 # Preserve independent exact requirement predicates including not-ratified origin.
 dep={
 'S.boolean-intent':['pd_matches'],'S.time-bound':['clock_monotone','within_limit'],'S.transition-append':['append_count'],
 'S.identity-frame':['array_and_old_item_identity'],'S.duplicate-inert':['owner_same_state','pd_writes','last_writes','append_count'],
 'S.duplicate-clock':['clock_monotone','append_count','ordered_local_journal'],'S.normal-undefined':['undefined_return'],'S.local-not-durable':['local_durable_count']
 }
 qs=[]
 for q in ld['proposed_requirements']:
  if q['action']!='sustain':continue
  qs.append({'id':q['id'],'origin':'UNRATIFIED_ALTERNATIVE' if q['specification_origin'].startswith('unratified') else 'INDEPENDENT_PROPOSED_NOT_PRODUCT_APPROVED',
   'claim':{'predicate':q['predicate'],'description':q['description']},'applicability':q['when'],'observations':dep[q['id']],'cut':scope['cut']})
 cells=[];maps=[];design=ts_design(scope)
 for r,rec in rows.items():
  for q,st in rec['requirements'].items():
   kind=st['status']
   if kind=='NOT_APPLICABLE':e={'quantifier':'PRECONDITION_FALSE_ON_REGION','proof':'accepted exact guard applicability','prior_ledger':PINS['ts-ledger'][1]}
   elif kind.startswith('UNKNOWN'):e={'reason_code':'SOURCE_TRANSLATION_UNSUPPORTED','detail':st['reason']}
   elif kind=='REFUTED_AT_SCOPED_NATIVE_POINT':e={'quantifier':'ONE_ADMITTED_ISOLATED_POINT','point':st['witness'],'native_proof':PINS['ts-variants'][1]}
   else:e={'quantifier':'ALL_IN_DECLARED_REGION','facts':rec['mechanical_facts'],'prior_ledger':PINS['ts-ledger'][1]}
   cells.append({'region':r,'requirement':q,'status':kind,'evidence':e})
  same=r.startswith('same:');start=rec['guard']['started']
  mapping=('duplicate' if same else 'change')+(':started' if start else ':unstarted')
  proof={'input_projection':'boolean equality and option-started constant on exact guard','input_guard':rec['guard'],'mapped_input':design['allowed_rows'][mapping]['input'],'basis':PINS['ts-ledger'][1]}
  if authority=='SCOPED_QUALIFIED':
   f=rec['mechanical_facts'];require(f['same']==same and f['started']==start,'TS map guard')
   obs={'pd_matches':f['pd_matches_input'],'clock_monotone':f['last_monotone'],'within_limit':f['within_limit'],'owner_same_state':f['same_state_after'],
      'pd_writes':f['pd_write_count'],'last_writes':f['last_write_count'],'append_count':f['local_append_count'],
      'array_and_old_item_identity':f['owner_array_same_identity'] and f['old_elements_and_alias_partition_preserved'],'undefined_return':f['normal_undefined_return'],'local_durable_count':f['local_durable_events']}
   maps.append({'region':r,'mapping':mapping,'verdict':'PROVED_REFINEMENT' if obs==design['allowed_rows'][mapping]['allowed'] else 'UNIFORM_REFINEMENT_VIOLATION','observed':obs,'proof_support':proof})
  elif r=='same:A':
   w=next(x for x in v['probes'] if x['id']=='duplicate_clock_advance');q=w['input'];post=w['after']
   require(q['old']==q['down'] and q['start'] is not None and q['last']<q['t']-q['start']<q['limit'] and post['last']!=q['last'],'TS native point region')
   maps.append({'region':r,'mapping':mapping,'verdict':'NATIVE_POINT_REFINEMENT_VIOLATION','observed':{'owner_same_state':False},'point':w,'proof_support':proof})
  else:maps.append({'region':r,'mapping':mapping,'verdict':'UNKNOWN_REFINEMENT','proof_support':{**proof,'reason':'new source standalone call not qualified; declared structural region mapping known, actual post relation unknown'}})
 return construct(issuer,scope,basis,partition,qs,cells,[{'kind':'SPECIFICATION_UNSET','reason':'actual product duplicate down clock policy not approved; coarse proposal A independent'},
  {'kind':'OUTSIDE_SCOPE','reason':'React/scheduler/durable effects do not follow from owner relation'},
  {'kind':'MISSING_RELATION','reason':'whole class/Map iteration/alias/terminal caller lifecycle not qualified'}],design,maps)
# Narrow Rust symbolic frame checker, not common-language BIL.
def bools():return itertools.product((False,True),repeat=4)
FIELD=('present','bypassed','enabled','model','amount_percent')
def symbolic_path(ir,act):
 # Every block executed as typed scalar effect, independent of Rust ownership implementation.
 st={f:['pre',f] for f in FIELD};cur=ir['entry'];seen=set();writes=[];returned=False
 while True:
  require(cur not in seen and cur in ir['blocks'],'unknown/cycle');seen.add(cur)
  b=ir['blocks'][cur]
  for inst in b['steps']:
   require(not returned,'after return')
   if inst==['return-owned-copy']:returned=True;continue
   require(len(inst)==3 and inst[0]=='set-owned-field' and inst[1] in FIELD[:3],'unsupported write/hidden access')
   term=inst[2];require(term==['action','present'] or len(term)==2 and term[0]=='lit' and type(term[1]) is bool,'unsupported dependence')
   st[inst[1]]=term;writes.append(inst[1])
  t=b['term']
  if t==['return']:require(returned,'missing returned owner');return st,writes
  require(not returned,'return path')
  if t[0]=='jump':require(len(t)==2,'jump');cur=t[1]
  else:require(t[0]=='branch' and t[1]==['action','present'] and len(t)==4,'unknown branch');cur=t[2] if act else t[3]
def eval_expr(t,pre,a):
 op,*x=t
 if op=='pre':return pre[x[0]]
 if op=='action':require(x==['present'],'action');return a
 if op=='lit':return x[0]
 if op=='and':return all(eval_expr(z,pre,a) for z in x)
 raise Refused('unknown independent requirement expression')
def rust_design(scope):
 # Independent top-down coarse remove/add intent directly from existing external
 # requirement, using frame observation as equality, not private wire value.
 rows={}
 for a,b,e in itertools.product((False,True),repeat=3):
  k=f'{int(a)}{int(b)}{int(e)}'
  rows[k]={'input':{'requested_present':a,'pre_bypassed':b,'pre_enabled':e},'allowed':{'post_present':a,'post_bypassed':a and b,'post_enabled':a and e,'model_frame':True,'amount_frame':True,'external_effects_empty':True}}
 return {'id':'coarse-shadow-presence-design','origin':'INDEPENDENT_PROPOSED_DESIGN_NOT_PRODUCT_APPROVED','cut':scope['cut'],
    'input_projection':{'requested_present':'bool','pre_bypassed':'bool','pre_enabled':'bool'},
    'output_projection':{'post_present':'bool','post_bypassed':'bool','post_enabled':'bool','model_frame':'bool','amount_frame':'bool','external_effects_empty':'bool'},'allowed_rows':rows}
def rust_adapter(issuer,facet,amount_mode=None):
 f=js('rust-fresh');frame=js('rust-proof');req=js('rust-requirement');load('rust-source')
 v=f['variants'][facet];ir=v['ir']
 require(set(ir['record'])==set(FIELD) and all(ir['record'][k]=='bool' for k in FIELD[:3]) and ir['record']['amount_percent']=='u8' and len(ir['enum']['RawFoundationDenoiseModel'])==1 and ir['action']=={'present':'bool'} and ir['effects']==[],'typed source/return scope')
 require(digest(ir)==v['ir_sha256'],'IR digest')
 base=copy.deepcopy(req);changed=copy.deepcopy(req);changed['post']['enabled']=['pre','enabled']
 sourcefram=frame['source_certificate'];require(sourcefram['frame_fields']==['model','amount_percent'],'frame certificate')
 if facet=='fixed':
  require(v['source_identity']['source_sha256']==PINS['rust-source'][1] and sourcefram['ir_sha256']==v['ir_sha256'],'actual fixed dependency')
  for act in (False,True):
   actual,w=symbolic_path(ir,act);old=next(x for x in sourcefram['paths'] if x['action']==act)
   require(actual==old['post'] and w==old['writes'],'independent symbolic frame path')
 else:
  require(v['source_identity']['facet']=='controlled edit' and v['source_identity']['parent_method_sha256']==f['variants']['fixed']['source_identity']['method_sha256'],'controlled private facet')
  # Prior Rust compiler qualification + narrow frame source rule. Not live production.
 scope={'domain':{'id':'Shadow.RawFoundationDenoise.structural-record×Bool','fields':req['fields'],'action':req['action'],'definition':req['domain']},
  'action':'RawFoundationDenoise.with_present','cut':'isolated owned returned record cut',
  'observations':{'post_present':OBS('bool','returned present'),'post_bypassed':OBS('bool','returned bypassed'),'post_enabled':OBS('bool','returned enabled'),'model_frame':OBS('bool','returned model identity vs pre'),'amount_frame':OBS('bool','returned u8 identity vs pre'),'external_effects_empty':OBS('bool','declared admitted isolated pure owner relation external event list empty'),'ordered_owner_write_trace':UNKNOWN('unqualified observable trace','return-only frame scope does not establish exact observable write history')},
  'premises':['accepted actual isolated Rust source/compiler/MIR primitive field writes','owned typed projected record structural values, not serde validity or runtime reachable record','omitted singleton model and u8 frame identity; exact returned-owner, no external effects','no claim whole product or detailed ordered write observation'],
  'authority_limit':LIMIT,'horizon':{'kind':'BOUNDED_STEPS','steps':1,'initial_set':'declared structural domain for this isolated action; not reachable production states','environment':'exact admitted source-cut premises and no unmodeled environment transitions','observation_horizon':'one method return only'}}
 partition={'kind':'exact Boolean support product × optional amount-zero partition × omitted frame fiber' if amount_mode=='refine' else 'exact Boolean support product × omitted frame fiber','domain_ref':digest(scope['domain']),'regions':[],'measurement':{'kind':'declared structural region cardinality','value':32 if amount_mode=='refine' else 16,'denominator':'complete guard partition of the declared input schema only; not reachable states or software quality'}}
 basis={'adapter':'rust-accepted-frame-and-fresh-controlled-ir','facet':facet,'source_identity':v['source_identity'],'relation_authority':'SCOPED_QUALIFIED','horizon_evidence':{'max_admitted_steps':1,'composition_certificate':None,'safe_prefix_bound':None,'meaning':'one-step qualified; no multi-step closure or invariant claim'},'quantitative_scope':{'declared_structural_points':4096,'derivation':'3 Boolean pre fields × 1 Boolean action × singleton enum × u8','reachable_state_count':'UNKNOWN','guard_region_count':32 if amount_mode=='refine' else 16},'ir_sha256':v['ir_sha256'],
    'source_evidence':pinbasis(['rust-fresh','rust-proof','rust-requirement','rust-source']),
    'partition_evidence':{'kind':'four support Booleans and identity frame','source_certificate_ref':digest(sourcefram) if facet=='fixed' else v['ir_sha256'],'support':sourcefram['support'],'omitted_fiber':'singleton enum × {0} or {1..255}; amount partition induced by independent coarse design' if amount_mode=='refine' else 'singleton enum × u8; every Boolean support guard a full frame fiber','declared_input_only':True}}
 design=rust_design(scope)
 if amount_mode:
  design['id']='coarse-shadow-design-with-amount-zero'
  design['input_projection']['pre_amount_zero']='bool'
  dr={}
  for k,r in design['allowed_rows'].items():
   for z in (False,True):
    val=copy.deepcopy(r);val['input']['pre_amount_zero']=z
    # Independent hypothetical design: zero-strength node retains authored enabled
    # even when removing; positive strength follows original clear contract.
    if z and not val['input']['requested_present']:val['allowed']['post_enabled']=val['input']['pre_enabled']
    dr[k+str(int(z))]=val
  design['allowed_rows']=dr
 obs=('post_present','post_bypassed','post_enabled','model_frame','amount_frame','external_effects_empty')
 qs=[
 {'id':'R.return-clear-contract','origin':'INDEPENDENT_RECORDED_SOURCE_CONTRACT','claim':base,'applicability':'all structural inputs','observations':list(obs),'cut':scope['cut']},
 {'id':'R.return-preserve-enabled','origin':'UNRATIFIED_ALTERNATIVE','claim':changed,'applicability':'all structural inputs','observations':list(obs),'cut':scope['cut']},
 {'id':'R.observable-exact-write-history','origin':'UNRATIFIED_ALTERNATIVE','claim':'ordered owner-write observer equals reference history (unqualified return-only cut)','applicability':'all structural inputs','observations':['ordered_owner_write_trace'],'cut':scope['cut']}
 ]
 cells=[];maps=[];agreements={'base':0,'changed':0}
 mismatch_rows={}
 for (p,b,e,a),zero in itertools.product(bools(),(False,True) if amount_mode=='refine' else (None,)):
  rid='p'+str(int(p))+'b'+str(int(b))+'e'+str(int(e))+'a'+str(int(a))+(('z'+str(int(zero))) if zero is not None else '')
  guard={'pre.present':p,'pre.bypassed':b,'pre.enabled':e,'action.present':a,'omitted model':'singleton','omitted amount':'0' if zero is True else '1..255' if zero is False else 'all u8'}
  partition['regions'].append({'id':rid,'guard':guard,'region_semantics':'entire frame fiber; both model/amount preserved, requirement truth constant'})
  pre={'present':p,'bypassed':b,'enabled':e,'model':'RawNindPublicBayerRelease5_6_0','amount_percent':1 if zero is False else 0}
  actual,writes=symbolic_path(ir,a)
  require(all(actual[k]==['pre',k] and k not in writes for k in FIELD[3:]),'frame drop unsupported')
  post={k:eval_expr(t,pre,a) for k,t in actual.items()}
  key=f'{int(a)}{int(b)}{int(e)}'
  out={'post_present':post['present'],'post_bypassed':post['bypassed'],'post_enabled':post['enabled'],'model_frame':actual['model']==['pre','model'],'amount_frame':actual['amount_percent']==['pre','amount_percent'],'external_effects_empty':True}
  # Whole-record equality check includes amount/model identity for all omitted inputs;
  # representative only needed to decide Boolean support predicates.
  for q,rq,k in [(qs[0],base,'base'),(qs[1],changed,'changed')]:
   require(all(rq['post'][f]==['pre',f] for f in FIELD[3:]),'contract omitted dependency')
   exp={f:eval_expr(t,pre,a) for f,t in rq['post'].items()};equal=post==exp
   agreements[k]+=int(equal)*(1 if zero is True else 255 if zero is False else 256)
   cells.append({'region':rid,'requirement':q['id'],'status':'PROVED_CONDITIONAL' if equal else 'REFUTED_IN_DECLARED_REGION','evidence':{'quantifier':'ALL_IN_DECLARED_REGION','support_representative':pre,'action':a,'symbolic_return':actual,'required':rq['post'],'frame_proof':'symbolic program untouched model and amount fields, both independent requirements retain these same identities; Boolean support truth uniform'}})
   if facet=='fixed':
    proof=frame['proof' if k=='base' else 'changed_contract_proof']['certificate']
    row=next(x for x in proof['rows'] if x['pre']=={**pre,'amount_percent':0} and x['action']==a)
    require(row['equal']==equal,'independent accepted frame row mismatch')
  cells.append({'region':rid,'requirement':qs[2]['id'],'status':'UNKNOWN_OBSERVATION_UNQUALIFIED','evidence':{'reason_code':'CUT_HAS_NO_ORDERED_WRITE_OBSERVER','detail':'accepted final returned record/frame claim is not qualification of observable ordered owner-write history'}})
  if amount_mode=='unmapped':
   maps.append({'region':rid,'mapping':None,'verdict':'UNKNOWN_MAPPING','proof_support':{'reason':'coarse design distinguishes amount_zero; one current Boolean frame fiber contains amount=0 and amount=1; no unique abstract input row'}})
  else:
   if zero is not None:key+=str(int(zero))
   maps.append({'region':rid,'mapping':key,'verdict':'PROVED_REFINEMENT' if out==design['allowed_rows'][key]['allowed'] else 'UNIFORM_REFINEMENT_VIOLATION','observed':out,
    'proof_support':{'input_projection':'ignore pre.present; action,pre.bypassed,pre.enabled and optional amount_zero determined by guard; preserve actual omitted value identities by frame proof','mapped_input':design['allowed_rows'][key]['input'],'actual_symbolic_return':actual,'write_occurrences_not_observable_trace':writes}})
 nreg=32 if amount_mode=='refine' else 16;require(len(partition['regions'])==nreg and len({digest(x['guard']) for x in partition['regions']})==nreg,'exact bool/optional zero support cover')
 # Cross-check previously accepted exhaustive model counts only as independent regression.
 # These numbers are not software evaluability metric.
 require(v['result']['counts']=={'equal':agreements['base'],'different':4096-agreements['base']},'prior controlled variant counts')
 return construct(issuer,scope,basis,partition,qs,cells,[{'kind':'OUTSIDE_SCOPE','reason':'production/UI/serde/durable observers not admitted'},
    {'kind':'SPECIFICATION_UNSET','reason':'which alternative contract and trace observation is intended is not automatically decided by code'}],design,maps)
