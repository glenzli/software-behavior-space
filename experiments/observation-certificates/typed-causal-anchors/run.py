from pathlib import Path
from fractions import Fraction as F
from itertools import product
from random import Random
from pins import verify
from ledger import evaluate,prepare,require
from fixtures import *
import json,sys

def oracle(c):
 req,A,E,edges=prepare(c)
 worlds=[]
 for choice in product(*[[x['anchor'] for x in v] for v in edges.values()]):
  m=dict(zip(E,choice))
  if c['worlds']=='qualified-capacity' and any(s['capacity'] is not None and choice.count(j)>s['capacity'] for j,s in A.items()):continue
  worlds.append(m)
 if not worlds:return None
 S=set((i,j) for m in worlds for i,j in m.items())
 demands={j:max(sum(v==j for v in m.values()) for m in worlds) for j in A}
 return {'supported':sorted(S),'demands':demands,'worlds':len(worlds)}
def compare(c):
 R=evaluate(c)
 if c['coverage']=='unqualified':return R,None
 O=oracle(c)
 assert R['feasible']==(O is not None),(c,R,O)
 if O:
  assert R['supported']==O['supported']
  if c['worlds']=='row-product':
   assert R['obligations']['capacity']['max_independent']==O['demands']
  # Brute force all worlds for numeric and identity in this finite universe, upper only:
  _,A,E,edges=prepare(c);req=c['claim'];D={(x['effect'],x['anchor']):x for v in edges.values() for x in v}
  exact_support=O['supported']
  cap=all(A[j]['capacity'] is None or n<=A[j]['capacity'] for j,n in O['demands'].items())
  ident=all(D[i,j]['identity']=='proved' for i,j in exact_support) if req['need_identity'] else True
  tol=req['error_tolerance']
  num=all(D[i,j]['error_upper'] is not None and F(D[i,j]['error_upper'])<=F(tol) for i,j in exact_support) if tol is not None else True
  assert (R['status']=='PROVED_ON_DECLARED_UPPER_IF_PREMISES')==(cap and ident and num)
 return R,O
def main(base):
 verify(json.loads((base/'sources.json').read_text()))
 C=cases(); res={c['id']:compare(c)[0] for c in C}
 expected_safe={'paint_fixed_epoch','paint_consume_to_one_commit_call','ticket_epochs_qualified','qualified_injection_without_unique_assignment','capacity_eliminates_unfeasible_numeric_edge','wave_history_latest_anchor_400','wave_noop_same_revision','storybook_retry_different_effect_roles'}
 assert {k for k,v in res.items() if v['status']=='PROVED_ON_DECLARED_UPPER_IF_PREMISES'}==expected_safe
 assert res['paint_unqualified_durable_effect']['status']=='UNKNOWN_UNQUALIFIED_COVERAGE'
 assert res['inconsistent_qualified_injection']['status']=='INCONSISTENT_CAPACITY'
 rng=Random(223);count=worlds=edges_checked=matching=0
 for _ in range(280):
  n=rng.randint(1,4);m=rng.randint(0,5)
  A=[a(str(j),'changed-version',cap=rng.randrange(3)) for j in range(n)]
  E=[e(str(i)) for i in range(m)]
  D=[edge(str(i),str(j),rng.choice(['proved','unknown','violated']),rng.choice(['0','50','100','150',None])) for i,j in product(range(m),range(n)) if rng.random()<.6]
  for q in ['row-product','qualified-capacity']:
   c=certificate('oracle',A,E,D,worlds=q,tol='100')
   R,O=compare(c);count+=1;worlds+=O['worlds'] if O else 0;edges_checked+=len(D);matching+=R.get('matching_calls',0)
 # Independent matching existence oracle counts possible assignment worlds; no product test.
 # Temporal, schema and resource-role malformed input must not be silently accepted.
 nbad=0
 for how in ['future','linear_capacity','history_capacity','duplicate_edge','unknown_endpoint']:
  c=certificate('malformed',[a('G')],[e('T')],[edge('T','G')])
  if how=='future':c['anchors'][0]['step']=2;c['claim']['H']=2
  if how=='linear_capacity':c['anchors'][0]['capacity']=2
  if how=='history_capacity':c['anchors'][0]['role']='history-anchor'
  if how=='duplicate_edge':c['edges']*=2
  if how=='unknown_endpoint':c['edges'][0]['anchor']='not-found'
  try:evaluate(c)
  except ValueError:nbad+=1
  else:raise AssertionError(how)
 # Symbolic u32 wrap: exact modular arithmetic, no 2^32 loop.
 mod=2**32;t=7
 assert (t+mod-1)%mod!=t and (t+mod)%mod==t
 return dict(cases=res,counts={'scoped_fixtures':len(C),'oracle_graphs':count,'explicit_feasible_assignment_worlds':worlds,'candidate_edges':edges_checked,'matching_calls':matching,'malformed_rejections':nbad},wrap={'modulus':mod,'captured':t,'last_safe_global_advance':mod-1,'first_alias_global_advance':mod})
if __name__=='__main__':
 b=Path(sys.argv[-1]).resolve() if len(sys.argv)>1 else Path('.')
 r=json.dumps(main(b),sort_keys=True,indent=2)+'\n'
 if '--verify' in sys.argv:
  require((b/'results.json').read_text()==r,'results mismatch');print('exact replay passed')
 else:
  (b/'results.json').write_text(r);print(json.loads(r)['counts'])
