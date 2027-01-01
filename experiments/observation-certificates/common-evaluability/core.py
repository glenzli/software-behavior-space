"""Generic evaluability *envelope*, not source lowering or universal proof solver.
Trusted per-language source adapters issue bound receipts after their own semantic checks.
"""
import json,hashlib,copy
from collections import Counter
class Refused(Exception):pass
def require(x,m="check"):
 if not x:raise Refused(m)
def H(b):return hashlib.sha256(b).hexdigest()
def digest(x):return H(json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode())
STATUSES={
 'PROVED_CONDITIONAL':'UNIVERSAL_REGION',
 'REFUTED_IN_DECLARED_REGION':'UNIVERSAL_VIOLATION',
 'REFUTED_AT_SCOPED_NATIVE_POINT':'NATIVE_POINT',
 'UNKNOWN_UNQUALIFIED_RELATION':'UNKNOWN',
 'UNKNOWN_OBSERVATION_UNQUALIFIED':'UNKNOWN',
 'NOT_APPLICABLE':'PRECONDITION_EXCLUDES'
}
class Issuer:
 """In-process trusted result of actual narrowly registered source evidence adapter.
 A digest is identity, not authentication or proof of bytes' semantics. Never load
 untrusted self-sealed tickets as if they were adapter qualification.
 """
 def __init__(self):self.bases={};self.evidence={}
 def accept_basis(self,b):self.bases[digest(b)]=copy.deepcopy(b);return digest(b)
 def issue(self,e):
  d=digest(e);self.evidence[d]=copy.deepcopy(e);return d
def bound(scope,basis,partition,region,requirement):
 return {k:digest(v) for k,v in [('scope_sha256',scope),('source_basis_sha256',basis),('partition_sha256',partition),('region_sha256',region),('requirement_sha256',requirement)]}
def construct(issuer,scope,basis,partition,reqs,cells,unresolved,design,mappings):
 """Called only by trusted adapters after checking explicit family-specific facts."""
 basis={**basis,'requirements_sha256':digest(reqs),'unresolved_sha256':digest(unresolved)}
 basis_id=issuer.accept_basis(basis)
 partition_ticket=issuer.issue({'kind':'EXACT_DECLARED_INPUT_PARTITION','binding':{'scope_sha256':digest(scope),'source_basis_sha256':basis_id,'partition_sha256':digest(partition)},
    'evidence':basis['partition_evidence'],'coverage':'DECLARED_INPUT_ONLY'})
 rs={r['id']:r for r in partition['regions']};qs={q['id']:q for q in reqs}
 out=[]
 for c in cells:
  key=(c['region'],c['requirement']);st=c['status'];ev={'kind':STATUSES[st],'binding':bound(scope,basis,partition,rs[key[0]],qs[key[1]]),'status':st,'evidence':c['evidence']}
  out.append({'region':key[0],'requirement':key[1],'status':st,'receipt':issuer.issue(ev)})
 rm=[]
 for c in mappings:
  rid=c['region'];ev={'kind':'COARSE_REFINEMENT','binding':{'scope_sha256':digest(scope),'source_basis_sha256':basis_id,'partition_sha256':digest(partition),'region_sha256':digest(rs[rid]),'coarse_design_sha256':digest(design)},
       'mapping':c['mapping'],'verdict':c['verdict'],'observed':c.get('observed'),'point':c.get('point'),'proof_support':c['proof_support']}
  rm.append({'region':rid,'receipt':issuer.issue(ev)})
 return {'schema':'SBS.CommonEvaluabilityLedger.1','scope':scope,'source_basis':basis,'basis_id':basis_id,
         'partition':partition,'coverage_receipt':partition_ticket,'requirements':reqs,'cells':out,'unresolved_outside_scope':unresolved,'coarse_design':design,'refinement_receipts':rm}
def verified_ticket(issuer,key):
 require(type(key) is str and key in issuer.evidence,'untrusted/absent evidence receipt')
 x=issuer.evidence[key];require(digest(x)==key,'receipt modified');return x
def validate(issuer,m):
 require(type(m) is dict and set(m)=={'schema','scope','source_basis','basis_id','partition','coverage_receipt','requirements','cells','unresolved_outside_scope','coarse_design','refinement_receipts'},'ledger schema')
 require(m['schema']=='SBS.CommonEvaluabilityLedger.1','schema version')
 s=m['scope'];b=m['source_basis'];p=m['partition']
 require(set(s)=={'domain','action','cut','observations','premises','authority_limit','horizon'},'scope fields')
 require(s['authority_limit']=='ISOLATED_DECLARED_SOURCE_SCOPE_NO_PRODUCTION_PROOF','scope promotion')
 require(digest(b)==m['basis_id'] and issuer.bases.get(m['basis_id'])==b,'untrusted/stale source basis')
 require(b['relation_authority'] in ('SCOPED_QUALIFIED','UNQUALIFIED_BIL_WITH_NATIVE_POINTS'),'relation authority')
 horizon=s['horizon'];hb=b['horizon_evidence']
 require(set(horizon)=={'kind','steps','initial_set','environment','observation_horizon'} and horizon['initial_set'] and horizon['environment'],'explicit horizon scope')
 if horizon['kind']=='BOUNDED_STEPS':
  n=horizon['steps'];require(type(n) is int and n>=1,'bounded horizon')
  require(hb['max_admitted_steps']>=n,'no source-qualified composition certificate for requested horizon')
  if n>1:require(hb.get('composition_certificate') and hb.get('safe_prefix_bound',0)>=n,'multi-step iteration/coverage evidence missing')
 elif horizon['kind']=='INVARIANT':
  require(horizon['steps'] is None and hb.get('inductive_invariant_certificate'),'invariant proof/closure unavailable')
 else:raise Refused('unknown horizon kind')

 # Binding must include whole scope, source facets and exact partition, not merely number of regions.
 require(set(p)=={'kind','domain_ref','regions','measurement'} and p['domain_ref']==digest(s['domain']),'partition domain')
 rs={}
 for r in p['regions']:
  require(type(r) is dict and set(r)=={'id','guard','region_semantics'} and r['id'] not in rs,'region schema/duplicate')
  rs[r['id']]=r
 require(bool(rs),'empty input partition')
 require(p['measurement']=={'kind':'declared structural region cardinality','value':len(rs),'denominator':'complete guard partition of the declared input schema only; not reachable states or software quality'},'undefined or false coverage measure')
 v=verified_ticket(issuer,m['coverage_receipt'])
 require(v['kind']=='EXACT_DECLARED_INPUT_PARTITION' and v['coverage']=='DECLARED_INPUT_ONLY' and v['binding']=={'scope_sha256':digest(s),'source_basis_sha256':m['basis_id'],'partition_sha256':digest(p)},'coverage receipt mismatch')
 require(v['evidence']==b['partition_evidence'],'coverage a different proof')
 qs={}
 for q in m['requirements']:
  require(set(q)=={'id','origin','claim','applicability','observations','cut'} and q['id'] not in qs,'requirement schema/duplicate')
  require(type(q['observations']) is list and all(o in s['observations'] for o in q['observations']),'undeclared observation')
  require(q['cut']==s['cut'],'requirement scope mismatch')
  require(q['origin'] in ('INDEPENDENT_RECORDED_SOURCE_CONTRACT','INDEPENDENT_PROPOSED_NOT_PRODUCT_APPROVED','UNRATIFIED_ALTERNATIVE'),'not actual product-authorized')
  qs[q['id']]=q
 require(bool(qs),'empty a priori requirements')
 require(digest(m['requirements'])==b['requirements_sha256'] and digest(m['unresolved_outside_scope'])==b['unresolved_sha256'],'declared obligation set or unresolved ledger omitted')
 cells={}
 for c in m['cells']:
  require(set(c)=={'region','requirement','status','receipt'} and c['status'] in STATUSES,'cell schema/status')
  r,q=c['region'],c['requirement'];k=(r,q)
  require(r in rs and q in qs and k not in cells,'matrix index/duplicate')
  e=verified_ticket(issuer,c['receipt'])
  require(e['status']==c['status'] and e['kind']==STATUSES[c['status']] and e['binding']==bound(s,b,p,rs[r],qs[q]),'scope/source/region/requirement/evidence binding')
  st=c['status'];obs=qs[q]['observations']
  unavailable=[o for o in obs if s['observations'][o]['authority']!='QUALIFIED_SCOPED_CHANNEL']
  if st in ('PROVED_CONDITIONAL','REFUTED_IN_DECLARED_REGION'):
   require(b['relation_authority']=='SCOPED_QUALIFIED' and not unavailable and e['evidence']['quantifier']=='ALL_IN_DECLARED_REGION','source qualification/observation/quantifier')
  if st=='REFUTED_AT_SCOPED_NATIVE_POINT':
   require(e['evidence']['quantifier']=='ONE_ADMITTED_ISOLATED_POINT' and e['evidence'].get('point') is not None and not unavailable,'point-only evidence')
  if st.startswith('UNKNOWN'):
   require(e['evidence'].get('reason_code') and e['evidence'].get('detail'),'unknown must be typed/explained')
   if st=='UNKNOWN_OBSERVATION_UNQUALIFIED':require(bool(unavailable),'claimed unavailable observation but available')
  if st=='NOT_APPLICABLE':require(e['evidence'].get('quantifier')=='PRECONDITION_FALSE_ON_REGION','inapplicability lacks proof')
  cells[k]=st
 require(set(cells)=={(r,q) for r in rs for q in qs},'incomplete region × independent requirement matrix')
 # Outside-scope/specification unknown records do not contribute to matrix guarantees.
 require(all(type(o) is dict and o.get('kind') in ('SPECIFICATION_UNSET','OUTSIDE_SCOPE','MISSING_RELATION') and o.get('reason') for o in m['unresolved_outside_scope']),'unresolved omission/schema')
 # Design-first is an independent contract, not inferred from native output.
 design=m['coarse_design'];require(set(design)=={'id','origin','input_projection','output_projection','allowed_rows','cut'},'coarse design schema')
 require(design['origin']=='INDEPENDENT_PROPOSED_DESIGN_NOT_PRODUCT_APPROVED' and design['cut']==s['cut'],'coarse design authority/cut')
 require(bool(design['input_projection']) and bool(design['output_projection']),'coarse typed projection')
 for c in design['output_projection']:require(c in s['observations'] and s['observations'][c]['authority']=='QUALIFIED_SCOPED_CHANNEL' and s['observations'][c]['type']==design['output_projection'][c],'coarse output observation qualification')
 cr=design['allowed_rows'];require(type(cr) is dict and bool(cr),'coarse rows')
 def typed(v,t):return (type(v) is bool if t=='bool' else type(v) is int and v>=0 if t=='nat' else False)
 for rid,c in cr.items():
  require(set(c)=={'input','allowed'} and set(c['input'])==set(design['input_projection']) and set(c['allowed'])==set(design['output_projection']),'coarse row types')
  require(all(typed(v,design['input_projection'][k]) for k,v in c['input'].items()) and all(typed(v,design['output_projection'][k]) for k,v in c['allowed'].items()),'coarse row value type')
 require(all(t=='bool' for t in design['input_projection'].values()) and len(cr)==2**len(design['input_projection']) and len({digest(c['input']) for c in cr.values()})==len(cr),'coarse Boolean input table not exact/disjoint')
 rr={};mapped=set()
 for x in m['refinement_receipts']:
  require(set(x)=={'region','receipt'} and x['region'] in rs and x['region'] not in rr,'refinement coverage/key')
  r=x['region'];e=verified_ticket(issuer,x['receipt'])
  require(e['kind']=='COARSE_REFINEMENT' and e['binding']=={'scope_sha256':digest(s),'source_basis_sha256':m['basis_id'],'partition_sha256':digest(p),'region_sha256':digest(rs[r]),'coarse_design_sha256':digest(design)},'wrong design refinement scope or source')
  coarse=e['mapping'];obs=e['observed'];status=e['verdict']
  if coarse is None:
   require(status=='UNKNOWN_MAPPING' and obs is None,'unproved mapping must be unknown')
  else:
   require(coarse in cr and e['proof_support'] and e['proof_support'].get('mapped_input')==cr[coarse]['input'],'mapped row/mapping proof')
   mapped.add(coarse);allow=cr[coarse]['allowed']
   if status in ('PROVED_REFINEMENT','UNIFORM_REFINEMENT_VIOLATION'):
    require(b['relation_authority']=='SCOPED_QUALIFIED' and type(obs) is dict and set(obs)==set(allow) and all(typed(val,design['output_projection'][k]) for k,val in obs.items()),'qualified projected relation')
    require((obs==allow)==(status=='PROVED_REFINEMENT'),'actual abstract output versus independent design')
   elif status=='NATIVE_POINT_REFINEMENT_VIOLATION':
    require(type(obs) is dict and bool(obs) and set(obs)<=set(allow) and all(typed(val,design['output_projection'][k]) for k,val in obs.items()) and any(obs[k]!=allow[k] for k in obs) and e['point'] is not None,'native point does not refute design')
   elif status=='UNKNOWN_REFINEMENT':require(obs is None,'unknown is not relation proof')
   else:raise Refused('unsupported refinement status')
  rr[r]=status
 require(set(rr)==set(rs),'incomplete refinement matrix')
 quantitative={'requested_horizon':horizon,'largest_certified_uniform_design_prefix_steps':1 if horizon['kind']=='BOUNDED_STEPS' and horizon['steps']==1 and all(v=='PROVED_REFINEMENT' for v in rr.values()) else None,
   'interpretation':'one-step lower guarantee over declared structural initial/environment scope when refinement is uniform; no inference of 100-step, repeated composition or invariant'}
 return {'schema':'SBS.VerifiedLedger.1','scope_sha256':digest(s),'basis_id':m['basis_id'],'partition_sha256':digest(p),'manifest_sha256':digest(m),
   'matrix':cells,'region_ids':list(rs),'requirement_ids':list(qs),'authority_limit':s['authority_limit'],'coarse_design_sha256':digest(design),'refinement':rr,'coarse_rows_with_no_mapped_structural_region':sorted(set(cr)-mapped),'horizon':horizon,'quantitative_scope':b['quantitative_scope'],'quantitative_assurance':quantitative}
def bundle(verified,requirements):
 require(set(requirements)<=set(verified['requirement_ids']) and bool(requirements),'requirement selection')
 out={}
 for r in verified['region_ids']:
  st={verified['matrix'][r,q] for q in requirements}-{'NOT_APPLICABLE'}
  if not st:v='NO_APPLICABLE_REQUIREMENT'
  elif 'REFUTED_IN_DECLARED_REGION' in st:v='UNIFORM_CONTRACT_VIOLATION_IN_REGION'
  elif 'REFUTED_AT_SCOPED_NATIVE_POINT' in st:v='COUNTEREXAMPLE_POINT_ONLY'
  elif any(x.startswith('UNKNOWN') for x in st):v='UNKNOWN_REGION'
  elif st=={'PROVED_CONDITIONAL'}:v='UNIFORM_CONDITIONAL_GUARANTEE'
  else:raise Refused('bundle status')
  out[r]=v
 return out
def compare(issuer,left,right):
 a=validate(issuer,left);b=validate(issuer,right)
 # Comparable declared domain/observation/cut/requirements/partition only.
 # Source basis deliberately may differ, but both were re-qualified separately.
 require(a['scope_sha256']==b['scope_sha256'] and a['partition_sha256']==b['partition_sha256'],'not comparable domain/cuts/observations/regions')
 require(digest(left['requirements'])==digest(right['requirements']),'not comparable independent requirement definitions')
 require(a['coarse_design_sha256']==b['coarse_design_sha256'],'not comparable independent coarse design')
 changes=[];stable=[]
 for i in a['matrix']:
  c,d=a['matrix'][i],b['matrix'][i]
  (changes if c!=d else stable).append([*i,c,d])
 return {'same_qualified_declared_scope':True,'source_basis_changed':a['basis_id']!=b['basis_id'],
    'old_receipts_transferable':a['basis_id']==b['basis_id'],'refinement_changes':[[r,a['refinement'][r],b['refinement'][r]] for r in a['refinement'] if a['refinement'][r]!=b['refinement'][r]],'changed_obligation_cells':changes,'same_status_cells':stable,
    'claim':'comparison of independently checked scoped ledger statuses, not source equivalence beyond declared observations or proof of production reachability'}
