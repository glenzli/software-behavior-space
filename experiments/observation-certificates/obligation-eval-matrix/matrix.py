from collections import defaultdict,deque
from pins import driver,theory,need
from pathlib import Path
import json,sys
# Import prior *sealed* rule code/adapters from its actual directory, no duplicate
# graph solver/recognizer/effect adapter. The local pins module has different name
# in current interpreter; load old modules using one isolated subprocess is
# unnecessary if explicitly save and restore sys.modules['pins'] before imports.
import importlib
def load_registry():
 from pins import theory
 p=theory();saved=sys.modules.pop('pins');sys.path.insert(0,str(p))
 try:
  oldpins=importlib.import_module('pins');data=oldpins.load()
  A=importlib.import_module('adapters');R0=importlib.import_module('registry')
  R=[f(data,False) for f in [A.paint,A.cas,A.cpp]]
  R += [A.graph(data,o,c) for o,c in [('warmup','original'),('retry','closed-error-stub'),('retry','open-success-prefix'),('python','original'),('python','open')]]
  # graph inputs are scoped and already independently validated by the previous
  # sealed registry. Retain objects for proof-producing registry.
  return R0.Registry(R),{r['scope']['id']:r for r in R}
 finally:
  sys.path.pop(0);sys.modules['pins']=saved

# Explicit independently reviewed bindings of exact scopes; never infer from
# comparable token/key labels or source filename. Pointer/digest checked.
BIND={
 '3f2fe93f77':('paint-fixed-slot','paint-ledger','', 'call'),
 '8ab35f2f68':('shadow-cas-fixed-arc','cas-ledger','', 'microstep'),
 '1e78c3d30b':('cpp-job-fixed-epoch','cpp-ledger','', 'call'),
 'db5daa6f0c':('warmup:original','warmup-source','/cases/0/graph','action'),
 '182299788e':('retry:closed-error-stub','retry-source','/cases/0/graph','action'),
 'db2008a935':('retry:open-success-prefix','retry-source','/cases/2/graph','action'),
 '586c057149':('python:original','py-source','/cases/0/graph','action'),
 'e19147f5c0':('python:open','py-source','/cases/1/graph','action')
}
class Evaluation:
 def __init__(self):
  d=driver();self.D=json.loads((d/'compatible-1.json').read_text());self.g=self.D['graph']
  self.N={n['id']:n for n in self.g['nodes']};self.S={s['id']:s['payload'] for s in self.g['scopes']}
  self.groups={s['scopeRef']:s for s in self.g['groups']}
  self.proofs={}
  self.rec=json.loads((d/'recognition-replay.json').read_text())
  self.retired=set()
  self.reg,self.profiles=load_registry()
  need(len(self.N)==47 and len(self.S)==10,'exact receipt inventory')
  # Crosswalk validated with scope/source/semantic pointer and pinned digest;
  # do not synthesize authority over arbitrary new scope.
  self.binding={}
  for code,(scope,artifact,pointer,unit) in BIND.items():
   k=self.scope(code);group=self.groups[k];N=[self.N[x] for x in group['nodes']]
   src=next(n for n in N if n['kind']=='SOURCE');sem=next(n for n in N if n['kind']=='SEMANTIC')
   p=self.profiles[scope];need(p['scope']['unit']==unit,'unit binding')
   payload=next(x for x in sem['payloadRefs'] if x['role']=='payload')
   need((payload['artifact'],payload['pointer'])==(artifact,pointer),'pointer binding')
   need(payload['sha256'] in p['scope']['source_receipt'].values(),'digest binding')
   if pointer:need(self.S[k]['admittedActions']==p['graph']['actions'],'action language binding')
   else:need(self.S[k]['source']['sha256'] in p['scope']['source_receipt'].values(),'source binding')
   self.binding[k]={'profile':scope,'source':src['id'],'semantic':sem['id'],'unit':unit}
 def scope(self,prefix):
  v=[k for k in self.S if k.startswith(prefix)];need(len(v)==1,'scope');return v[0]
 def group_nodes(self,k):return [self.N[x] for x in self.groups[k]['nodes']]
 def source(self,k):return next(n['id'] for n in self.group_nodes(k) if n['kind']=='SOURCE')
 def ancestors(self,v):
  out=set();todo=list(v)
  while todo:
   x=todo.pop()
   if x not in out:out.add(x);todo+=self.N[x]['requires']
  return out
 def retire(self,artifact):
  # simulated observed change to an exact graph artifact. The old epoch stays
  # retired if bytes later restore. No source/environment writes.
  D={n['id'] for n in self.N.values() if (n['checkerRef'] or {}).get('artifact')==artifact or any(p['artifact']==artifact for p in n['payloadRefs'])}
  updated=set(D)
  while True:
   z=updated|{n['id'] for n in self.N.values() if any(p in updated for p in n['requires'])}
   if z==updated:break
   updated=z
  self.retired|=updated;return updated
 def evaluate(self,q):
  k=q['scopeRef'];rid=q['sourceReceipt'];req=q['property'];base={'requirement':q,'status':'UNKNOWN','source_bridge':'UNQUALIFIED','coverage_gap':None,'safe_horizon':None,'probe':None,'dependencies':[]}
  def gap(why,probe=None):
   base['coverage_gap']=why;base['probe']=probe or {'need':'NO_POINT_PROBE_SUFFICIENT','reason':'qualify missing contract/authority first'};return base
  if k not in self.S or rid not in self.N:return gap('SOURCE_SCOPE_MISSING')
  n=self.N[rid]
  if n['kind']!='SOURCE':return gap('WRONG_RECEIPT_KIND')
  if n['scopeRef']!=k or rid!=self.source(k):return gap('SCOPE_OR_SOURCE_MISMATCH')
  Ns=self.group_nodes(k)
  base['dependencies']=[rid]
  if n['status']!='QUALIFIED' or rid in self.retired:return gap('SOURCE_RETIRED_OR_UNKNOWN')
  base['source_bridge']='PINNED_ARCHIVED_SOURCE_CONDITIONAL_NOT_LIVE';base['source_authority']=self.S[k]['authority'];base['wider_scope_not_qualified'] = self.S[k].get('unknownBoundary',self.S[k].get('scopeBound',self.S[k].get('noProductionExtrapolation')))
  sem=next(n for n in Ns if n['kind']=='SEMANTIC')
  dep={rid,sem['id']};base['dependencies']=sorted(self.ancestors(dep))
  if sem['id'] in self.retired:return gap('SEMANTIC_RETIRED')
  if q.get('monitor') and q['monitor'] not in [p['pointer'] for n in Ns if n['kind']=='OBLIGATION' for p in n['payloadRefs'] if p['role']=='canonical-monitor/query']:
   return gap('MONITOR_MISMATCH_RECOMPILE_REQUIRED')
  if sem['schema']=='sbs.recognition-local-premises/1':
   allowed={'HELD_EXCLUSION':'recognition-held' if k.startswith('3a00') else 'shadow-slot-held','EVENTUAL_RELEASE':'recognition-progress'}
   key=allowed.get(req)
   if q.get('unit')!='held-interval' or q.get('H') is not None:return gap('RECOGNITION_SCOPE_HAS_NO_NUMERIC_HORIZON')
   ob=next((x for x in Ns if x['kind']=='OBLIGATION' and any(p['pointer']=='/properties/'+str(key) for p in x['payloadRefs'])),None)
   if ob is None:return gap('NO_REGISTERED_RECOGNITION_OBLIGATION')
   proof=next(x for x in Ns if x['kind']=='PROOF' and ob['id'] in x['requires']);dep|={ob['id'],proof['id']}
   base['dependencies']=sorted(self.ancestors(dep))
   if self.retired&set(base['dependencies']):return gap('DEPENDENCY_RETIRED')
   # Existing recognized conditional conclusion, no conversion to graph.
   payload=proof['payloadRefs'][0];parts=payload['pointer'].strip('/').split('/');v=self.rec
   for p in parts:v=v[int(p)] if isinstance(v,list) else v[p]
   base['recognition_claim']=v
   if proof['status']=='PROVED_CONDITIONAL' and sem['status']=='APPLICABLE' and v.get('verdict')=='PROVED':
    base.update(status='PROVED_CONDITIONAL',safe_horizon={'unit':'held-interval','bound':'while same qualified key is held, under declared scope'},probe={'need':'NONE_FOR_THIS_CONDITIONAL_CLAIM'})
    return base
   if req=='EVENTUAL_RELEASE':return gap('PROGRESS_OR_FAIRNESS_NOT_QUALIFIED',{'need':'STRUCTURAL_PROGRESS_CONTRACT','reason':'successful finite release observation does not establish eventual release'})
   return gap('ASSERTION_PRECONDITION_OR_UNCLOSED_LOCAL_REGISTRATION_GAP',{'need':'TARGETED_LOWER_WITNESS_OR_SOURCE_CLOSURE','reason':'observe same-key re-entry at asserted absence/registration gap; prove guard or exclude via caller schedule'})
  if k not in self.binding:return gap('NO_THEOREM_SCOPE_CROSSWALK')
  b=self.binding[k];scope=b['profile']
  if sem['status']!='EXACT':return gap('SEMANTIC_RELATION_NOT_QUALIFIED')
  if q.get('unit')!=b['unit']:return gap('HORIZON_UNIT_MISMATCH')
  if req=='BOUNDED_SAFETY':
   if not q.get('monitor'):return gap('INDEPENDENT_MONITOR_REQUIRED')
   for x in Ns:
    if x['kind'] in ['PROOF','OBLIGATION']:dep.add(x['id'])
  elif req=='COUNT_UPPER':
   for x in Ns:
    if x['kind'] in ['PROOF','OBLIGATION']:dep.add(x['id'])
  # Additional independent requirement can ask registry directly, not claim that
  # Driver28's existing count proof proved it.
  base['dependencies']=sorted(self.ancestors(dep))
  if self.retired&set(base['dependencies']):return gap('DEPENDENCY_RETIRED')
  query={a:q[a] for a in ['property','unit','H','role','upper','cap','initial'] if a in q}
  query['scope']=scope
  r=self.reg.prove(query);base['theorem']=r
  proof=r['proof'];status=proof['status'];detail=proof.get('detail') or {}
  if req=='BOUNDED_SAFETY' and 'bad' in detail:
   vals=[x['distance'] for x in [detail['bad'],detail['unknown']] if x['distance'] is not None]
   max_safe=min(vals)-1 if vals else None
   limit=self.profiles[scope]['scope']['limit']
   max_safe=limit if max_safe is None and limit is not None else min(max_safe,limit) if max_safe is not None and limit is not None else max_safe
   base['safe_horizon']={'unit':'action','maximum_certified_prefix':max_safe,'all_finite_declared_model_prefixes':max_safe is None,'admitted_limit':limit,'bad':detail['bad'],'unknown':detail['unknown']}
  if status=='PROVED_ON_DECLARED_SCOPE':
   base['status']='PROVED_IN_DECLARED_MODEL' if req=='BOUNDED_SAFETY' else 'PROVED_CONDITIONAL'
   if req=='COUNT_UPPER':base['safe_horizon']={'unit':q['unit'],'bound':'all finite admitted fixed-epoch prefixes','event_upper':detail['upper'],'role':q['role']}
   elif req in ['KEY_MATCH','PRIOR_CANCEL_ORDER','NUMERIC_MONOTONE','NUMERIC_CAP','REJECT_FRAME']:
    base['safe_horizon']={'unit':q['unit'],'bound':'all finite admitted fixed-epoch prefixes, statement applies at qualified operation/receipt seam'}
   base['probe']={'need':'NONE_FOR_THIS_CONDITIONAL_CLAIM','reason':'transfer to live source or product scope needs separate evidence'}
  elif status in ['MODEL_COUNTEREXAMPLE','OBLIGATION_COUNTERMODEL']:
   base['status']=status
   base['probe']={'need':'TARGETED_WITNESS_ONLY_FOR_STRONGER_SOURCE_CLAIM','word':detail.get('bad',{}).get('word'),'reason':'known qualified model violation; actual source/runtime witness and coherence separate'}
   if detail.get('unknown',{}).get('distance') is not None:
    base['probe']['secondary_unknown_prefix']=detail['unknown']['word']
  else:
   why=proof['reason'];base['coverage_gap']=why
   if why=='MODELED_UNKNOWN_OR_MISSING_EDGE':
    base['probe']={'need':'TARGETED_UNKNOWN_EDGE_QUALIFICATION','word':detail['unknown']['word'],'reason':'shortest unknown prefix; establish source prestate/action/ordered effects/continuation, not guessed outcome'}
   elif why=='DOWNSTREAM_RECEIPT_BRIDGE_OPEN':
    base['probe']={'need':'CAUSAL_PUBLICATION_CONTRACT','reason':'upstream-only observation cannot prove total downstream effects'}
   elif why=='EPOCH_IDENTITY_OR_COMPARISON_COVERAGE_OPEN':
    base['probe']={'need':'TEMPORAL_IDENTITY_COVERAGE','reason':'capture/resolve owner, lifetime, exact wire and delayed callback admissibility; point observations alone insufficient'}
   elif why=='HORIZON_OUTSIDE_ADMISSION':
    base['probe']={'need':'EXTEND_ACTION_LANGUAGE_AND_CLOSURE','reason':'one-step encoded loop not proof of repeated native operations'}
    lim=self.profiles[scope]['scope']['limit']
    if req=='BOUNDED_SAFETY' and lim is not None:
     smaller=self.reg.prove({**query,'H':lim})
     base['bounded_fallback']=smaller
     if smaller['proof']['status']=='PROVED_ON_DECLARED_SCOPE':
      base['safe_horizon']={'unit':q['unit'],'maximum_certified_prefix':lim,'admitted_limit':lim,'requested_H_not_proved':True}
   else:base['probe']={'need':'QUALIFY_MISSING_PREMISE','reason':why}
  return base
