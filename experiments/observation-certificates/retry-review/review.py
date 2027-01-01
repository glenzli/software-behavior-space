"""Read-only independent archive/closure and rank review; no source
interpreter, Git, native, solver or BFS. Original source qualification
is the separately accepted Sol/root prerequisite."""
import os,json,hashlib,collections
from pathlib import Path
from cert import *
A=Path(os.environ.get('SBS_RETRY_ARCHIVE','/tmp/sbs-sol-shadow-retry-jan1.6Tx2gkhj'))
repo=Path(os.environ.get('SBS_REPO_ROOT',str(Path.home()/'lab/code-formalization')))
for l in (A/'MANIFEST.sha256').read_text().splitlines():
 h,p=l.split('  ',1);assert hashlib.sha256((A/p).read_bytes()).hexdigest()==h
raw=(A/'artifact.json').read_bytes();assert hashlib.sha256(raw).hexdigest()=='0639bd343b777fff5c38d9eb9a5f5b8cef226ba70a58adbef2ab95fe0858fac7'
a=json.loads(raw);e=a['evidenceMap'];auth=e['authority']
for p,h in auth['repoFiles'].items():assert hashlib.sha256((repo/p).read_bytes()).hexdigest()==h
p=json.loads((repo/'experiments/retry/shadow/plan.json').read_bytes());native=json.loads((repo/'experiments/retry/shadow/evidence.json').read_bytes())
# The accepted mixed archive contains numeric values serialized by JS
# canonicalJSON; do not pretend Python JSON decimal formatting is identical.
# A separate read-only pure JS receipt rebinds canonical seals and raw bytes.
bind=json.loads(Path(__file__).with_name('source-hash-review.json').read_text())
assert bind['status']=='ARCHIVED_CANONICAL_HASH_BINDING'
assert bind['artifact_sha256']==hashlib.sha256(raw).hexdigest()
assert bind['plan_sha256']==hashlib.sha256((repo/'experiments/retry/shadow/plan.json').read_bytes()).hexdigest()
assert bind['native_evidence_sha256']==hashlib.sha256((repo/'experiments/retry/shadow/evidence.json').read_bytes()).hexdigest()
assert bind['plan_seal']==p['seal']==auth['planSeal'] and bind['evidence_seal']==native['seal']==auth['evidenceSeal']
assert native['plan']==p['seal'];assert auth['sourceFiles']==p['static']['sources'];assert auth['sourceSpans']==p['static']['boundaries']['slices']
assert auth['shadowRevision']==p['static']['revision'];assert auth['controllerIR']==bind['controller_ir']
actions=['retry','start','schedule','finish-current-error','finish-stale-error']
mo=e['monitor'];assert mo['actions']==actions and mo['horizons']==[0,1,2,4,100] and mo['event']=='this.setAutosaveFailure'
states=e['states'];records=e['records'];assert len(states)==len(records)==276
def canon(v):return json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False)
def source_digest(v):return hashlib.sha256(canon(v).encode()).hexdigest()
seen={};derived=[];seed={}
def add(s):
 k=canon(s)
 if k not in seen:seen[k]=len(derived);derived.append(s)
 return seen[k]
def initial(c):return {'context':c['context'],'pendingVersions':c['injected']['clearedVersions'],'debounce':True,'stickyFailure':False}
def actionFor(c):
 return {'retryAutosave':'retry','startAutosave':'start','scheduleAutosave':'schedule'}.get(c['op'],'finish-current-error' if c['injected'].get('resultGeneration')==c['context']['generation'] else 'finish-stale-error')
def observation(s):
 x=s['context']
 return {'requested':x['requested'],'dirty':x['dirty'],'pendingVersions':s['pendingVersions'],'closeAfter':x['closeAfter'],'debounce':s['debounce'],'snapshotRevision':x['snapshotRevision'],'stickyFailure':s['stickyFailure']}
assert len(p['controller'])==len(native['controller'])==142
for c,n in zip(p['controller'],native['controller']):
 i=add(initial(c));assert c['id'] not in seed;seed[c['id']]=i
 action=actionFor(c);record=records[i][actions.index(action)]
 assert {'id':c['id'],'action':c['op'],'effects':record['effects'],'observed':observation(record['after'])}==n
assert seed==e['seedCases'] and len(derived)==e['seedCount']==133
counts=collections.Counter();i=0
while i<len(derived):
 s=derived[i];assert s==states[i] and s['stickyFailure'] is False and s['context']['generation']==7
 assert len(s['context'])==14 and len(s)==4
 row=records[i];assert [x['action'] for x in row]==actions
 for z in row:
  assert z['exit']=='return' and z['reason'] is None
  event='this.setAutosaveFailure' in z['effects']
  assert event==(z['tag']=='bad')
  assert z['after']['stickyFailure']==event
  counts['bad' if event else 'pass']+=1
  if event:
   assert z['to'] is None and z['effects'].count('this.setAutosaveFailure')==1
  else:
   j=add(z['after']);assert z['to']==j
   counts['true_selfloop' if j==i else 'changed_pass']+=1
 i+=1
assert derived==states and len(set(canon(s) for s in states))==276
# Rebuild full graph from evidence records and verify each variant exact.
fields=['active','dirty','running','reserved','requested','paintPresent','strokeActive','deferred','snapshotEqual','debounce']
def project(s):
 x=s['context']
 return {k:s['debounce'] if k=='debounce' else x['snapshotRevision']==x['workingRevision'] if k=='snapshotEqual' else x[k] for k in fields}
base={'identity':bind['evidence_map_digest'],'actions':actions,'states':[{'id':'stub_'+str(i),'fields':project(s),'edges':[{'action':z['action'],'kind':z['tag'],**({'to':'stub_'+str(z['to'])} if z['tag']=='pass' else {'reason':'monitor event reached' if z['tag']=='bad' else z['reason'] or 'unqualified'})} for z in records[i]]} for i,s in enumerate(states)]}
import copy
reports=[]
for c in a['cases']:
 g=copy.deepcopy(base)
 if c['name']=='missing-qualified-path':
  keys=set()
  for ctrl in c['controls']:
   k=(ctrl['id'],ctrl['action']);assert k not in keys;keys.add(k)
   s=g['states'][int(ctrl['id'].split('_')[1])];assert s['id']==ctrl['id']
   z=next(z for z in s['edges'] if z['action']==ctrl['action']);assert z==ctrl['original']
   if ctrl['kind']=='missing':s['edges']=[x for x in s['edges'] if x['action']!=ctrl['action']]
   else:
    assert ctrl['kind']=='ambiguous' and ctrl['competing']==['pass','bad']
    s['edges']=[{'action':z['action'],'kind':'unknown','reason':'CONTROLLED_CONFLICTING_PASS_AND_BAD'} if x['action']==z['action'] else x for x in s['edges']]
  g['identity']=source_digest({'origin':base['identity'],'controls':c['controls'],'states':g['states']})
 elif c['name']=='open-success-prefix':
  assert c['controls']==[];g['actions'].append('finish-current-success')
  # The archived source interpreter independently accepted this unknown
  # prefix; review preserves exact typed marker and doesn't re-run it.
  reasons=set()
  for i,s in enumerate(g['states']):
   ext=c['graph']['states'][i]['edges'][-1]
   assert ext['action']=='finish-current-success' and ext['kind']=='unknown' and 'to' not in ext and isinstance(ext['reason'],str) and ext['reason']
   reasons.add(ext['reason']);s['edges'].append(ext)
  assert len(reasons)==1
  g['identity']=source_digest({'origin':base['identity'],'extension':mo['unknownExtension'],'states':g['states']})
 else:assert c['name']=='closed-error-stub' and c['controls']==[]
 assert g==c['graph'], (c['name'], [(k,g[k]==c['graph'][k]) for k in g])
 assert source_digest(g)==c['graphDigest'], (c['name'],source_digest(g),c['graphDigest'])
 rows=[]
 for s in g['states']:
  by={x['action']:x for x in s['edges']};assert len(by)==len(s['edges'])
  r=[]
  for action in g['actions']:
   z=by.get(action)
   if z is None:r.append({'kind':'unknown'});continue
   r.append({'kind':'pass','to':int(z['to'].split('_')[1])} if z['kind']=='pass' else {'kind':z['kind']})
  rows.append(r)
 normalized={'identity':g['identity'],'actions':g['actions'],'rows':rows}
 for part in c['parts']:
  q=part['minMap'];ranks={t:{'lower':part['D'][t],'upper':part['D'][t]} for t in T}
  summ=summary(normalized,q);proof=check_certificate(normalized,q,summ,ranks);assert proof['authority']=='EXACT_DISTANCE_PAIR'
  first=first_actions(normalized,q,ranks)
  for t in T:assert [x[t] for x in first]==part['first'][t]
  # Exact minimality within declared seed: no other result or source claims.
  seed=part['seed'];keys={}
  for i,z in enumerate(g['states']):
   k=tuple(z['fields'][f] for f in part['seedFields'])
   if k not in keys:keys[k]=len(keys)
   assert seed[i]==keys[k]
  assert all(len({seed[i] for i,v in enumerate(q) if v==c})==1 for c in set(q))
  pairs={(seed[i],part['D']['bad'][q[i]],part['D']['unknown'][q[i]]) for i in range(len(q))}
  assert len(pairs)==len(set(q))
  for h in mo['horizons']:
   vv=[]
   for i in range(len(q)):
    b,u=part['D']['bad'][q[i]],part['D']['unknown'][q[i]]
    vv.append('bad' if b is not None and b<=h else 'unknown' if u is not None and u<=h else 'safe')
   assert dict(collections.Counter(vv))==part['checks'][str(h)]['verdicts']
  reports.append({'name':c['name'],'seed_fields':part['seedFields'],'states':len(q),'classes':len(set(q)),'may_tokens':sum(len(b['may']) for b in summ['blocks']),'minimal_profiles':sum(len(b['minimal_profiles']) for b in summ['blocks']),
     'all_five_horizon_counts_match':True,'proof':proof})
print(json.dumps({'status':'CLOSED_SCOPE_AND_ALL_SIX_RANK_CERTIFICATES_NO_BFS','scope':'prior accepted source qualification prerequisite; exact archived closure records reassembled, no raw Git/C++ or source interpreter reexecution; extension remains typed unknown',
 'source_seed_fixtures':142,'seed_distinct':133,'closure':len(states),'counts':dict(counts),'reports':reports},sort_keys=True,indent=2))
