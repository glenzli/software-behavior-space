from pathlib import Path
from collections import Counter
from matrix import Evaluation
from pins import need
from readiness import dispatcher,python as python_readiness
import sys,json
def main(base):
 cfg=json.loads((base/'requirements.json').read_text());E=Evaluation();rows={}
 Q={}
 for req in cfg['requests']:
  q={k:v for k,v in req.items() if k not in ['id','group']}
  k=E.scope(cfg['scopeAliases'][req['group']]);q['scopeRef']=k;q['sourceReceipt']=E.source(k)
  if q.get('initial')=='ALL_GRAPH_STATES':
   r=E.profiles[E.binding[k]['profile']];q['initial']=[x['id'] for x in r['graph']['states']]
  Q[req['id']]=q;rows[req['id']]=E.evaluate(q)
 must={'local-page-held':'PROVED_CONDITIONAL','local-page-progress':'UNKNOWN','local-slot-held':'UNKNOWN','paint-count':'PROVED_CONDITIONAL','paint-key':'PROVED_CONDITIONAL',
       'paint-global-freshness':'UNKNOWN','paint-publish-count':'UNKNOWN','cas-count':'PROVED_CONDITIONAL','cas-prior-cancel':'PROVED_CONDITIONAL','cas-publish':'UNKNOWN','cas-global-freshness':'UNKNOWN',
       'cpp-job-consume':'PROVED_CONDITIONAL','cpp-monotone':'PROVED_CONDITIONAL','cpp-type-cap':'PROVED_CONDITIONAL','cpp-guessed-cap':'UNKNOWN','cpp-cross-reset':'UNKNOWN',
       'warmup-one':'PROVED_IN_DECLARED_MODEL','warmup-extrapolation':'UNKNOWN','retry-closed':'MODEL_COUNTEREXAMPLE','retry-open':'MODEL_COUNTEREXAMPLE','python-H0':'PROVED_IN_DECLARED_MODEL','python-H1':'PROVED_IN_DECLARED_MODEL','python-H2':'MODEL_COUNTEREXAMPLE','python-open-H1':'UNKNOWN','python-open-H2':'MODEL_COUNTEREXAMPLE'}
 assert {i:x['status'] for i,x in rows.items()}==must
 assert rows['python-H2']['safe_horizon']['maximum_certified_prefix']==1
 assert rows['python-open-H1']['safe_horizon']['maximum_certified_prefix']==0
 assert rows['python-open-H1']['probe']['need']=='TARGETED_UNKNOWN_EDGE_QUALIFICATION'
 assert rows['python-open-H2']['safe_horizon']['unknown']['distance']==1
 assert rows['warmup-one']['safe_horizon']['maximum_certified_prefix']==1
 # negative matrix-boundary controls: don't reimplement driver graph checker,
 # exercise independent selection/admission of query/receipt combinations.
 neg={}
 def N(name,q,why,obj=E):
  a=obj.evaluate(q);assert a['status']=='UNKNOWN' and a['coverage_gap']==why,(name,a)
  neg[name]=a['coverage_gap']
 count=Q['paint-count'];k=count['scopeRef']
 probe=next(n['id'] for n in E.group_nodes(k) if n['kind']=='PROBE')
 N('probe_as_source',{**count,'sourceReceipt':probe},'WRONG_RECEIPT_KIND')
 N('wrong_receipt_scope',{**count,'sourceReceipt':Q['cas-count']['sourceReceipt']},'SCOPE_OR_SOURCE_MISMATCH')
 N('missing_scope',{**count,'scopeRef':'unknown'},'SOURCE_SCOPE_MISSING')
 N('wrong_time_unit',{**count,'unit':'seconds'},'HORIZON_UNIT_MISMATCH')
 N('wrong_monitor',{**Q['python-H1'],'monitor':'/not-this-monitor'},'MONITOR_MISMATCH_RECOMPILE_REQUIRED')
 q=dict(Q['python-H1']);q.pop('monitor');N('unbound_monitor',q,'INDEPENDENT_MONITOR_REQUIRED')
 N('asserted_bridge_payload',{**Q['paint-publish-count'],'knownProof':True,'bridge':{'complete':True}},'DOWNSTREAM_RECEIPT_BRIDGE_OPEN')
 N('unrecognized_property',{**count,'property':'GLOBAL_ONE_SHOT'},'NO_REGISTERED_RULE')
 # scope invalidation: compare pure dependency closure to driver independent prior
 # artifact-change expectations; then verify all evaluations affected/other groups.
 inv={}
 for art,key in [('paint-source','paintSource'),('retry-monitor','retryMonitor'),('obligations','paintProperty')]:
  # Driver's property/monitor controls refer to selected node changes rather than
  # entire shared property source artifact, so direct source test only for matching
  # granularity. Separate targeted retire-node control below.
  if art!='paint-source':continue
  X=Evaluation();dead=X.retire(art)
  want={a['id'] for a in X.D['summary']['invalidation'][key]}
  assert dead==want,(dead,want)
  N('source_drift_paint_count',Q['paint-count'],'SOURCE_RETIRED_OR_UNKNOWN',X)
  N('source_drift_paint_key',Q['paint-key'],'SOURCE_RETIRED_OR_UNKNOWN',X)
  # same historical source bytes remain available (no actual writes). Prior
  # retired scope must still fail, no implicit revive.
  N('restored_bytes_same_old_receipt',Q['paint-count'],'SOURCE_RETIRED_OR_UNKNOWN',X)
  assert X.evaluate(Q['cas-count'])['status']=='PROVED_CONDITIONAL'
  inv[art]={'retired':len(dead),'driver_exact_set':True,'other_arc_count_unaffected':True,'restore_revival':False}
 # Monitor/obligation-specific node retirement, independent of entire artifact
 # containing multiple properties. Only descendants affected.
 X=Evaluation();start=next(n['id'] for n in X.group_nodes(Q['retry-closed']['scopeRef']) if n['kind']=='OBLIGATION')
 D={start}
 while True:
  z=D|{n['id'] for n in X.N.values() if set(n['requires'])&D}
  if z==D:break
  D=z
 X.retired|=D
 assert D=={a['id'] for a in X.D['summary']['invalidation']['retryMonitor']}
 N('retry_monitor_changed',Q['retry-closed'],'SEMANTIC_RETIRED',X)
 assert X.evaluate(Q['python-H1'])['status']=='PROVED_IN_DECLARED_MODEL'
 inv['retry-monitor']={'retired':len(D),'driver_exact_set':True,'independent_python_unaffected':True}
 X=Evaluation();start=next(n['id'] for n in X.group_nodes(Q['paint-count']['scopeRef']) if n['kind']=='OBLIGATION')
 D={start}
 while True:
  z=D|{n['id'] for n in X.N.values() if set(n['requires'])&D}
  if z==D:break
  D=z
 X.retired|=D
 assert D=={a['id'] for a in X.D['summary']['invalidation']['paintProperty']}
 N('paint_property_changed',Q['paint-count'],'DEPENDENCY_RETIRED',X)
 assert X.evaluate(Q['paint-key'])['status']=='PROVED_CONDITIONAL'
 inv['paint-property']={'retired':len(D),'driver_exact_set':True,'independent_key_obligation_unaffected':True}
 S1=dispatcher();S2=python_readiness()
 comparisons=[]
 for case,local,obs in [
  ('paint-original','paint-count','fixed-epoch-linear-consumption'),('paint-original','paint-key','current-numeric-ticket-admission'),
  ('paint-original','paint-global-freshness','hidden-cross-epoch-identity'),('paint-original','paint-publish-count','downstream-external-effect'),
  ('cas-original','cas-count','fixed-epoch-linear-consumption'),('cas-original','cas-prior-cancel','prior-cancellation-no-completed-claim'),
  ('cas-original','cas-global-freshness','hidden-cross-epoch-identity'),('cas-original','cas-publish','downstream-external-effect'),
  ('cpp-original','cpp-job-consume','fixed-epoch-linear-consumption'),('cpp-original','cpp-monotone','accepted-progress-sticky'),
  ('cpp-original','cpp-cross-reset','hidden-cross-epoch-identity')]:
  a=rows[local]['status'];b=S1['cases'][case][obs];assert a==b
  comparisons.append({'matrix':local,'dispatcher':case+'/'+obs,'status':a,'not_authority_transfer':True})
 return {'readiness_sidecar':{'dispatcher':S1,'python_adapter':S2,'status_crosschecks':comparisons},'matrix':rows,'counts':dict(Counter(x['status'] for x in rows.values())),'negativeControls':neg,'invalidation':inv,'receipt_nodes':len(E.N),'scopes':len(E.S),'registry_bindings':len(E.binding)}
if __name__=='__main__':
 b=Path(sys.argv[-1]).resolve() if len(sys.argv)>1 else Path('.')
 out=json.dumps(main(b),sort_keys=True,indent=2)+'\n'
 if '--verify' in sys.argv:need((b/'results.json').read_text()==out,'matrix replay differs');print('byte exact replay passed')
 else:(b/'results.json').write_text(out);r=json.loads(out);print(r['counts'],len(r['negativeControls']),r['invalidation'])
