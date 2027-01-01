import sys,json,random
from pathlib import Path
from itertools import product,combinations
from functools import lru_cache
from pins import verify,need
from refinement import *
from fixtures import *
def all_worlds(c):
 R=c['rows'];A=c['anchors'];out=[]
 for v in product(*R.values()):
  w=dict(zip(R,v))
  if c['mode']=='qualified-capacity' and any(A[a]['cap'] is not None and v.count(a)>A[a]['cap'] for a in A):continue
  out.append(w)
 return out
def exhaustive(c,truth,objective,worlds):
 if truth not in worlds:return ('INCONSISTENT_CAPTURE',None)
 if objective=='safe' and duplicate(c,truth):return ('CAPTURED_MODEL_ALREADY_BAD',None)
 P=list(c['probes']);best=None
 for mask in range(1<<len(P)):
  S=[p for i,p in enumerate(P) if mask>>i&1]
  D=[w for w in worlds if all(value(c,p,w)==value(c,p,truth) for p in S)]
  if objective=='safe':good=not any(duplicate(c,w) for w in D)
  else:good=all(w==truth for w in D)
  if good:
   k=(sum(c['probes'][p]['cost'] for p in S),tuple(sorted(S)))
   if best is None or k<best:best=k
 return ('CERTIFIED_MODEL',best) if best is not None else ('INDISTINGUISHABLE_COUNTERMODEL',None)
def compare(c,worlds):
 out={}
 for o in ['safe','full']:
  r=certificate(c,c['truth'],o);status,best=exhaustive(c,c['truth'],o,worlds)
  assert r['status']==status,(c,o,r,status)
  if best:
   assert (r['cost'],tuple(r['support']))==best,(c,o,r,best)
  out[o]=r
 return out
def minimax(c,worlds):
 # Oracle only: determine duplicate OR nonduplicate in a finite exact declared
 # domain, before knowing probe responses; no general strategy optimum claim.
 if not worlds:return None
 P=list(c['probes'])
 M=[bool(duplicate(c,w)) for w in worlds]
 Q=[[value(c,p,w) for w in worlds] for p in P]
 @lru_cache(None)
 def go(K,left):
  if len({M[i] for i in K})==1:return 0
  best=None
  for j in left:
   bins={}
   for i in K:bins.setdefault(Q[j][i],[]).append(i)
   if len(bins)==1:continue
   vals=[go(tuple(v),tuple(q for q in left if q!=j)) for v in bins.values()]
   if all(x is not None for x in vals):
    z=c['probes'][P[j]]['cost']+max(vals);best=z if best is None else min(best,z)
  return best
 r=go(tuple(range(len(worlds))),tuple(range(len(P))))
 return {'worst_case_decision_cost':r,'node_states':go.cache_info().currsize}
def main(base):
 verify(json.loads((base/'sources.json').read_text()))
 R={}
 for c in cases():
  W=all_worlds(c);R[c['name']]={'worlds':len(W),'certificates':compare(c,W),'adaptive':minimax(c,W)}
 assert R['coarse_key_enough']['certificates']['safe']['cost']==1
 assert R['coarse_key_enough']['certificates']['full']['cost']==4
 assert R['background_probe_breaks_residual_matching']['certificates']['safe']['support']==['background:key']
 assert R['individual_edges_not_jointly_feasible']['certificates']['safe']['cost']==0
 assert R['row_product_loses_capacity_correlation']['certificates']['safe']['status']=='INDISTINGUISHABLE_COUNTERMODEL'
 assert R['fixed_arc_alleged_double_success']['certificates']['safe']['status']=='INCONSISTENT_CAPTURE'
 random.seed(24);tests=0;worlds_n=0;iterations=0;nodes=0
 for i in range(125):
  n=random.randint(2,4);m=random.randint(2,4)
  A={str(j):{'cap':random.randint(1,2),'attrs':{'key':str(j%2),'epoch':str(j),'bit':str(j//2)}} for j in range(n)}
  rows={str(j):[a for a in A if random.random()<.7] or [random.choice(list(A))] for j in range(m)}
  P={e+':'+f:{'event':e,'field':f,'cost':random.randint(1,3)} for e in rows for f in ['key','epoch','bit'] if random.random()<.6}
  for mode in ['row-product','qualified-capacity']:
   C={'name':'small','anchors':A,'rows':rows,'target':list(rows)[:random.randint(2,m)],'probes':P,'mode':mode,'group':'key'}
   W=all_worlds(C)
   if not W:continue
   pool=[w for w in W if not duplicate(C,w)] or W
   C['truth']=random.choice(pool)
   r=compare(C,W)
   worlds_n+=len(W);tests+=2
   for q in r.values():iterations+=len(q.get('trace',[]));nodes+=q.get('search_nodes',0)
 # Missing downstream bridge: all claim-side probe responses identical, yet
 # different publication count. Not actual source paths.
 W=[{'grant':'arc1','terminal':'Completed','published':1},{'grant':'arc1','terminal':'Completed','published':2}]
 same=all(W[0][k]==W[1][k] for k in ['grant','terminal'])
 assert same and W[0]['published']<=1<W[1]['published']
 return {'fixtures':R,'oracle':{'objectives':tests,'enumerated_worlds':worlds_n,'countermodel_clauses':iterations,'hitting_set_nodes':nodes},'missing_bridge':W}
if __name__=='__main__':
 b=Path(sys.argv[-1]).resolve() if len(sys.argv)>1 else Path('.')
 out=json.dumps(main(b),sort_keys=True,indent=2)+'\n'
 if '--verify' in sys.argv:need(out==(b/'results.json').read_text(),'replay differs');print('exact replay passed')
 else:(b/'results.json').write_text(out);print(json.loads(out)['oracle'])
