"""Pinned Stage58/59/61 fixed fixture intake; no new provider or source execution."""
from pathlib import Path
import sys,json,hashlib,gzip,copy
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
PINS={
 'experiments/partial-glue/receipts/proof.json':'d25df69bd70c09b71135a869d4923f7730bbfff65353ac77d856abbb6ebcd613',
 'experiments/cpp-qualification/receipts/proof.json':'69c315c0f3ab255c2655096927fd89600737091e0ce343039030adbbaa269bcb',
 'experiments/assessment-method/receipts/zero-clears-even-empty-proof.json':'4d338c78526410fcefd1093041a8a2db9974eac1b6d33b0d9e5583e4abd7c345',
 'experiments/assessment-method/receipts/reader-count-preserved-proof.json':'429d69e46565bba8647031424b51da993fe9846bbdb426fc4b8bbdeddcc93397',
 'experiments/assessment-method/receipts/publish-open-proof.json':'c4abc085c2200561fb5f7a80904009045dcc82c72391ec96c747c4dca3fba82c',
 'experiments/state-erasure/archive/graph.json.gz':'d10309fcca12ebecf65db30bd345d13697392f73d879095e7155129cb57bd78b',
 'src/horizon_rank/rank.py':'ac9724f29e215466d7d147fed281e2bf3741109ff8b7a2f83460a2bb9efc29b5',
 'src/environment/check.py':'af96d6885bd8fb733e91ff308e52382a91e17cc67e5788b4ce2170a98d3d4001',
 'src/feedback/runtime.py':'6ebf85f70c3b16df2cd40b2a7059ba7c05a412b85ea19e7a4a03efc00a9a4d27',
 'src/feedback/monitor.py':'ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4',
 'src/obligation/machine.py':'509cb547ca5281ca3bda3315533ccd0f3929f9365d9c0ca85541ab1092a855e8',
 'src/assessment/method_roster.py':'d3ce16cd044ff9b50516d52f729226f12c47667d2ad163c3924954b72d06e83a',
 'src/partial_glue/__init__.py':'672727a1f88acb86deb9759b0903807dfbbd5cd0e942f6a37a744fe5cfd3315e',
 'src/partial_glue/certificate.py':'fe0cdba70339cd5988c68d9674a9b10bf4e67bd35524851e3d0c401de26f32aa',
 'scripts/partial_glue.py':'f4073c2a99e96907613a2eca4a71841973e6681a6904f13458b4f56e412c9dbf',
 'experiments/observation-certificates/python-vertical-slice/theory/SHA256SUMS':'6afa7934b6605b31c57475669bf39153e47744c1aa57ebc684dee7bfaa6df0a5',
 'experiments/observation-certificates/python-vertical-slice/theory/pins.py':'2e077edcbf8d9f2302e3fd37b42ab627edd121bad3a90d115836135722be3372',
 'experiments/observation-certificates/python-vertical-slice/theory/registry.py':'a01f0362c9982648b9cdef99b13090606eab0af6f7d42c87f8ebb2404cdde741'}
sha=lambda b:hashlib.sha256(b).hexdigest()
def need(x,r):
 if not x:raise ValueError(r)
def load():
 d={}
 for p in PINS:
  f=ROOT/p;need(f.is_file() and f.stat().st_size<=8388608,'FIXTURE_ARCHIVE_LIMIT');d[p]=f.read_bytes()
 for p,b in d.items():need(sha(b)==PINS[p],'PIN_DRIFT:'+p)
 return d
from src.feedback.runtime import canonical,digest
from src.feedback.monitor import evaluate,validate
from src.assessment import method_roster
from src.partial_glue import certificate as glue
R='experiments/assessment-method/receipts/'
F='experiments/partial-glue/receipts/proof.json'
CPP='experiments/cpp-qualification/receipts/proof.json'
CLEAR=['and',['eq',['read','outcome','journal',1,'access'],['lit','WRITE']],
 ['eq',['read','outcome','journal',1,'operation'],['lit','vector clear']]]
N=['read','before','readerCount'];N2=['read','afterPrefix','readerCount']
B=['read','before','retiredNonempty'];B2=['read','afterPrefix','retiredNonempty']
ENDPOINT_FORBIDDEN=['not',['and',['eq',N,N2],
 ['not',['and',['eq',N,['lit',0]],['eq',B2,['lit',True]]]],
 ['not',['and',['ne',N,['lit',0]],['ne',B,B2]]],
 ['eq',['read','outcome','value'],['not',B2]]]]
REQUESTS=[
    ('fresh-at-most-zero-clear',0,0),
    ('fresh-at-most-one-clear',0,1),
    ('post-release-at-most-three-clear',74,3),
    ('one-reader-retired-at-most-one-clear',25,1),
    ('fresh-endpoint-invariant',0,None),
    ('post-release-endpoint-invariant',74,None),
    ('one-reader-retired-endpoint-invariant',25,None),
]
# All monitor residual counters start at declared segment entry, not prior epoch history.
def context():
 D=load()
 for f in [CLEAR,ENDPOINT_FORBIDDEN]:validate(f)
 gcert=json.loads(D[F]);gc=glue.check(gcert)
 need(gc['checked'] and gc['newActualRows']==0 and gc['counts']['collectFibres']==252 and gc['positive']['afterLeftState']==74,'GLUE_SCOPE')
 cpp=json.loads(D[CPP]);source=cpp['relations'][0]['relation']
 need(source['composition']=='NOT_QUALIFIED' and source['scope']['clockKind']=='SERIAL_METHOD_COMPLETION' and
  source['qualificationRef']==gcert['qualificationRef'],'SOURCE_LINEAGE')
 proofs={name:json.loads(D[R+name+'-proof.json']) for name in ('zero-clears-even-empty','reader-count-preserved','publish-open')}
 statuses={}
 for name,p in proofs.items():
  q=p['nativeProof'];r=q['roster']
  need(q['providerReceiptSeal']==cpp['seal'] and r['composition']=='NOT_QUALIFIED' and
   r['clock']=='SERIAL_METHOD_COMPLETION' and p['actualRuntime']=='UNKNOWN' and p['mayPromoteLive'] is False,'METHOD_LINEAGE')
  v=method_roster.assess(q['request']['requirement'],r)
  need(v['primaryStatus']==p['nativeReport']['primaryStatus'] and v['multiInvocationHorizon']=='NOT_QUALIFIED','METHOD_BASELINE')
  statuses[name]=v['primaryStatus']
 need(statuses=={'zero-clears-even-empty':'SAT','reader-count-preserved':'SAT','publish-open':'UNKNOWN'},'METHOD_BASELINE_STATUS')
 roster=proofs['zero-clears-even-empty']['nativeProof']['roster'];cells={(q['before']['readerCount'],q['before']['retiredNonempty']):q for q in roster['rows']}
 need(len(cells)==6 and canonical(roster)==canonical(proofs['reader-count-preserved']['nativeProof']['roster']),'METHOD_ROSTER')
 raw={(q['before']['readerCount'],q['before']['retiredNonempty']):q for q in source['rows']}
 for p,q in cells.items():
  a=raw[p];need(all(a[k]==q[k] for k in ('before','after','params','outcome','journal','pointRef','relationRef','sourceRef','qualificationRef','scopeRef','branch','actionRef','actorRef')) and
    q['status']=='EXACT_CONDITIONAL_COMPLETION' and q['completedClock']==1 and q['effectEvidenceClass']=='SOURCE_CONDITIONAL_ORDERED_PROJECTED_EFFECTS_NOT_HISTORICAL_OBSERVATION','ROW_CORRESPONDENCE')
 graph=json.loads(gzip.decompress(D['experiments/state-erasure/archive/graph.json.gz']))
 need(sha(gzip.decompress(D['experiments/state-erasure/archive/graph.json.gz']))==gcert['graphSHA'],'GRAPH_SCOPE')
 states=graph['full']['states'];rows=graph['full']['rows'];initial=graph['full']['initial']
 def init(i):
  j=initial
  for a in graph['paths'][i]:j=rows[j]['edges'][a]['to']
  need(j==i,'INIT_PATH')
  if i==74:
   need(graph['paths'][i]==gcert['positive']['path'][:-1] and gcert['positive']['afterLeftState']==i,'INIT_GLUE')
  return {'fullState':i,'declaredFixtureInitializationPath':graph['paths'][i],
    'authority':'STAGE38_FIXED_MODEL_REACHABLE_INITIALIZATION_NOT_CURRENT_SOURCE_CHAIN',
    'entryCounter':0,'counterScope':'FROM_DECLARED_MONITOR_SEGMENT_ENTRY_NOT_ENTIRE_OWNER_EPOCH'}
 def step(i):
  s=states[i];p=(s['readers'],bool(s['retired']));cell=cells[p]
  t=rows[i]['edges']['collect']['to'];after=states[t];expected=copy.deepcopy(s)
  if s['readers']==0:expected['retired']=[]
  need(after==expected and cell['after']=={'readerCount':after['readers'],'retiredNonempty':bool(after['retired'])} and
    cell['outcome']['value']==rows[i]['edges']['collect']['out'] and rows[t]['edges']['collect']['to']==t,'FIXTURE_LIFT_FRAME_FIXED_POINT')
  env={'before':cell['before'],'params':cell['params'],'afterPrefix':cell['after'],'outcome':{**cell['outcome'],'journal':cell['journal']}}
  isclear,err=evaluate(CLEAR,env);bad,err2=evaluate(ENDPOINT_FORBIDDEN,env)
  need(err is None and err2 is None and type(isclear) is bool and type(bad) is bool,'MONITOR_READ_GAP')
  # Count the projected source operation, not a physical write or destructor.
  effect=[e for e in cell['journal'] if e['access']=='WRITE' and e['operation']=='vector clear']
  need(len(effect)==int(isclear)==int(s['readers']==0) and not bad,'MONITOR_SOURCE_CLASS')
  return {'from':i,'to':t,'projectionBefore':cell['before'],'projectionAfter':cell['after'],'outcome':cell['outcome'],
     'qualRowRef':cell['relationRef'],'pointRef':cell['pointRef'],'journalRef':cell['journalRef'],'deltaClear':len(effect),
     'clearAnchor':effect[0]['anchor'] if effect else None,'endpointForbidden':bad,'completedClock':1,
     'effectEvidenceClass':cell['effectEvidenceClass']}
 return gcert,source,proofs,statuses,init,step,graph
