from collections import defaultdict,deque,Counter
from pins import need,sha
import json
from copy import deepcopy

def graph_distance(G):
 actions=G['actions'];S={s['id']:s for s in G['states']}
 need(len(actions)==len(set(actions)) and len(S)==len(G['states']),'duplicate domain')
 pred=defaultdict(list);seeds={'bad':{},'unknown':{}}
 for k,s in S.items():
  R={e['action']:e for e in s['edges']}
  need(len(R)==len(s['edges']) and set(R)<=set(actions),'duplicate/unadmitted action')
  for a in actions:
   e=R.get(a)
   if e is None:seeds['unknown'][k]=a;continue
   typ=e['kind']
   need(typ in ['pass','bad','unknown'],'unqualified edge kind')
   if typ=='pass':need(e['to'] in S,'nonclosed target');pred[e['to']].append((k,a))
   else:seeds[typ][k]=a
 out={}
 for sign,seed in seeds.items():
  dist={k:1 for k in seed};word={k:[a] for k,a in seed.items()};Q=deque(seed)
  while Q:
   j=Q.popleft()
   for k,a in pred[j]:
    if k not in dist:dist[k]=dist[j]+1;word[k]=[a]+word[j];Q.append(k)
  out[sign]={k:{'distance':dist.get(k),'word':word.get(k,[])} for k in S}
 return out
def receipt(sc,payload):
 return {'format':'sbs.semantic-receipt/1','source_receipt':sc['source_receipt'],'authority':sc['authority'],'scope':sc,'semantic_receipt':payload}
class Registry:
 def __init__(self,R):
  self._admitted={r['scope']['id']:deepcopy(r) for r in R}
  self._envelopes={r['scope']['id']:receipt(r['scope'],{k:v for k,v in r.items() if k!='scope'}) for r in R}
  need(len(self._admitted)==len(R),'scope duplicate')
 def prove(self,q):
  # Do not let q supply its own evidence class/adapters/proof statuses.
  k=q['scope'];R=self._admitted.get(k);prop=q['property']
  if R is None:return {'status':'UNKNOWN','reason':'NO_ADMITTED_SOURCE_OR_MODEL_SCOPE','obligation':q}
  sc=R['scope'];refs=sc['source_receipt']; envelope=self._envelopes[k]; digest=sha(json.dumps(envelope,sort_keys=True,separators=(',',':')).encode())
  def output(rule,status,reason=None,detail=None):
   return {'obligation':q,'proof':{'rule':rule,'status':status,'authority':sc['authority'],'scope':sc,'dependencies':refs,'semantic_receipt_digest':digest,'detail':detail,'reason':reason}}
  def U(rule,why,detail=None):return output(rule,'UNKNOWN',why,detail)
  def P(rule,detail):return output(rule,'PROVED_ON_DECLARED_SCOPE',detail=detail)
  def X(rule,why,detail=None):return output(rule,'OBLIGATION_COUNTERMODEL',why,detail)
  if q.get('unit')!=sc['unit']:return U(None,'HORIZON_UNIT_MISMATCH')
  H=q.get('H')
  if H is not None and (not isinstance(H,int) or H<0):return U(None,'INVALID_HORIZON')
  if sc['limit'] is not None and (H is None or H>sc['limit']):return U(None,'HORIZON_OUTSIDE_ADMISSION')
  if prop=='COUNT_UPPER':
   C=R.get('credit')
   if q.get('role')!=sc['role']:return U('credit.conservation','OUTCOME_ROLE_MISMATCH')
   if C is None or not C.get('upper_complete'):return U('credit.conservation','MISSING_CLOSED_CREDIT_RELATION')
   viol=[x for x in C['rows'] if min(x['p'],x['q'],x['count'])<0 or x['q']+x['count']>x['p']]
   if viol:return U('credit.conservation','CREDIT_PREMISE_CONTRADICTED',viol)
   bound=C['initial_upper']
   if bound>q['upper']:return U('credit.conservation','TIGHTER_BOUND_NOT_DERIVED',{'upper':bound})
   return P('credit.conservation',{'upper':bound,'counted':sc['role'],'rows':len(C['rows']),'all_finite_prefixes':True})
  if prop=='KEY_MATCH':
   if R.get('guard') is None:return U('guard.exact-key','NO_GUARD_CLASS_CERTIFICATE')
   if not R['guard']:return X('guard.exact-key','EXACT_NUMERIC_GUARD_CONTRADICTED')
   return P('guard.exact-key',{'scope':R['key_scope']})
  if prop=='REJECT_FRAME':
   if R.get('frame') is None:return U('frame.rejection','NO_REJECTION_FRAME')
   return P('frame.rejection',{'scope':'qualified rejected transitions only'}) if R['frame'] else X('frame.rejection','FRAME_VIOLATED')
  if prop=='PRIOR_CANCEL_ORDER':
   if R.get('phase_order') is None:return U('phase.monotonic','NO_CAS_PHASE_CONTRACT')
   return P('phase.monotonic',{'relation':'prior successful same-object cancellation excludes later Completed terminal CAS'}) if R['phase_order'] else U('phase.monotonic','PHASE_PREMISE_FAIL')
  if prop in ['NUMERIC_MONOTONE','NUMERIC_CAP']:
   N=R.get('numeric')
   if N is None or N.get('transfer')!='max':return U('numeric.max','NO_TYPED_NUMERIC_TRANSFER')
   if prop=='NUMERIC_MONOTONE':return P('numeric.max',{'nondecreasing':True,'sticky':N['sticky']})
   if q['cap']<N['type_upper']:return U('numeric.max','TIGHTER_INPUT_BOUND_UNQUALIFIED',{'type_upper':N['type_upper']})
   return P('numeric.max',{'upper':N['type_upper']})
  if prop in ['HIDDEN_FRESHNESS','OBSERVER_EXACT_DECISION']:
   I=R.get('identity')
   if I is None or not I.get('complete'):return U('observer.fiber','EPOCH_IDENTITY_OR_COMPARISON_COVERAGE_OPEN')
   fibers=defaultdict(set)
   for o,v in I['rows']:fibers[tuple(o)].add(v)
   mix=[list(k) for k,v in fibers.items() if len(v)>1]
   if mix:return X('observer.fiber','MIXED_FRESH_STALE_FIBER',mix)
   if prop=='HIDDEN_FRESHNESS':
    policy={tuple(o):v for o,v in I.get('decisions',[])}
    if set(policy)!=set(fibers):return U('observer.fiber','ACTUAL_DECISION_IMPLEMENTATION_OPEN')
    if any(policy[o] not in v for o,v in fibers.items()):return X('observer.fiber','IMPLEMENTED_GUARD_MISCLASSIFIES')
   return P('observer.fiber',{'homogeneous_fibers':len(fibers),'existing_guard_match_checked':prop=='HIDDEN_FRESHNESS'})
  if prop=='PUBLICATION_UPPER':
   B=R.get('bridge')
   if B is None or not B.get('complete'):return U('causal.injective-bridge','DOWNSTREAM_RECEIPT_BRIDGE_OPEN')
   if B['upstream']!=sc['role'] or q.get('role')!=B['downstream']:return U('causal.injective-bridge','RECEIPT_ROLE_MISMATCH')
   # Explicit finite declared model receiver coverage; this is not evidence
   # for unbounded source bridge. Scope limit enforced above.
   A=B.get('pairs',[]);D=B.get('receipts',[]);eligible=B.get('eligible_upstream_receipts',[])
   elig={i:t for i,t in eligible}
   if len(elig)!=len(eligible) or any(x[1] not in elig or elig[x[1]]!=x[3] or x[2]<0 or x[3]<0 or (sc['limit'] is not None and x[2]>sc['limit']) for x in A):
    return U('causal.injective-bridge','UPSTREAM_RECEIPT_ELIGIBILITY_OR_TIME_OPEN')
   if {x[0] for x in A}!=set(D) or len(A)!=len(D) or len({x[1] for x in A})!=len(A) or any(x[3]>x[2] for x in A):
    return U('causal.injective-bridge','BRIDGE_NOT_TOTAL_INJECTIVE_CHRONOLOGICAL')
   up=self.prove({'scope':k,'property':'COUNT_UPPER','role':sc['role'],'upper':q['upper'],'unit':q['unit'],'H':H})
   if up['proof']['status']!='PROVED_ON_DECLARED_SCOPE':return U('causal.injective-bridge','UPSTREAM_COUNT_NOT_PROVED')
   if len(elig)>up['proof']['detail']['upper']:return U('causal.injective-bridge','ELIGIBLE_RECEIPT_LEDGER_INCONSISTENT')
   return P('causal.injective-bridge',{'upper':up['proof']['detail']['upper'],'role':B['downstream'],'premise':up['proof']})
  if prop in ['BOUNDED_SAFETY','DISTANCE_READOUT']:
   G=R.get('graph')
   if G is None:return U('graph.dual-distance','NO_ADMITTED_FINITE_RELATION')
   d=graph_distance(G)
   if prop=='DISTANCE_READOUT':
    pairs=Counter((d['bad'][s]['distance'],d['unknown'][s]['distance']) for s in d['bad'])
    return P('graph.dual-distance',{'classes':len(pairs),'state_count':len(d['bad']),'readout_not_transition_quotient':True})
   if H is None:return U('graph.dual-distance','REQUIRE_FINITE_HORIZON')
   initial=q.get('initial')
   if not initial or any(x not in d['bad'] for x in initial):return U('graph.dual-distance','INITIAL_SCOPE_MISSING')
   choose=lambda sign:min((d[sign][s] for s in initial if d[sign][s]['distance'] is not None),key=lambda x:x['distance'],default={'distance':None,'word':[]})
   db,du=choose('bad'),choose('unknown')
   detail={'bad':db,'unknown':du,'not_actual_product_witness':True}
   if db['distance'] is not None and db['distance']<=H:return output('graph.dual-distance','MODEL_COUNTEREXAMPLE','BAD_WORD_IN_DECLARED_MODEL',detail)
   if du['distance'] is not None and du['distance']<=H:return U('graph.dual-distance','MODELED_UNKNOWN_OR_MISSING_EDGE',detail)
   return P('graph.dual-distance',detail)
  return U(None,'NO_REGISTERED_RULE')
