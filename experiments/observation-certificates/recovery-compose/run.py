"""Independent Python source-cut oracle and query-specific evidence analysis."""
import sys,json,hashlib,copy,itertools
from pathlib import Path
from rust_revision import qualify
R=Path(__file__).resolve().parent;pins=json.loads((R/'pins.json').read_text())
E=Path.home()/'lab/code-formalization/experiments/observation-certificates/incremental-source'
if not E.exists():E=Path('/tmp/sbs-astra62-incremental-source-0101')
assert hashlib.sha256((E/'evidence.py').read_bytes()).hexdigest()==pins['evidence']
sys.path.insert(0,str(E))
from evidence import RowCache,boundary,digest,query_update
src=(Path.home()/'lab/rhythm/src-tauri/src/project_io.rs').read_text()
assert hashlib.sha256(src.encode()).hexdigest()==pins['rust']
rust=qualify(src);ts=json.loads((R/'ts-results.json').read_text())
assert ts['manifests']['actual']['source_sha256']==pins['persistence'] and ts['manifests']['storage']['source']==pins['storage']
P='/synthetic/target';N='/synthetic/new';CH='原项目文件已在外部更改或移动，请另存为项目文件'
class Oracle:
 def __init__(self,plan,variant):
  self.p=plan;self.variant=variant;self.tag=0;self.v=0;self.fv=0;self.rv=-1;self.rf=None;self.rd=False;self.file=None
  self.files={P:{'tag':'OLD' if plan['dirty'] else 0,'revision':'r0'}};self.rec=None;self.revision=0;self.rc=0;self.wc=0;self.io=0;self.burst=plan.get('burst',0)
  self.events=[];self.statuses=[];self.hidden=[];self.returns=[];self.reset(0,{'path':P,'revision':'r0'},plan['dirty'])
 def dirty(self):return self.fv!=self.v
 def safe(self):return (self.file is not None and not self.dirty()) or self.rv==self.v
 def needs(self,v,d):return self.rv!=v or self.rf is not self.file or self.rd!=d
 def publish(self,phase,detail=None):
  self.statuses.append({'file':copy.deepcopy(self.file),'dirty':self.dirty(),'recoverySaved':self.rv==self.v,'phase':phase,'detail':detail})
 def reset(self,tag,file,dirty):
  self.tag=tag;self.v=0;self.fv=-1 if dirty else 0;self.file=file;self.rv=-1;self.rf=None
  self.publish('saved' if file is not None and not dirty else 'pending')
 def hook(self,kind):
  self.io+=1
  if self.p.get('reset') and self.io==1:
   self.reset(99,None,True);self.events.append(['reset',99]);return
  if kind=='write' and self.burst>0:
   self.burst-=1;self.tag+=1;self.v+=1;self.publish('pending');self.events.append(['update',self.tag])
 def plan(self,k,i):
  seq=self.p[k];return seq[i] if i<len(seq) else 'ok'
 def recover(self,tag,v,d):
  file=self.file;k=self.plan('rec',self.rc);self.rc+=1
  self.events.append(['recover',tag,file['path'] if file else None,file['revision'] if file else None,d,k]);self.hook('recover')
  if k=='before':return 'recover failure'
  self.rec={'tag':tag,'file':copy.deepcopy(file),'dirty':d}
  if k=='after':return 'recover failure'
  self.rv=v;self.rf=file;self.rd=d;return None
 def write(self,target,tag,expected):
  k=self.plan('write',self.wc);self.wc+=1;self.events.append(['write',target,tag,expected,k]);self.hook('write')
  if k=='conflict':
   self.files[target]={'tag':'EXTERNAL','revision':'external'};self.hidden.append('external-before-check')
  if expected is not None and self.files.get(target,{}).get('revision')!=expected:self.hidden.append('expected-reject');return None,CH
  if k=='before':return None,'write failure'
  if k=='race':
   self.files[target]={'tag':'EXTERNAL','revision':'intermediate'};self.hidden.append('external-between-check-and-persist')
  self.revision+=1;rev='r'+str(self.revision);self.files[target]={'tag':tag,'revision':rev};self.hidden.append('publish')
  if k=='post_conflict':
   self.files[target]={'tag':'EXTERNAL','revision':'external-after'};self.hidden.append('external-after-persist');return None,CH
  if k=='after':return None,'write failure'
  return {'path':target,'revision':rev},None
 def once(self,path=None):
  tag,v=self.tag,self.v;d=self.fv!=v;target=path if path is not None else (self.file['path'] if self.file else None)
  self.publish('saving');er=None;ef=None;wrote=False
  if self.needs(v,d):er=self.recover(tag,v,d)
  if target is not None and (path is not None or d):
   expected=self.file['revision'] if self.file and self.file['path']==target else None
   f,ef=self.write(target,tag,expected)
   if ef is None:
    self.file=f;self.fv=v;wrote=True
   elif path is None and ef.startswith('原项目文件已在外部更改或移动'):self.file=None
  sd=self.fv!=v
  if self.variant!='no_second' and self.needs(v,sd):er=self.recover(tag,v,sd)
  if ef or er:self.publish('error',ef or er)
  elif self.v!=v:self.publish('pending')
  else:self.publish('saved' if self.file and not self.dirty() else 'draft')
  return wrote if path is not None else self.safe()
 def flush(self):
  for _ in range(20):
   v=self.v
   if self.needs(v,self.dirty()) or (self.file and self.dirty()):self.once()
   if self.v==v:return self.safe()
  raise ValueError('bounded fixture did not settle')
 def result(self):
  if self.p['mode']=='saveTo':self.returns.append(self.once(N))
  else:
   self.returns.append(self.flush())
   if self.p['mode']=='retry':self.returns.append(self.flush())
  if self.p.get('externalAfter')=='file':
   q=self.file['path'];self.files[q]['tag']='EXTERNAL';self.hidden.append('external-same-token-after-ack')
  if self.p.get('externalAfter')=='recovery':self.rec['tag']='EXTERNAL';self.hidden.append('external-recovery-overwrite')
  return {'plan':self.p,'returns':self.returns,'state':{'tag':self.tag,'version':self.v,'file':self.file,'fileVersion':self.fv,'recoveryVersion':self.rv,'recoveryFile':self.rf,'recoveryDirty':self.rd,'recSameIdentity':self.rf is self.file,'dirty':self.dirty()},'statuses':self.statuses,'events':self.events,'files':self.files,'rec':self.rec,'hidden':self.hidden}
def local_safe(r):
 s=r['state'];return (s['file'] is not None and not s['dirty']) or s['recoveryVersion']==s['version']
def actual_probes(r):
 s=r['state'];path=s['file']['path'] if s['file'] else P # same original target for comparison, actual file locator query separately specified
 if r['plan']['mode']=='saveTo':path=N
 ff=r['files'].get(path);rec=r['rec']
 fmatch=ff is not None and ff['tag']==s['tag'];rmatch=rec is not None and rec['tag']==s['tag']
 meta=rec is not None and rec['file']==s['file'] and rec['dirty']==s['dirty']
 f_loc=s['file'] is not None and s['file']['path'] in r['files'] and r['files'][s['file']['path']]['tag']==s['tag']
 return {'file_exists':ff is not None,'file_revision':None if ff is None else ff['revision'],
  'read_file':(fmatch,None if ff is None else ff['revision']),'file_payload_match':fmatch,'recovery_exists':rec is not None,
  'read_recovery':(rmatch,meta),'recovery_payload_match':rmatch,'recovery_meta_match':meta,
  'located_file_payload_match':f_loc,'history_external_gap':'external-between-check-and-persist' in r['hidden']}
def local_obs(r):
 # Deliberately user/controller-visible state, not mock event trace or
 # backend histories. Include return and complete status sequence.
 return digest([r['returns'],r['state'],r['statuses']])
def minimum_probes(rows):
 # Same explicit action target mode and local observation. Independent
 # requirement is actual physical current requested file payload, current
 # recovery payload and metadata equality. File/read-recovery are abstract
 # scoped stable-read contracts, not performed production IO.
 cands=('file_exists','file_revision','read_file','file_payload_match','recovery_exists','read_recovery','recovery_payload_match','recovery_meta_match')
 groups={}
 for i,r in enumerate(rows):
  if r['plan']['type']=='reset-overlap':continue
  key=(r['plan']['mode'],local_obs(r));groups.setdefault(key,[]).append((i,actual_probes(r)))
 witnesses=[]
 for g in groups.values():
  for (i,a),(j,b) in itertools.combinations(g,2):
   ra=(a['file_payload_match'],a['recovery_payload_match'],a['recovery_meta_match'])
   rb=(b['file_payload_match'],b['recovery_payload_match'],b['recovery_meta_match'])
   if ra==rb:continue
   sup=frozenset(k for k in cands if a[k]!=b[k])
   assert sup,'no endpoint probe can distinguish declared endpoint requirement'
   witnesses.append((i,j,sup))
 masks=[]
 for n in range(len(cands)+1):
  for c in itertools.combinations(cands,n):
   ss=set(c)
   if all(ss&x[2] for x in witnesses):masks.append(c)
  if masks:break
 # Explicit lower witnesses: one of two channels cannot distinguish.
 one={}
 for name in ('read_file','read_recovery','file_revision'):
  v=next(((i,j) for i,j,sup in witnesses if name not in sup),None)
  if v is None:continue
  one[name]={'indices':v,'plans':[rows[x]['plan'] for x in v],'requirements':[{k:actual_probes(rows[x])[k] for k in ('file_payload_match','recovery_payload_match','recovery_meta_match','file_revision')} for x in v]}
 return {'candidate_unit_cost_probes':cands,'unresolved_local_pairs':len(witnesses),'min_probe_count':len(masks[0]),'minimum_sets':masks,'one_probe_counterexamples':one,'scope':'finite declared mock alternatives, not globally optimal field access; grouped read of recovery or file is one probe'}
def recovery_key_model():
 # Abstract transaction premise, not actual IndexedDB execution. Cache key
 # allocation precedes db acquisition; failed transaction preserves cache.
 checks=0
 for old_mask in range(8):
  old={i:'val'+str(i) for i in range(3) if old_mask>>i&1}
  for new_seq in itertools.product(range(3),repeat=3):
   cache={i:'key'+str(i) for i in new_seq}
   before={cache.get(i,'key'+str(i)):v for i,v in old.items()}
   keys=[cache[i] for i in new_seq];db=before.copy()
   # Abort leaves original db; retry same immutable refs checks key presence.
   retry=db.copy()
   for k in db:
    if k not in keys:retry.pop(k)
   for i,k in zip(new_seq,keys):
    if k not in retry:retry[k]='val'+str(i)
   assert all(retry[k]=='val'+str(i) for i,k in zip(new_seq,keys));checks+=1
 return {'abstract_checks':checks,'source_fact':'WeakMap assignment before database/transaction; getKey in each recovery save; candidate record same transaction; oncomplete resolves and abort/error rejects','conditions':['unique stable cache keys per immutable material object','same retry refs or appropriately new keys','transaction atomic successful commit; no external mutation/alias or key collision','existing key value corresponds to immutable material'],'native_IDB_executed':False}
def bridge(actual,changed):
 def pure(r):
  a=actual_probes(r)
  return {'file_payload':a['file_payload_match'],'target_file_receipt':r['state']['file'],'write_events':[x for x in r['events'] if x[0]=='write'],'recovery_payload':a['recovery_payload_match'],'recovery_metadata':a['recovery_meta_match'],'safe':local_safe(r)}
 # Only isolated grid single-run fixed version: outer multiple flush cycles
 # can change retry decisions after second recovery, exclude them. Here
 # second recovery is after the sole file action, not a later file action.
 # Same first recovery plan and output file effect, and explicit local no
 # external concurrency premise. Plans and results are compared before reuse.
 both={}
 for m,arr in [('actual',actual),('no_second',changed)]:
  both[m]={json.dumps(r['plan'],sort_keys=True):pure(r) for r in arr if r['plan']['type']=='grid'}
 common=[ts['manifests']['actual']['methods']['recover']['semantic_key'],rust['write_document']['semantic_key'],rust['write_file']['semantic_key'],'fixed-epoch one persist; first recovery and sole write same; no later auto-retry']
 cache=RowCache(digest(common),'synthetic single-run grid')
 shared=('file_payload','target_file_receipt','write_events')
 for k,v in both['actual'].items():cache.add(k,{j:v[j] for j in shared},{'native_mock':digest(v)})
 deps={}
 for m,arr in both.items():
  deps[m]={}
  for k,v in arr.items():
   assert all(v[j]==cache.get(k)[j] for j in shared)
   deps[m][k]={j:[cache.stage_key,k] if j in shared else [cache.stage_key,k,ts['manifests'][m]['methods']['persist']['semantic_key']] for j in v}
 def upd(old,m):return query_update(old,deps[m],lambda k,j:both[m][k][j])
 base,_=upd({},'actual');inc,im=upd(base,'no_second');full,_=upd({},'no_second');assert inc==full
 return {'scope':'single-run fixed-version grid only, not chained/retried outer workflow','row_count':len(cache.rows),'full_equals_incremental':digest(full),'recomputed':im['recomputed_observation_cells'],'reused':im['reused_observation_cells'],'changed':{k:v['count'] for k,v in im['semantically_changed'].items()}}
def main():
 for m,rows in ts['rows'].items():
  for i,r in enumerate(rows):
   out=Oracle(r['plan'],m).result()
   if out!=r:
    raise AssertionError((m,i,[k for k in out if out[k]!=r[k]],out,r))
 a=ts['rows']['actual'];b=ts['rows']['no_second']
 summary={}
 for m,rows in ts['rows'].items():
  good=0;incomplete=0;bad=[]
  for r in rows:
   p=r['plan'];q=actual_probes(r)
   admitted=not p.get('reset') and not p.get('externalAfter')
   if admitted:
    assert not local_safe(r) or q['located_file_payload_match'] or q['recovery_payload_match'],('soundness failed',r)
    good+=local_safe(r);incomplete+=not local_safe(r) and (q['located_file_payload_match'] or q['recovery_payload_match'])
   elif local_safe(r) and not(q['located_file_payload_match'] or q['recovery_payload_match']):bad.append(p['type'])
  summary[m]={'rows':len(rows),'conditional_safe_true':good,'safe_false_despite_durable_current':incomplete,'excluded_counterexamples':bad,
   'safe_true_recoverySaved_but_metadata_stale':sum(local_safe(r) and r['state']['recoveryVersion']==r['state']['version'] and not actual_probes(r)['recovery_meta_match'] for r in rows)}
 probes={r['plan']['type']:r for r in a if r['plan']['type']!='grid'}
 # Endpoint-identity but historical gap witness (compare visible and both
 # physical channels, not hidden trace or plan label).
 c=probes['race-control'];d=probes['race-gap']
 assert local_obs(c)==local_obs(d) and c['files']==d['files'] and c['rec']==d['rec'] and c['hidden']!=d['hidden']
 assert probes['reset-overlap']['returns']==[True] and not actual_probes(probes['reset-overlap'])['located_file_payload_match'] and not actual_probes(probes['reset-overlap'])['recovery_payload_match']
 assert probes['metadata-stale']['state']['recoveryVersion']==probes['metadata-stale']['state']['version'] and not actual_probes(probes['metadata-stale'])['recovery_meta_match']
 bounds=[]
 for u in range(5):
  r=probes['coalescing-'+str(u)]
  writes=sum(x[0]=='write' for x in r['events']);rec=sum(x[0]=='recover' for x in r['events']);runs=sum(x['phase']=='saving' for x in r['statuses'])
  assert runs==u+1 and writes==u+1 and rec<=2*runs and r['returns']==[True]
  bounds.append({'updates':u,'runs':runs,'writes':writes,'recoveries':rec})
 result={'pins':pins,'source_rust':rust,'source_ts':ts['manifests'],'native_vs_independent_oracle':sum(len(x) for x in ts['rows'].values()),
  'native_table_sha256':digest(ts['rows']),'summary':summary,'probes':probes,'probe_cover':minimum_probes(a),'finite_flush_bounds':bounds,'material_recovery_model':recovery_key_model(),'incremental':bridge(a,b),
  'strict_recovery_probe_cover':minimum_probes([r for r in a if 'after' not in r['plan']['rec'] and r['plan'].get('externalAfter')!='recovery' and not r['plan'].get('reset')]),
  'boundary':boundary('dual-channel-receipt-recovery','TS AST original VM/mocks, strict Rust body lex qualification, independent Python oracle',pins,
  {'immutable_snapshot_epoch':True,'no_reset_suspend_reentrancy':True,'settled_promises':True,'write_and_recover_acks_correspond_payload':True,'no_external_ack_overwrite':True,'finite_updates_for_flush_bound':True},['local safe','physical route support','recovery metadata','terminal vs history'],['actual native Rust IO/store transaction execution','transport failures','metadata-token content injectivity','atomic compare-and-persist','external writers','unqualified epoch overlap']),
  'race_endpoint_indistinguishable':True,'external_frame_counterexamples_not_production_reachability':True}
 print(json.dumps(result,sort_keys=True,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
