"""Practical requirement→source CLI→qualified relation→monitor→theory→probe.
No product calls; selected direct isolated CPython probes with exact stubs."""
import pathlib,json,hashlib,subprocess,sys,copy
D=pathlib.Path(__file__).parent;P=D/'py';T=D/'theory'
sys.path.insert(0,str(P))
from adapter import canonical,digest,sha
from fixtures import native
sys.path.insert(0,str(T))
from registry import Registry
REQSHA='cc655d8365063014c3e2abc4f1e209dee48552ce20c1d235f7b9f24fd2d5f446'
def check_manifest(folder,name,expected,files=None):
 p=folder/name;assert sha(p.read_bytes())==expected
 for line in p.read_text().splitlines():
  h,f=line.split();q=folder/f
  if files is None or f in files:assert sha(q.read_bytes())==h,f
check_manifest(P,'MANIFEST.sha256','eb00f2bebec86db3b9a2b9f5f96bbf9d0a31a31ffbb85a3cc48250a7eee79610')
check_manifest(T,'SHA256SUMS','6afa7934b6605b31c57475669bf39153e47744c1aa57ebc684dee7bfaa6df0a5',['registry.py','pins.py','REGISTRY.json'])
check_manifest(D/'driver','MANIFEST.sha256','2f7498d18ebd16085847bb7fd6563b9afc627981f0e8ee4c2cf01637778ec2d8',['compatibility.mjs'])
assert sha((D/'requirements.json').read_bytes())==REQSHA
requirements=json.loads((D/'requirements.json').read_text());adapter=json.loads((P/'adapter-results.json').read_text());cases={c['name']:c for c in adapter['cases']}
assert requirements['format']=='sbs.requirement-batch/1';R=pathlib.Path.home()/'lab/infer-runtime'
original={}
for k,pin in adapter['pins'].items():
 b=subprocess.check_output(['git','-C',str(R),'show',pin['revision']+':'+pin['file']]);assert sha(b)==pin['sha256'] and b==(R/pin['file']).read_bytes();original[k]=b.decode()
def source(c):
 sr=c['sourceReceipt'];txt=original[c['kind']]
 if sr['variant']=='private-counterfactual':
  name='embedding-private-repair.py.txt' if c['kind']=='emb' else 'ocr-private-mutation.py.txt';txt=(P/name).read_text()
 assert sha(txt.encode())==sr['effectiveSourceSHA']
 return txt
def cli(q):
 r=subprocess.run([sys.executable,str(P/'cli.py')],input=json.dumps(q),text=True,capture_output=True,check=True,env={'PYTHONDONTWRITEBYTECODE':'1'});return json.loads(r.stdout)
# Re-run independent accepted source/native receipt checker in isolated copy
# before admitting semantic facts. It must reproduce exact accepted bytes.
before=(P/'check-result.json').read_bytes()
subprocess.run([sys.executable,str(P/'check-receipts.py')],cwd=P,stdout=subprocess.DEVNULL,check=True,env={'PYTHONDONTWRITEBYTECODE':'1'})
assert (P/'check-result.json').read_bytes()==before
source_replay=[]
for c in adapter['cases']:
 txt=source(c);base={'source':txt,'manifest':c['manifest']};q=cli(base|{'operation':'qualify'});assert q['status']=='QUALIFIED' and q['ir']==c['ir'] and q['lockstep']==c['lockstep']
 v=cli(base|{'operation':'verify','ir':q['ir']});assert v['status']=='QUALIFIED' and v['irDigest']==c['sourceReceipt']['irDigest']
 source_replay.append({'case':c['name'],'sourceReceiptDigest':digest(c['sourceReceipt']),'semanticReceiptDigest':digest(c['relation']),'sourceSHAs':[c['sourceReceipt']['sourcePin']['sha256'],sha(txt.encode())],'cliQualification':{k:v for k,v in q.items() if k!='ir'},'cliVerification':v,'nativeSemanticReplaySHA':sha(before)})
class UnknownPredicate(Exception):pass
def expr(e,env):
 if not isinstance(e,list) or not e:raise UnknownPredicate('invalid monitor expression')
 o=e[0]
 if o=='lit' and len(e)==2:return e[1]
 if o=='array':return [expr(x,env) for x in e[1:]]
 if o=='read' and len(e)>=3:
  try:
   v=env[e[1]]
   for k in e[2:]:
    if type(k)is str and type(v)is dict:v=v[k]
    elif type(k)is int and type(v)is list and 0<=k<len(v):v=v[k]
    else:raise UnknownPredicate('unqualified monitor read')
   return v
  except (KeyError,IndexError):raise UnknownPredicate('missing monitor read')
 if o in ('eq','ne') and len(e)==3:
  v=canonical(expr(e[1],env))==canonical(expr(e[2],env));return v if o=='eq' else not v
 if o=='and':
  for x in e[1:]:
   y=expr(x,env)
   if type(y)is not bool:raise UnknownPredicate('nonboolean predicate')
   if not y:return False
  return True
 raise UnknownPredicate('unsupported monitor operation')
def env(s,a,r):return {'before':s,'params':a['params'],'choices':a['choices'],'outcome':r['outcome'],'afterPrefix':r['afterPrefix']}
def monitor_tag(p,s,a,r):
 if r['sourceOutcome']=='unknown':return ('unknown',r['outcome']['reason'])
 if r['sourceOutcome'] not in ('normal-live','caught-exception-live'):raise ValueError('known-stop unsupported by this region IR')
 try:
  x=expr(p['forbidden'],env(s,a,r))
  if type(x)is not bool:raise UnknownPredicate('monitor not bool')
 except UnknownPredicate as err:return ('unknown',str(err))
 return ('bad',p['role']) if x else ('pass',None)
def project(c,p):
 sr=c['sourceReceipt'];rel=c['relation'];assert rel['sourceReceiptDigest']==digest(sr);acts=sr['actions'];states=sr['stateDomain'];assert len(rel['rows'])==len(states)*len(acts);ids={s['id']:s['values'] for s in states}
 graph=[]
 for i,s in enumerate(states):
  assert s['id']=='state_'+str(i)
  es=[]
  for j,a in enumerate(acts):
   r=rel['rows'][i*len(acts)+j];assert r['stateId']==s['id'] and r['actionId']==a['id'] and r['environmentId']==digest(a['choices'])
   tag,why=monitor_tag(p,s['values'],a,r)
   if r['sourceOutcome']=='unknown':assert r['afterStateId'] is None
   else:assert ids[r['afterStateId']]==r['afterPrefix']
   es.append({'action':a['id'],'kind':tag,**({'to':r['afterStateId']} if tag=='pass' else {'reason':why})})
  # No application-specific field names; all full typed values stay in source receipt.
  fields={k:canonical(v) for k,v in s['values'].items()};graph.append({'id':s['id'],'fields':fields,'edges':es})
 identity=digest({'sourceReceipt':digest(sr),'semanticReceipt':digest(rel),'property':digest(p),'states':graph})
 return {'identity':identity,'actions':[a['id'] for a in acts],'states':graph}
monitored=[];proofs=[];probes=[]
for req in requirements['requests']:
 c=cases[req['case']];p=requirements['properties'][req['property']];g=project(c,p);sr=c['sourceReceipt'];rel=c['relation'];H=req['H'];assert req['H']<=100 and p['initial']==sr['initialStates']
 scope={'id':digest({'sourceReceipt':digest(sr),'semanticReceipt':digest(rel),'property':digest(p),'graph':g['identity'],'maxH':100}),'unit':p['unit'],'role':p['role'],'environment':sr['scope'],'authority':'SOURCE_CONDITIONAL' if sr['variant']=='fixed-original' else 'CONTROLLED_MUTANT','source_receipt':{'source':digest(sr),'semantic':digest(rel),'obligation':digest(p),'graph':digest(g)},'limit':100}
 query={'scope':scope['id'],'property':p['property'],'unit':p['unit'],'H':H,'role':p['role'],'initial':p['initial']}
 # Actual pinned Theory26 registry rule dispatch; scope admitted only from
 # verified source and explicit independent monitor projection, never caller supplied.
 result=Registry([{'scope':scope,'graph':g}]).prove(query)
 monitored.append({'requestId':req['id'],'sourceReceiptDigest':digest(sr),'semanticReceiptDigest':digest(rel),'propertyDigest':digest(p),'graph':g,'scope':scope})
 proofs.append({'requestId':req['id'],'query':query,'theory':result,'propertyDigest':digest(p),'graphDigest':digest(g)})
 detail=result['proof']['detail'];status=result['proof']['status']
 byid={s['id']:s['values'] for s in sr['stateDomain']};actions={x['id']:x for x in sr['actions']};relation={(x['stateId'],x['actionId']):x for x in rel['rows']};normalized={s['id']:{e['action']:e for e in s['edges']} for s in g['states']}
 if status=='MODEL_COUNTEREXAMPLE':word=detail['bad']['word'];purpose='witness'
 elif status=='UNKNOWN':word=detail['unknown']['word'];purpose='missing-receipt target'
 else:
  if detail['bad']['distance'] is not None and detail['bad']['distance']>H:word=detail['bad']['word'][:H];purpose='boundary prefix preceding potential event'
  else:
   candidates=[r for r in rel['rows'] if r['stateId']==p['initial'][0] and r['outcome']['kind']=='external-throw'];selected=max(candidates,key=lambda r:len(r['journal'])) if candidates else rel['rows'][0]
   word=[selected['actionId']][:H];purpose='controlled late-failure contrast'
   if H>=2 and word:
    to=selected['afterStateId'];aa=actions[selected['actionId']]
    match=next((x for x in rel['rows'] if x['stateId']==to and x['outcome']['kind']=='return' and actions[x['actionId']]['params']==aa['params']),None)
    if match:word.append(match['actionId'])
 assert len(word)<=H
 sid=p['initial'][0];rows=[];txt=source(c)
 for j,action in enumerate(word):
  source_row=relation[(sid,action)];a=actions[action];edge=normalized[sid][action]
  q=cli({'operation':'step','source':txt,'manifest':c['manifest'],'ir':c['ir'],'state':byid[sid],'action':a})
  assert q['step']=={k:source_row[k] for k in ['sourceOutcome','outcome','afterPrefix','journal']}
  if edge['kind']=='unknown':
   rows.append({'stateId':sid,'actionId':action,'mode':'UNQUALIFIED_TARGET_ONLY','targetReason':edge['reason'],'knownPrefix':q['step'],'missingCapabilities':[x for x in q['step']['journal'] if x['kind']=='external' and x['outcome']['kind']=='unknown']});assert j==len(word)-1;break
  assert q['status']=='QUALIFIED';n=native(c['kind'],txt,c['manifest'],byid[sid],a)
  assert n['outcome']==source_row['outcome'] and n['afterPrefix']==source_row['afterPrefix'] and n['external']==[{k:v for k,v in x.items() if k in ['id','args','outcome']}for x in source_row['journal'] if x['kind']=='external']
  rows.append({'stateId':sid,'actionId':action,'mode':'OBSERVED_MATCH','sourceRowDigest':digest(source_row),'native':n,'monitorTag':edge['kind']})
  if edge['kind']=='bad':assert j==len(word)-1;break
  sid=edge['to']
 probes.append({'requestId':req['id'],'sourceReceiptDigest':digest(sr),'propertyDigest':digest(p),'planProvenance':digest(result),'purpose':purpose,'word':word,'rows':rows,'status':'UNKNOWN' if any(x['mode']=='UNQUALIFIED_TARGET_ONLY' for x in rows) else 'OBSERVED_MATCH','nativeRows':sum(x['mode']=='OBSERVED_MATCH' for x in rows)})
 assert (status=='MODEL_COUNTEREXAMPLE')==any(x.get('monitorTag')=='bad' for x in rows)
 assert (status=='UNKNOWN')==any(x['mode']=='UNQUALIFIED_TARGET_ONLY' for x in rows)
for p,o in [('source-replay.json',source_replay),('monitored.json',monitored),('proofs.json',proofs),('probes.json',probes)]:(D/p).write_text(canonical(o)+'\n')
print([(x['requestId'],x['theory']['proof']['status'],x['theory']['proof']['detail']) for x in proofs])
