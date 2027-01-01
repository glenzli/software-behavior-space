"""Requirement-driven proof support, only finite declared assignment envelopes."""
from itertools import combinations,product
from pins import old
import importlib.util
spec=importlib.util.spec_from_file_location('prior_ledger',old()/'ledger.py')
L=importlib.util.module_from_spec(spec);spec.loader.exec_module(L)
def valid(c):
 A=c['anchors'];R=c['rows'];P=c['probes']
 assert c['mode'] in ['row-product','qualified-capacity']
 assert all(set(v)<=set(A) and v for v in R.values())
 assert set(c['target'])<=set(R)
 assert all(c['group'] in x['attrs'] for x in A.values())
 assert all(p['event'] in R and p['cost']>0 and all(p['field'] in A[a]['attrs'] for a in R[p['event']]) for p in P.values())
def value(c,p,w):
 v=c['probes'][p];return c['anchors'][w[v['event']]]['attrs'][v['field']]
def refine(c,R,truth,S):
 out={e:list(v) for e,v in R.items()}
 for p in S:
  q=c['probes'][p];v=value(c,p,truth)
  e=q['event'];f=q['field'];out[e]=[a for a in out[e] if c['anchors'][a]['attrs'][f]==v]
 return out
def solve(c,R,forced=None):
 forced=forced or {}
 if any(e not in R or a not in R[e] for e,a in forced.items()) or any(not v for v in R.values()):return None
 if c['mode']=='row-product':return {e:forced.get(e,v[0]) for e,v in R.items()}
 A={a:{'capacity':s['cap']} for a,s in c['anchors'].items()}
 for a in forced.values():
  if A[a]['capacity'] is not None:
   A[a]['capacity']-=1
   if A[a]['capacity']<0:return None
 E=[e for e in R if e not in forced];edges={e:[{'anchor':a} for a in R[e]] for e in E}
 m=L.maximum_matching(A,E,edges)
 return None if m is None else {**forced,**m}
def duplicate(c,w):
 g=c['group'];K=c['anchors'];return any(K[w[e]]['attrs'][g]==K[w[f]]['attrs'][g] for e,f in combinations(c['target'],2))
def bad(c,R,truth,objective):
 # "Duplicate" means target effects share semantic claim group, even if distinct
 # physical grant IDs. Capacity constraints apply to *all* effect rows.
 if objective=='full':
  for e,vs in R.items():
   for a in vs:
    if a!=truth[e] and (w:=solve(c,R,{e:a})) is not None:return w
  return None
 K=c['anchors'];g=c['group']
 for e,f in combinations(c['target'],2):
  for a,b in product(R[e],R[f]):
   if K[a]['attrs'][g]==K[b]['attrs'][g] and (w:=solve(c,R,{e:a,f:b})) is not None:return w
 return None
def minimum_hit(c,clauses):
 P=c['probes'];best=None;nodes=0
 def cost(S):return sum(P[p]['cost'] for p in S)
 def visit(S):
  nonlocal best,nodes;nodes+=1
  C=cost(S)
  if best is not None and C>best[0]:return
  rest=[h for h in clauses if not h&S]
  if not rest:
   k=(C,tuple(sorted(S)))
   if best is None or k<best:best=k
   return
  if best is not None and C>=best[0]:return
  H=min(rest,key=lambda h:(len(h),tuple(sorted(h))))
  for q in sorted(H,key=lambda p:(P[p]['cost'],p)):
   visit(S|{q})
 if any(not h for h in clauses):return None,nodes
 visit(set());return best,nodes
def certificate(c,truth,objective='safe'):
 valid(c)
 if solve(c,c['rows'],truth)!=truth:return {'status':'INCONSISTENT_CAPTURE'}
 if objective=='safe' and duplicate(c,truth):return {'status':'CAPTURED_MODEL_ALREADY_BAD'}
 clauses=[];trace=[];nodes=0
 while True:
  best,n=minimum_hit(c,clauses);nodes+=n
  assert best is not None
  cost,S=best;R=refine(c,c['rows'],truth,S)
  w=bad(c,R,truth,objective)
  if w is None:return {'status':'CERTIFIED_MODEL','cost':cost,'support':list(S),'remaining_rows':R,'clauses':[sorted(h) for h in clauses],'trace':trace,'search_nodes':nodes}
  H={p for p in c['probes'] if value(c,p,w)!=value(c,p,truth)}
  assert H.isdisjoint(S)
  trace.append({'candidate':list(S),'countermodel':w,'exclusion_clause':sorted(H)})
  if not H:return {'status':'INDISTINGUISHABLE_COUNTERMODEL','countermodel':w,'trace':trace,'search_nodes':nodes}
  assert H not in clauses
  clauses.append(H)
