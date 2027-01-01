"""Finite sequential companion to CommonEvaluabilityLedger.1.
This does not relabel the earlier one-step ledger as a multi-step proof:
it verifies a separate complete transition/closure certificate, tied to
trusted source adapter receipt and coarse design. No generic language lowering here.
"""
from core import H,digest,require,Refused,verified_ticket
from collections import Counter
import copy
def attach(issuer,scope,source_basis,states,actions,initial,edges,design):
 data={'scope':scope,'source_basis':source_basis,'states':states,'actions':actions,'initial':initial,'edges':edges}
 proof=issuer.issue({'kind':'FINITE_OWNED_SOURCE_RELATION','binding':digest(data),'source_basis_sha256':digest(source_basis),
    'authority':'SCOPED_FINITE_TRANSITION','reason':('registered source adapter verified typed syntax, closure of input arithmetic, independent exact native relation and existing common one-action evidence' if source_basis['qualification']=='COMPLETE_EXACT_SCOPED_SOURCE_RELATION' else 'trusted negative control explicitly withheld qualification for listed unknown edge; never promoted to source evidence')})
 return {'schema':'SBS.CommonEvaluabilitySequence.1',**data,'relation_receipt':proof,'coarse_design':design}
def validate_manifest(issuer,m):
 require(set(m)=={'schema','scope','source_basis','states','actions','initial','edges','relation_receipt','coarse_design'} and m['schema']=='SBS.CommonEvaluabilitySequence.1','sequence schema')
 s=m['scope'];b=m['source_basis'];d=m['coarse_design']
 require(s['authority_limit']=='ISOLATED_DECLARED_SOURCE_SCOPE_NO_PRODUCTION_PROOF' and s['macro_step'] and s['environment'] and s['initial_method'] and s['observation_horizon'],'source cut not explicit')
 require(s['actions_total_at_each_admitted_state'] is True and s['terminal_semantics']=='stop_no_returned_owner; no action after terminal','environment closure/terminal semantics')
 require(s['no_environment_steps'] is True and s['observations'] and s['unknown_outside_scope'],'explicit observation/environment scope')
 data={k:m[k] for k in ('scope','source_basis','states','actions','initial','edges')}
 r=verified_ticket(issuer,m['relation_receipt'])
 require(r['kind']=='FINITE_OWNED_SOURCE_RELATION' and r['authority']=='SCOPED_FINITE_TRANSITION' and r['binding']==digest(data) and r['source_basis_sha256']==digest(b),'source-scope relation receipt mismatch')
 require(b['prior_common_with_present_manifest'] and b['qualification'] in ('COMPLETE_EXACT_SCOPED_SOURCE_RELATION','NEGATIVE_CONTROL_PARTIAL_RELATION'),'source dependency or qualification absent')
 st=m['states'];ac=m['actions'];ini=m['initial'];edges=m['edges']
 require(st and len(st)==len(set(st)) and ac and len(ac)==len(set(ac)) and ini and len(ini)==len(set(ini)) and set(ini)<=set(st),'typed state/action/initial cover')
 require(set(edges)=={x+'|'+a for x in st for a in ac},'exact finite action relation incomplete or out of scope')
 for e in edges.values():
  require(type(e) is dict and e.get('tag') in ('VALUE','TERMINAL','UNKNOWN'),'unsupported outcome')
  if b['qualification']=='COMPLETE_EXACT_SCOPED_SOURCE_RELATION':require(e['tag']!='UNKNOWN','complete relation ticket contains unknown')
  if e['tag']=='VALUE':
   require(set(e)=={'tag','state','external_events'} and e['state'] in st and type(e['external_events']) is list,'value not closed or effect not explicit')
  elif e['tag']=='TERMINAL':
   require(set(e)=={'tag','error','amount','external_events'} and type(e['error']) is str and type(e['amount']) is int and type(e['external_events']) is list,'typed terminal')
  else: require(set(e)=={'tag','reason'} and e['reason'],'untyped unknown')
 require(set(d)=={'id','origin','semantics','states','projection','allowed','initial','observations','requirements'},'coarse design schema')
 require(d['origin']=='INDEPENDENT_PROPOSED_DESIGN_NOT_PRODUCT_APPROVED' and d['semantics'] and d['observations'] and d['requirements'],'design independent scope')
 ds=d['states'];pr=d['projection'];dt=d['allowed']
 require(ds and len(ds)==len(set(ds)) and set(pr)==set(st) and all(x is None or x in ds for x in pr.values()),'partial fine→coarse map')
 require(digest(pr)==b['qualified_projection_sha256'],'source-qualified observer mapping changed')
 require(set(dt)=={x+'|'+a for x in ds for a in ac},'design relation incomplete')
 require(d['initial'] and set(d['initial'])<=set(ds) and all(pr[x] in d['initial'] for x in ini),'initial source does not refine design')
 for e in dt.values():
  require(e['tag'] in ('VALUE','TERMINAL'),'independent design outcome')
  if e['tag']=='VALUE':require(set(e)=={'tag','state','external_events'} and e['state'] in ds and type(e['external_events']) is list,'design value/effect')
  else:require(set(e)=={'tag','error','amount','external_events'} and type(e['error']) is str and type(e['amount']) is int and type(e['external_events']) is list,'design terminal/effect')
 # Exactly compare fine edges with independently authored allowed abstract edges.
 # Unmapped pre-states are not deemed failures: no claim is admitted there.
 # A defined pre followed by a state excluded by design is definite violation.
 verdict={}
 for x in st:
  for a in ac:
   k=x+'|'+a;e=edges[k]
   if pr[x] is None:verdict[k]={'kind':'UNKNOWN_PRE_MAP','reason':'source state is outside declared design domain'}
   elif e['tag']=='UNKNOWN':verdict[k]={'kind':'UNKNOWN_RELATION','reason':e['reason']}
   else:
    exp=dt[pr[x]+'|'+a]
    obs=copy.deepcopy(e)
    if e['tag']=='VALUE':obs['state']=pr[e['state']]
    verdict[k]={'kind':'REFINES' if obs==exp else 'VIOLATES','observed':obs,'required':exp}
 cert={'manifest_sha256':digest(m),'scope_sha256':digest(s),'coarse_design_sha256':digest(d),
   'source_relation_sha256':digest(edges),'source_basis_sha256':digest(b),'source_receipt':m['relation_receipt'],'bridge_sha256':digest(verdict),'bridge':verdict}
 return {**cert,'bridge_receipt':issuer.issue({'kind':'VERIFIED_SEQUENCE_BRIDGE','certificate':cert})}
def check_cert(issuer,m,cert):
 v=verified_ticket(issuer,cert.get('bridge_receipt'))
 require(v['kind']=='VERIFIED_SEQUENCE_BRIDGE' and v['certificate']=={k:x for k,x in cert.items() if k!='bridge_receipt'},'unregistered or altered coarse sequence bridge')
 require(cert['manifest_sha256']==digest(m) and cert['bridge_sha256']==digest(cert['bridge']),'certificate identity')
def result_for(e,v,policy):
 if v['kind'].startswith('UNKNOWN'):return 'UNKNOWN'
 if v['kind']=='VIOLATES':return 'BAD'
 if e['tag']=='TERMINAL':return 'BAD' if policy=='TOTAL_NORMAL_DESIGN_REFINEMENT' else 'TERMINAL'
 require(e['tag']=='VALUE','bridge outcome');return 'GOOD'
def compute(issuer,m,cert,h,policy):
 require(type(h) is int and h>=0 and h<=10000,'bounded requested length')
 require(policy in ('TOTAL_NORMAL_DESIGN_REFINEMENT','DESIGN_REFINEMENT_ALLOW_TYPED_TERMINAL'),'requirement policy')
 check_cert(issuer,m,cert)
 acts=m['actions'];edges=m['edges'];bridge=cert['bridge']
 # F_i = exact set of live endpoint states of known-good length-i traces.
 # Keep one actual witness path per endpoint only; future legal actions depend
 # solely on qualified owned record, not discarded path history.
 F={x:(x,[]) for x in sorted(m['initial'])};history=[{'step':0,'known_good_live_frontier':sorted(F),'closed_design_terminal_rows':0,'bad_rows':0,'unknown_rows':0}]
 bad=None;unknown=None
 inspected=0
 for n in range(1,h+1):
  G={};ct=Counter()
  for x in sorted(F):
   start,path=F[x]
   for a in acts:
    k=x+'|'+a;v=bridge[k];e=edges[k];kind=result_for(e,v,policy);ct[kind]+=1;inspected+=1
    if kind=='GOOD':
     y=e['state'];G.setdefault(y,(start,path+[a]))
    elif kind in ('BAD','UNKNOWN'):
     rec={'length':n,'initial':start,'actions':path+[a],'pre_last':x,'outcome':e,'bridge':v,'reason':kind}
     if kind=='BAD' and bad is None:bad=rec
     if kind=='UNKNOWN' and unknown is None:unknown=rec
  F=G
  history.append({'step':n,'known_good_live_frontier':sorted(F),'closed_design_terminal_rows':ct['TERMINAL'],'bad_rows':ct['BAD'],'unknown_rows':ct['UNKNOWN']})
 stops=[w['length'] for w in (bad,unknown) if w is not None];lower=h if not stops else min(stops)-1
 return {'policy':policy,'requested_horizon':h,'source_manifest_sha256':cert['manifest_sha256'],'source_bridge_sha256':cert['bridge_sha256'],'source_bridge_receipt':cert['bridge_receipt'],
   'universally_safe_prefix_lower_bound':lower,'definite_bad_length_upper_bound':bad['length'] if bad else None,
   'exact_first_bad_length':bad['length'] if bad and (unknown is None or unknown['length']>=bad['length']) else None,
   'earliest_unknown_length':unknown['length'] if unknown else None,'first_bad_witness':bad,'first_unknown_witness':unknown,
   'frontier_counts':[len(row['known_good_live_frontier']) for row in history],'frontier_sha256_by_exact_length':[digest(row) for row in history],'endpoint_set_sha256_by_length':[digest(row['known_good_live_frontier']) for row in history],
   'relation_row_visits_across_lengths':inspected,'statement':'all legal macro words of length ≤ lower under declared initial/env; terminal ends word if accepted. Longer length unsupported by this bounded result. Frontier cardinality is exact live known-good endpoint count, NOT number of traces, production reachability or quality score.'}
def invariant(issuer,m,cert,policy):
 # Independent saturation to establish closure for arbitrary finite words if
 # every reachable edge is either good or a separately allowed terminal.
 # Never infer unbounded success from finite bounded run.
 check_cert(issuer,m,cert)
 require(policy in ('TOTAL_NORMAL_DESIGN_REFINEMENT','DESIGN_REFINEMENT_ALLOW_TYPED_TERMINAL'),'requirement policy')
 edges=m['edges'];bridge=cert['bridge'];todo=list(sorted(m['initial']));seen=set(todo);bad=[];unknown=[]
 for x in todo:
  for a in m['actions']:
   k=x+'|'+a;e=edges[k];kind=result_for(e,bridge[k],policy)
   if kind=='GOOD':
    if e['state'] not in seen:seen.add(e['state']);todo.append(e['state'])
   elif kind=='BAD':bad.append(k)
   elif kind=='UNKNOWN':unknown.append(k)
 return {'policy':policy,'source_manifest_sha256':cert['manifest_sha256'],'source_bridge_sha256':cert['bridge_sha256'],'source_bridge_receipt':cert['bridge_receipt'],
  'inductive_closed_reachable_region':sorted(seen),'reachable_region_cardinality':len(seen),'bad_boundary_edges':bad,'unknown_boundary_edges':unknown,
  'arbitrary_finite_words_proved':not bad and not unknown,'claim':'closed live states under all legal actions, separately admitted typed terminal stops; no infinite liveness, no universal normal success if terminal admitted'}
