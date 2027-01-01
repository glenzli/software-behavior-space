"""Build source-qualified exact relation, bind coarse design and run finite proof."""
import copy,json
from collections import Counter
from source import *
from bounded import *
def srcid(s,a):return str(s)+':'+str(a)
def cstate(p,a):return str(p)+':'+str(a)
def proposed_design(states):
 # Independently authored protocol, deliberately ignores enabled/bypassed
 # identity but imposes canonical validity as a map-domain condition.
 # This is authored experiment requirement, not claimed authorized product spec.
 ds=[cstate(p,a) for p in (0,1) for a in range(101)]
 projection={}
 for z in states:
  s,a=map(int,z.split(':'));projection[z]=cstate(int(s>=4),a) if s==0 or s>=4 else None
 allowed={}
 for p in (0,1):
  for a in range(101):
   for action in ACTIONS:
    if action=='increment_one' and a==100:
     outcome={'tag':'TERMINAL','error':'InvalidRawFoundationDenoiseAmount','amount':101,'external_events':[]}
    else:
     pp=int(action[-1]) if action.startswith('present') else 1 if action in ('enabled1','bypassed1') else p
     outcome={'tag':'VALUE','state':cstate(pp,a+int(action=='increment_one')),'external_events':[]}
    allowed[cstate(p,a)+'|'+action]=outcome
 return {'id':'coarse-owned-optional-node-amount-protocol','origin':'INDEPENDENT_PROPOSED_DESIGN_NOT_PRODUCT_APPROVED',
  'semantics':'optional node presence and integer amount[0,100]; absent state forbids both enable/bypass; true enable or bypass creates present; false retains node; boolean actions retain amount; increment one advances amount until explicit typed limit rejection. Model singleton identity and empty external event list in the local cut. No detailed write history.',
  'observations':['coarse presence','exact amount','canonical physical validity from source','typed terminal and its rejected argument','scoped empty external event list'],
  'states':ds,'projection':projection,'allowed':allowed,'initial':['0:0'],
  'requirements':{'D':'each value or allowed terminal faithfully refines specified abstract transition; absent implies !enabled&&!bypassed',
    'L':'all macro steps through specified bound return an owner and satisfy D'}}
def make(issuer,facet):
 basis,raw=qualified(issuer,facet)
 states=[srcid(s,a) for s in range(8) for a in range(101)]
 edges={}
 for key,value in raw.items():
  s,a,act=key.split(':');e=copy.deepcopy(value)
  if e['tag']=='VALUE':e['state']=srcid(*e['state'])
  edges[srcid(s,a)+'|'+act]=e
 scope={'authority_limit':'ISOLATED_DECLARED_SOURCE_SCOPE_NO_PRODUCTION_PROOF',
  'domain':'Owned Rust physical flags × exact amount integers 0..100 × singleton model; structural states not product reachability',
  'macro_step':'one selected owned setter returning owner or typed terminal. increment_one is experiment-specified pure a+1 followed by actual with_amount_percent, not existing UI behavior',
  'environment':'same seven actions are allowed by this experimental request protocol at every live state; no external interference, no hidden guards; increment_one request at a=100 is admitted and returns error, not skipped',
  'actions_total_at_each_admitted_state':True,'no_environment_steps':True,
  'terminal_semantics':'stop_no_returned_owner; no action after terminal',
  'initial_method':'actual RawFoundationDenoise::absent().with_amount_percent(0) normal return (0,0), separately native checked; no claim product actually uses this seed',
  'observation_horizon':'all macro returns and terminals through specified finite count; design-only closure for arbitrary finite words separately qualified',
  'observations':['physical flags and amount; model singleton frame','normal owned result or exact tagged amount error','external events absent within restricted admitted source'],
  'unknown_outside_scope':['actual UI action rates/amount increments and initial state reachability','environment updates, persistence, render/materialization, serialization/FFI calls and external runtime effects','ownership outside isolated call and termination handling at actual product caller','ordered write history and infinite liveness']}
 return attach(issuer,scope,basis,states,ACTIONS,['0:0'],edges,proposed_design(states))
def summary(issuer,m,v):
 policy='TOTAL_NORMAL_DESIGN_REFINEMENT';pd='DESIGN_REFINEMENT_ALLOW_TYPED_TERMINAL'
 a=compute(issuer,m,v,101,policy);b=compute(issuer,m,v,100,pd);cl=invariant(issuer,m,v,pd);cs=invariant(issuer,m,v,policy)
 return {'bridge_summary':dict(Counter(x['kind'] for x in v['bridge'].values())),
  'total_normal_bounded':a,'design_bounded':b,'design_induction':cl,'total_normal_closure_check':cs,
  'scope_sha256':v['scope_sha256'],'source_relation_sha256':v['source_relation_sha256'],'bridge_sha256':v['bridge_sha256']}
def run():
 issuer=Issuer();ma=make(issuer,'actual');mb=make(issuer,'drop_enabled');va=validate_manifest(issuer,ma);vb=validate_manifest(issuer,mb)
 sa=summary(issuer,ma,va);sb=summary(issuer,mb,vb)
 a=sa['total_normal_bounded'];b=sb['total_normal_bounded']
 require(a['universally_safe_prefix_lower_bound']==100 and a['exact_first_bad_length']==101 and a['first_bad_witness']['actions']==['increment_one']*101,'actual bound')
 require(b['universally_safe_prefix_lower_bound']==1 and b['exact_first_bad_length']==2 and b['first_bad_witness']['actions']==['enabled1','present0'],'mutant earliest')
 require(sa['design_induction']['arbitrary_finite_words_proved'] and sa['design_induction']['reachable_region_cardinality']==505,'actual design closure')
 require(not sa['total_normal_closure_check']['arbitrary_finite_words_proved'] and not sb['design_induction']['arbitrary_finite_words_proved'],'terminal or mutant not assumed successful')
 require(a['frontier_counts'][100]==500 and a['frontier_counts'][:3]==[1,5,10],'exact frontier calibration')
 # Analytical independent reachable live frontier formula. To achieve flag state
 # integer s, minimal count of Boolean actions is 0 for 0, 1 for 4/5/6, 2 for 7.
 # Amount a costs exactly a increments; self-noop present0 at init pads arbitrary
 # length. This establishes exact counts, not merely solver output.
 mins={0:0,4:1,5:1,6:1,7:2}
 expected=[sum(1 for s,d in mins.items() for amount in range(101) if d+amount<=n) for n in range(102)]
 require(a['frontier_counts']==expected,'independent frontier formula')
 require(a['frontier_counts']==b['frontier_counts'],'mutant safely reachable endpoints still have alternative good histories')
 expected_sets=[digest(sorted(srcid(s,amount) for s,d in mins.items() for amount in range(101) if d+amount<=n)) for n in range(102)]
 require(a['endpoint_set_sha256_by_length']==b['endpoint_set_sha256_by_length']==expected_sets,'exact equal survivor sets, not just equal counts')
 delta=[k for k in ma['edges'] if ma['edges'][k]!=mb['edges'][k]]
 dbridge=[k for k in va['bridge'] if va['bridge'][k]!=vb['bridge'][k]]
 newviol=[k for k in va['bridge'] if va['bridge'][k]['kind']=='REFINES' and vb['bridge'][k]['kind']=='VIOLATES']
 require(len(delta)==404 and len(newviol)==202 and set(newviol)==set(dbridge),'localized source mutation')
 require(all(k.endswith('|present0') and int(k.split(':')[0])&2 for k in delta),'effect-local source change')
 controls={}
 def refuse(name,fn):
  try:fn()
  except Refused as error:controls[name]=str(error)
  else:raise Refused('false acceptance '+name)
 def change(name,m,edit):
  x=copy.deepcopy(m);edit(x);refuse(name,lambda:validate_manifest(issuer,x))
 # Refuse a nonadmitted source instruction rather than guess its effects.
 example=fragments(read_all()['source'],'actual')['present']
 refuse('unlowered_external_call',lambda:parse_bool(example.replace('self.present = present;','external(); self.present = present;'),'present'))
 change('omit_source_transition',ma,lambda m:m['edges'].pop(next(iter(m['edges']))))
 change('alter_environment_to_skip_limit_rejection',ma,lambda m:m['scope'].update(environment='silently skip increment at 100'))
 change('alter_initial',ma,lambda m:m.update(initial=['0:100']))
 change('stale_source_mutant_receipt',mb,lambda m:m.update(relation_receipt=ma['relation_receipt']))
 change('treat_terminal_as_unchanged_owner',ma,lambda m:m['edges'].update({'0:100|increment_one':{'tag':'VALUE','state':'0:100','external_events':[]}}))
 change('remove_outside_scope_unknown',ma,lambda m:m['scope']['unknown_outside_scope'].pop())
 change('omit_design_row',ma,lambda m:m['coarse_design']['allowed'].pop(next(iter(m['coarse_design']['allowed']))))
 change('false_initial_mapping',ma,lambda m:m['coarse_design']['projection'].update({'0:0':None}))
 change('fake_noninitial_observation_map',ma,lambda m:m['coarse_design']['projection'].update({'2:0':'1:0'}))
 change('scope_upgrade',ma,lambda m:m['scope'].update(authority_limit='PRODUCT_SAFE'))
 refuse('reuse_old_bounded_cert_on_changed_source',lambda:compute(issuer,mb,va,100,'TOTAL_NORMAL_DESIGN_REFINEMENT'))
 forged=copy.deepcopy(vb)
 forged['bridge']['6:0|present0']['kind']='REFINES';forged['bridge_sha256']=digest(forged['bridge'])
 refuse('self_sealed_forged_bridge',lambda:compute(issuer,mb,forged,100,'TOTAL_NORMAL_DESIGN_REFINEMENT'))
 refuse('closure_with_old_source_certificate',lambda:invariant(issuer,mb,va,'DESIGN_REFINEMENT_ALLOW_TYPED_TERMINAL'))
 # Independent changed requirement, same source. Alter the coarse design to
 # accept arbitrary increments as unchanged at cap. Source terminal observes
 # mismatch; typed rejection cannot be collapsed into no-op.
 altered=copy.deepcopy(ma);altered['coarse_design']['allowed']['0:100|increment_one']={'tag':'VALUE','state':'0:100','external_events':[]}
 v_alt=validate_manifest(issuer,altered);alt=compute(issuer,altered,v_alt,101,'DESIGN_REFINEMENT_ALLOW_TYPED_TERMINAL')
 require(alt['exact_first_bad_length']==101,'changed independent design')
 # Introduce a deliberately unqualified edge certificate through *trusted test
 # adapter* issuing an honest UNKNOWN: no native or semantic fact is asserted
 # for that edge in this control. Never promote to actual production evidence.
 partial=copy.deepcopy(ma);partial['source_basis']['facet']='CONTROL_EXPLICIT_UNKNOWN_SOURCE_EDGE';partial['source_basis']['qualification']='NEGATIVE_CONTROL_PARTIAL_RELATION'
 partial['edges']['0:0|increment_one']={'tag':'UNKNOWN','reason':'qualification deliberately withheld in negative control'}
 control=attach(issuer,partial['scope'],partial['source_basis'],partial['states'],partial['actions'],partial['initial'],partial['edges'],partial['coarse_design'])
 vpartial=validate_manifest(issuer,control);unknown=compute(issuer,control,vpartial,102,'TOTAL_NORMAL_DESIGN_REFINEMENT')
 require(unknown['universally_safe_prefix_lower_bound']==0 and unknown['earliest_unknown_length']==1 and unknown['definite_bad_length_upper_bound']==102 and unknown['exact_first_bad_length'] is None,'unknown is neither safety nor counterexample')
 require(not invariant(issuer,control,vpartial,'DESIGN_REFINEMENT_ALLOW_TYPED_TERMINAL')['arbitrary_finite_words_proved'],'unknown cannot close induction')
 return {'schema':'SBS.BoundedEvaluabilityExperiment.1',
  'manifests':{'actual':ma,'private_drop_enabled':mb},'trusted_relation_receipts':{x:issuer.evidence[x] for x in [ma['relation_receipt'],mb['relation_receipt']]},
  'results':{'actual':sa,'private_drop_enabled':sb},
  'delta':{'same_declared_scope':va['scope_sha256']==vb['scope_sha256'],'same_coarse_design':va['coarse_design_sha256']==vb['coarse_design_sha256'],
    'old_source_receipt_transferable':False,'affected_exact_source_rows':delta,'changed_bridge_rows':dbridge,
    'new_violations':newviol,'structural_rows':len(ma['edges']),'mapped_rows':505*7,'meaning':'exact declared input-domain relation counts; not software coverage'},
  'independent_formula':{'min_boolean_action_count_for_flags':mins,'formula':'flags min cost + amount ≤ n, from source constructor; padding no-op before actions; all amount increments exact',
     'computed_frontier_counts':expected,'same_safe_frontier_counts_in_mutant_at_all_102_reported_lengths':True,'warning':'same live endpoint counts (even the same exact sets by minimum-cost formula) do not imply all histories are safe; mutant can reach every good endpoint via a different safe word'},
  'controls':controls,'changed_independent_design_terminal_as_noop':alt,
  'explicit_missing_qualification_control':{'lower_bound':unknown['universally_safe_prefix_lower_bound'],'unknown_first':unknown['earliest_unknown_length'],'first_known_bad_upper':unknown['definite_bad_length_upper_bound'],'exact_bad_length':unknown['exact_first_bad_length'],'is_control_not_actual_source_evidence':True},
  'guarantee_scope':'accepted isolated steps; no production claims or actual user behavior; no proof total normal beyond 100; independent separate invariant permits typed terminal'}
if __name__=='__main__':print(json.dumps(run(),sort_keys=True,indent=2))
