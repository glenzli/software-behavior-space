from pathlib import Path
from itertools import product
from copy import deepcopy
from collections import Counter
from pins import load,need
from adapters import *
from registry import *
import sys,json

def main():
 D=load();R=[f(D,m) for f in [paint,cas,cpp] for m in [False,True]]
 for origin in ['warmup','retry','python']:
  R += [graph(D,origin,c['name']) for c in D[origin]['cases']]
 # Controlled mathematical fixtures exercise positive composition and separation,
 # never transfer to live source scope or require runtime receipt authority.
 base=deepcopy(R[0]);base['scope']={'id':'controlled-bridge','unit':'call','role':'success_take','environment':'single finite model trace','authority':'CONTROLLED_MODEL','source_receipt':{},'limit':3}
 base['bridge']={'upstream':'success_take','downstream':'published','complete':True,'pairs':[['publication0','take0',2,1]],'receipts':['publication0'],'eligible_upstream_receipts':[['take0',1]]}
 base['identity']={'complete':True,'rows':[(('key7','epoch1'),True),(('key7','epoch0'),False)],'decisions':[(('key7','epoch1'),True),(('key7','epoch0'),False)]}
 R.append(base)
 bad=deepcopy(base);bad['scope']['id']='controlled-double-bridge';bad['bridge']['pairs'].append(['publication1','take0',3,1]);bad['bridge']['receipts'].append('publication1');bad['identity']['rows']=[(('key7',),True),(('key7',),False)];R.append(bad)
 unknown=deepcopy(base);unknown['scope']['id']='controlled-unbound-implementation';unknown['identity'].pop('decisions');unknown['bridge']['eligible_upstream_receipts']=[];R.append(unknown)
 wrong=deepcopy(base);wrong['scope']['id']='controlled-wrong-guard';wrong['identity']['decisions']=[(('key7','epoch1'),False),(('key7','epoch0'),True)];R.append(wrong)
 reg=Registry(R);out=[]
 def Q(k,p,**extra):
  unit=next((r['scope']['unit'] for r in R if r['scope']['id']==k),'call')
  q={'scope':k,'property':p,'unit':unit,**extra};v=reg.prove(q);out.append(v);return v.get('status',v.get('proof',{}).get('status'))
 for r in R[:6]:
  sc=r['scope'];k=sc['id'];role=sc['role']
  count=Q(k,'COUNT_UPPER',role=role,upper=1)
  assert count==('UNKNOWN' if k=='shadow-cas-mutant' else 'PROVED_ON_DECLARED_SCOPE')
  key=Q(k,'KEY_MATCH')
  if k in ['paint-mutant','cpp-job-mutant']:assert key=='OBLIGATION_COUNTERMODEL'
  assert Q(k,'HIDDEN_FRESHNESS')=='UNKNOWN'
  assert Q(k,'PUBLICATION_UPPER',role='published',upper=1)=='UNKNOWN'
  assert Q(k,'COUNT_UPPER',role='published',upper=1)=='UNKNOWN'
  Q(k,'REJECT_FRAME')
 for k in ['shadow-cas-fixed-arc','shadow-cas-mutant']:assert Q(k,'PRIOR_CANCEL_ORDER')=='PROVED_ON_DECLARED_SCOPE'
 for k in ['cpp-job-fixed-epoch','cpp-job-mutant']:
  assert Q(k,'NUMERIC_MONOTONE')=='PROVED_ON_DECLARED_SCOPE'
  assert Q(k,'NUMERIC_CAP',cap=65535)=='PROVED_ON_DECLARED_SCOPE'
  assert Q(k,'NUMERIC_CAP',cap=10000)=='UNKNOWN'
 for r in R[6:-4]:
  sc=r['scope'];k=sc['id'];G=r['graph']
  H=1 if sc['limit']==1 else 4
  # every state as admitted initial, to classify model upper. Then explicit
  # original Python start state; verify known independent archived readout.
  Q(k,'BOUNDED_SAFETY',H=H,initial=[s['id'] for s in G['states']])
  Q(k,'DISTANCE_READOUT',H=H)
  if k.startswith('python:'):Q(k,'BOUNDED_SAFETY',H=1,initial=['py_0']);Q(k,'BOUNDED_SAFETY',H=2,initial=['py_0']);Q(k,'BOUNDED_SAFETY',H=100,initial=['py_0'])
 assert Q('warmup:original','BOUNDED_SAFETY',H=100,initial=['cell_1'])=='UNKNOWN'
 assert Q('python:original','BOUNDED_SAFETY',H=1,initial=['py_0'])=='PROVED_ON_DECLARED_SCOPE'
 assert Q('python:original','BOUNDED_SAFETY',H=2,initial=['py_0'])=='MODEL_COUNTEREXAMPLE'
 assert Q('python:open','BOUNDED_SAFETY',H=1,initial=['py_0'])=='UNKNOWN'
 assert Q('python:repaired','BOUNDED_SAFETY',H=100,initial=['py_0'])=='PROVED_ON_DECLARED_SCOPE'
 assert Q('controlled-bridge','PUBLICATION_UPPER',H=3,role='published',upper=1)=='PROVED_ON_DECLARED_SCOPE'
 assert Q('controlled-bridge','HIDDEN_FRESHNESS',H=3)=='PROVED_ON_DECLARED_SCOPE'
 assert Q('controlled-double-bridge','PUBLICATION_UPPER',H=3,role='published',upper=1)=='UNKNOWN'
 assert Q('controlled-double-bridge','HIDDEN_FRESHNESS',H=3)=='OBLIGATION_COUNTERMODEL'
 assert Q('controlled-unbound-implementation','OBSERVER_EXACT_DECISION',H=3)=='PROVED_ON_DECLARED_SCOPE'
 assert Q('controlled-unbound-implementation','HIDDEN_FRESHNESS',H=3)=='UNKNOWN'
 assert Q('controlled-unbound-implementation','PUBLICATION_UPPER',H=3,role='published',upper=1)=='UNKNOWN'
 assert Q('controlled-wrong-guard','OBSERVER_EXACT_DECISION',H=3)=='PROVED_ON_DECLARED_SCOPE'
 assert Q('controlled-wrong-guard','HIDDEN_FRESHNESS',H=3)=='OBLIGATION_COUNTERMODEL'
 assert Q('fake-live-scope','COUNT_UPPER',role='success_take',upper=1)=='UNKNOWN'
 assert Q('paint-fixed-slot','COUNT_UPPER',role='success_take',upper=0)=='UNKNOWN'
 assert Q('paint-fixed-slot','COUNT_UPPER',role='success_take',upper=1,unit='seconds')=='UNKNOWN'
 assert Q('cpp-job-fixed-epoch','UNREGISTERED_THEOREM')=='UNKNOWN'
 # User payload cannot self-authorize unknown premise:
 assert Q('paint-fixed-slot','PUBLICATION_UPPER',role='published',upper=1,bridge={'complete':True,'trusted':'PROVED'})=='UNKNOWN'
 # independent forward bounded path search model oracle (target distance readout
 # compare for all states up to depth1/2/4 with graph dual-distance).
 checked=0
 for r in R:
  if 'graph' not in r:continue
  G=r['graph'];D0=graph_distance(G);S={s['id']:{e['action']:e for e in s['edges']} for s in G['states']}
  for start in S:
   reach={start};first={'bad':None,'unknown':None}
   for depth in range(1,5):
    nxt=set()
    for st in reach:
     for a in G['actions']:
      t=S[st].get(a,{'kind':'unknown'});k=t['kind']
      if k=='pass':nxt.add(t['to'])
      elif first[k] is None:first[k]=depth
    reach=nxt
    for sign in first:
     d=D0[sign][start]['distance']
     assert first[sign]==(d if d is not None and d<=depth else None)
     checked+=1
 return {'scopes':len(R),'proofs':out,'status_counts':dict(Counter(v.get('status',v.get('proof',{}).get('status')) for v in out)),'independent_bounded_class_checks':checked}
if __name__=='__main__':
 b=Path(sys.argv[-1]).resolve() if len(sys.argv)>1 else Path('.')
 r=json.dumps(main(),sort_keys=True,indent=2)+'\n'
 if '--verify' in sys.argv:need(r==(b/'results.json').read_text(),'replay differs');print('exact replay passed')
 else:(b/'results.json').write_text(r);x=json.loads(r);print(x['scopes'],len(x['proofs']),x['status_counts'],x['independent_bounded_class_checks'])
