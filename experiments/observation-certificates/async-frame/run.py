"""Finite single-suspension exploration using actual isolated source and independent IR."""
import sys, itertools, copy, json, hashlib, ast
from pathlib import Path
from types import SimpleNamespace
R=Path(__file__).resolve().parent
ARCH=Path('/Users/g4i/lab/code-formalization/experiments/observation-certificates')
P=ARCH/'python-lifecycle'
E=ARCH/'incremental-source'
pins=json.loads((R/'pins.json').read_text())
def verify(path,key):
 b=path.read_bytes();assert hashlib.sha256(b).hexdigest()==pins[key],(path,key);return b.decode()
if not P.exists():P=Path('/tmp/sbs-astra62-python-lifecycle-0101')
if not E.exists():E=Path('/tmp/sbs-astra62-incremental-source-0101')
verify(P/'frontend.py','prior_frontend');verify(P/'case.py','prior_case');verify(E/'evidence.py','evidence')
sys.path.insert(0,str(P));sys.path.insert(0,str(E))
from frontend import Ref, Runtime, lower, digest, require
from case import native_classes,nstore,page,idx
from evidence import RowCache,query_update,boundary
from caller import variant,lower_caller,manifest_fields,add_page_contract,native_prefix
ROOT=Path('/Users/g4i/lab/paged-context/paged_context')
src={k:verify(ROOT/(k+'.py'),k) for k in ('engine','models','storage')}
S=lower(src['storage'],src['models']);M=manifest_fields(src['models']);A=add_page_contract(src['storage'])
C={k:lower_caller(variant(src['engine'],k))[0] for k in ('actual','freeze','guard')}
classes=native_classes(src['storage'],src['models'])
N={k:native_prefix(variant(src['engine'],k),classes) for k in C}
# Actual ordinary typed synthetic records; fixed ids and timestamps; no real content.
INIT={
 'empty_index':((('A',False,None),('B',False,None)),()),
 'initial_index':((('A',True,'I'),('B',False,None)),('I',)),
}
EVENTS=('append_index','add_page','clear','direct_summary','manifest_alias','irrelevant')
MUTATORS={'append_index','add_page','clear'}
RELEVANT=MUTATORS|{'direct_summary','manifest_alias'}
IDS=('A','B','C','I','N')
RAW=[tuple(x for x,b in zip(IDS,bits) if b) for bits in itertools.product((False,True),repeat=len(IDS))]
MODES={'actual':('actual','store_only'),'freeze':('freeze','store_only'),'guard_partial':('guard','store_only'),'guard_full':('guard','complete_cut')}
def tick(event,mode):
 return int(event in (MUTATORS if mode=='store_only' else RELEVANT))
TIME='2000-01-01T00:00:00'
def make_heap(state):
 pages,indices=state
 h={'store':{k:Ref(k) for k in ('pages','pages_by_id','index_pages','keyword_index','theme_index')},'pages':[],'pages_by_id':{},'index_pages':[],'keyword_index':{},'theme_index':{}}
 def pg(pid,indexed,parent):
  q=Ref('P:'+pid);h[q.id]={'kind':'Page','id':pid,'indexed':indexed,'parent_index_id':parent,'summary':'synthetic','content':'synthetic','is_pivot':False,'keywords':[],'timestamp':TIME}
  return q
 def ix(pid,members):
  q=Ref('I:'+pid);v=Ref('member:'+pid);h[v.id]=list(members);h[q.id]={'kind':'IndexPage','id':pid,'page_ids':v,'index_summary':'synthetic','theme':'synthetic','timestamp':TIME,'content':'synthetic'}
  return q
 for p in pages:
  q=pg(*p);h['pages'].append(q);h['pages_by_id'][p[0]]=q
 for i in indices:h['index_pages'].append(ix(i,('A',)))
 pg('C',False,None);ix('N',('B',))
 return Runtime(h)
def record(r,q):return r.get(q)
def manifest(r,q):
 p=record(r,q); common={'id':p['id'],'timestamp':p['timestamp']}
 if p['kind']=='Page':
  return {**common,'summary':p['summary'],'semantic_keywords':', '.join(p['keywords']),'is_pivot':p['is_pivot'],'parent_index_id':p['parent_index_id']}
 return {**common,'summary':p['index_summary'],'semantic_keywords':', '.join([p['theme'],'index','consolidated']+p['theme'].split()),'source_page_ids':p['page_ids']}
def resolve(r,x):
 if isinstance(x,Ref):return resolve(r,r.get(x))
 if isinstance(x,list):return [resolve(r,z) for z in x]
 if isinstance(x,dict):return {k:resolve(r,v) for k,v in x.items()}
 return x
def members(r,ref):return list(r.get(ref))
def manifests(r,refs):return [resolve(r,manifest(r,q)) for q in refs]
def initial_capture(state):
 r=make_heap(state)
 ir,pr=r.call(S['get_search_pool'])
 i0=members(r,ir);p0=members(r,pr)
 offered=[manifest(r,q) for q in i0+p0]
 return r,ir,pr,i0,p0,offered,resolve(r,offered)
def env_step(r,e,p0,offered):
 o=r.get(Ref('store'));mp=r.get(o['pages_by_id']);ixs=r.get(o['index_pages'])
 if e=='append_index':
  if 'B' not in mp or r.get(mp['B'])['indexed'] or any(r.get(q)['id']=='N' for q in ixs):return False
  r.call(S['add_index_page'],Ref('I:N'))
 elif e=='add_page':
  if 'C' in mp:return False
  # Qualified zero-keywords action prefix; ordinary exact list/map.
  r.get(o['pages']).append(Ref('P:C'));mp['C']=Ref('P:C')
 elif e=='clear':r.call(S['clear'])
 elif e=='direct_summary':
  if not p0:return False
  r.get(p0[0])['summary']='changed'
 elif e=='manifest_alias':
  a=next((d for d in offered if 'source_page_ids' in d),None)
  if a is None:return False
  r.get(a['source_page_ids']).append('marker')
 elif e=='irrelevant':
  # This field is deliberately outside source cut observer support.
  if not p0:return False
  r.get(p0[0])['content']='irrelevant changed'
 else:raise ValueError(e)
 return True
def stage(state,word):
 r,ir,pr,i0,p0,offered,offer0=initial_capture(state)
 for e in word:
  if not env_step(r,e,p0,offered):return None
 li,lp=r.call(S['get_search_pool'])
 return {'offered':offer0,'request_after':resolve(r,offered),
   'held_live_index':manifests(r,members(r,ir)+p0),
   'held_frozen_index':manifests(r,i0+p0),
   'live':manifests(r,members(r,li)+members(r,lp)),
   'version':{v:sum(tick(e,v) for e in word) for v in ('store_only','complete_cut')}}
def selected(ms,raw):return [m for m in ms if m['id'] in raw]
def outcomes(st,raw,k):
 c,v=MODES[k];post=C[c]['post'];pre=C[c]['pre']
 stale='version_guard' in post and st['version'][v]!=0
 held=st['held_frozen_index'] if 'freeze_index' in pre else st['held_live_index']
 cand=[] if stale else selected(held,raw)
 expected=selected(st['offered'],raw);live=selected(st['live'],raw)
 return {'status':'STALE' if stale else 'VALUE','offered':st['offered'],'request_after':st['request_after'],'live_projection':live,'returned':cand,
   'obligations':{'membership':None if stale else [m['id'] for m in cand]==[m['id'] for m in expected],
     'entry_frame':None if stale else cand==expected,'live_frame':None if stale else cand==live,
     'request_immutable':st['offered']==st['request_after']}}
class Pause:
 def __await__(self):
  result=yield 'controlled-suspension'
  return result
class Router:
 def broad_recall(self,u,m):
  assert u=='synthetic';self.offered=m;self.before=copy.deepcopy(m);return Pause()
def native_store(state):
 s=nstore(classes,state)
 for i in s.index_pages:i.page_ids[:]=['A']
 s.version=0
 return s
def native_event(s,e,p0,offered,mode):
 mp=s.pages_by_id;ixs=s.index_pages
 if e=='append_index':
  if 'B' not in mp or mp['B'].indexed or any(i.id=='N' for i in ixs):return False
  s.add_index_page(idx(classes,'N',('B',)))
 elif e=='add_page':
  if 'C' in mp:return False
  s.add_page(page(classes,'C',False,None))
 elif e=='clear':s.clear()
 elif e=='direct_summary':
  if not p0:return False
  p0[0].summary='changed'
 elif e=='manifest_alias':
  a=next((d for d in offered if 'source_page_ids' in d),None)
  if a is None:return False
  a['source_page_ids'].append('marker')
 elif e=='irrelevant':
  if not p0:return False
  p0[0].content='irrelevant changed'
 else:raise ValueError(e)
 s.version+=tick(e,mode)
 return True
def native(state,word,raw,k):
 c,v=MODES[k];s=native_store(state);router=Router();eng=SimpleNamespace(store=s,router=router)
 i0,p0=s.get_search_pool()
 co=N[c](eng,'synthetic')
 try:
  require(co.send(None)=='controlled-suspension','expected explicit suspension')
  # actual manifest source pointer alias verification
  for rec,d in zip(list(i0)+p0,router.offered):
   if isinstance(rec,classes['IndexPage']):require(d['source_page_ids'] is rec.page_ids,'manifest alias not present')
  for e in word:
   require(native_event(s,e,p0,router.offered,v),'model/native scheduling admission discrepancy')
  try:co.send([' '+x+' ' for x in raw]);raise AssertionError('unexpected additional suspension')
  except StopIteration as end:status,records,ms=end.value
  live_i,live_p=s.get_search_pool();live=selected([q.manifest for q in live_i+live_p],raw)
  expected=selected(router.before,raw)
  require(ms==[q.manifest for q in records],'result manifest shape')
  return {'status':status,'offered':router.before,'request_after':copy.deepcopy(router.offered),'live_projection':copy.deepcopy(live),'returned':copy.deepcopy(ms),
   'obligations':{'membership':None if status=='STALE' else [m['id'] for m in ms]==[m['id'] for m in expected],
     'entry_frame':None if status=='STALE' else ms==expected,'live_frame':None if status=='STALE' else ms==live,
     'request_immutable':router.before==router.offered}}
 finally:co.close()
def key(state,word,raw=None):
 return json.dumps([state,list(word)] if raw is None else [state,list(word),list(raw)],separators=(',',':'))
def summarize(rows):
 count={'VALUE':0,'STALE':0,'false_on_VALUE':{'membership':0,'entry_frame':0,'live_frame':0},'request_mutated':0,'request_mutated_even_on_STALE':0}
 for v in rows.values():
  count[v['status']]+=1
  for k in count['false_on_VALUE']:
   count['false_on_VALUE'][k]+=v['obligations'][k] is False
  if not v['obligations']['request_immutable']:
   count['request_mutated']+=1;count['request_mutated_even_on_STALE']+=v['status']=='STALE'
 return count

def native_stage(state,word):
 # Independent native heap/alias oracle for a shared source stage, regardless
 # of the chosen caller continuation strategy. All four views are registered.
 s=native_store(state);old_i,p0=s.get_search_pool();i0=list(old_i)
 offered=[q.manifest for q in i0+p0];before=copy.deepcopy(offered)
 for e in word:
  if not native_event(s,e,p0,offered,'store_only'):return None
 li,lp=s.get_search_pool()
 def view(qs):return copy.deepcopy([q.manifest for q in qs])
 partial=s.version
 # Replay complete-cut version provider independently on an equivalent native heap.
 s2=native_store(state);ii,pp=s2.get_search_pool();oo=[q.manifest for q in list(ii)+pp]
 for e in word:require(native_event(s2,e,pp,oo,'complete_cut'),'provider admission differs')
 return {'offered':before,'request_after':copy.deepcopy(offered),'held_live_index':view(list(old_i)+p0),'held_frozen_index':view(i0+p0),'live':view(li+lp),'version':{'store_only':partial,'complete_cut':s2.version}}
def cover_analysis(actual_rows):
 # A monotone version provider over event families guards a word iff the word
 # intersects its bump support. Every unsafe-on-VALUE word is a hitting-set
 # obligation. This is a universal finite decision procedure, not test coverage.
 bad={};offered_only=[];bad_immutable=set()
 for x,r in actual_rows.items():
  a,w,raw=json.loads(x)
  if any(r['obligations'][k] is False for k in ('membership','entry_frame','live_frame')):
   bad.setdefault((a,tuple(w)),x)
  if r['obligations']['request_immutable'] is False:bad_immutable.add((a,tuple(w)))
  if set(raw)<={m['id'] for m in r['offered']}:offered_only.append(r)
 good=[]
 for bits in itertools.product((False,True),repeat=len(EVENTS)):
  support={e for e,b in zip(EVENTS,bits) if b}
  if all(support.intersection(w) for _,w in bad):good.append(support)
 minimal=[sorted(s) for s in good if not any(t<s for t in good)]
 witnesses={}
 for e in EVENTS:
  x=next((x for (a,w),x in bad.items() if w==(e,)),None)
  if x is not None:witnesses[e]=json.loads(x)
 return {'unsafe_environment_words':len(bad),'minimal_event_version_supports':minimal,'one_event_necessity_witnesses':witnesses,'satisfying_support_sets':len(good),'request_mutating_words':len(bad_immutable),'request_immutability_not_repaired_by_post_guard':bool(bad_immutable),'offered_ids_only':{'requests':len(offered_only),'false_membership':sum(r['obligations']['membership'] is False for r in offered_only),'false_entry_frame':sum(r['obligations']['entry_frame'] is False for r in offered_only),'false_live_frame':sum(r['obligations']['live_frame'] is False for r in offered_only)}}

def main():
 # No source work/app import; every admitted environment stage enumerated once.
 common_pre=['pool','manifest_list','offer_index','offer_page']
 for c in C.values():require([op for op in c['pre'] if op not in ('version_capture','freeze_index')]==common_pre,'common stage extraction changed')
 env_key=digest({'common_pre':common_pre,'source_anchors':{a['op']:a['sha256'] for a in C['actual']['anchors'] if a['op'] in common_pre},'store':pins['storage'],'models':pins['models'],'ir':{k:S[k]['semantic_key'] for k in S},'harness':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'events':EVENTS,'typed_scope':INIT})
 scope={'one_suspend':True,'words_max':2,'ids':IDS,'ordinary_records':True,'event_alphabet':EVENTS}
 cache=RowCache(env_key,scope);cases=[];illegal=[]
 for a,state in INIT.items():
  for n in range(3):
   for w in itertools.product(EVENTS,repeat=n):
    st=stage(state,w)
    nat=native_stage(state,w)
    require(st==nat,'model/native environment stage mismatch')
    if st is None:illegal.append([a,w]);continue
    sk=key(a,w);cache.add(sk,st,{'ir_sha256':digest(st),'native_sha256':digest(nat),'source':env_key})
    cases.append((a,w,sk))
 require(cache.plan([sk for _,_,sk in cases],env_key,scope)['missing']==[],'environment coverage')
 observations={};rows={};deps={}
 for k in MODES:
  rr={};dd={};c,v=MODES[k]
  for a,w,sk in cases:
   st=cache.get(sk)
   for raw in RAW:
    x=key(a,w,raw);model=outcomes(st,raw,k);actual=native(INIT[a],w,raw,k)
    if model!=actual:raise AssertionError((k,a,w,raw,model,actual))
    rr[x]=model
    ext=[env_key,sk];sel=[ext,list(raw)]
    dd[x]={'offered':ext,'request_after':ext,'live_projection':sel,
      'status':[ext, C[c]['post_key'],v] if 'version_guard' in C[c]['post'] else [ext,'always-value'],
      'returned':[sel,C[c]['pre_key'],C[c]['post_key'],v if 'version_guard' in C[c]['post'] else 'none'],
      'obligations':[sel,C[c]['pre_key'],C[c]['post_key'],v if 'version_guard' in C[c]['post'] else 'none']}
  rows[k]=rr;deps[k]=dd;observations[k]=summarize(rr)
 cover=cover_analysis(rows['actual'])
 require(cover['minimal_event_version_supports']==[sorted(RELEVANT)],'minimal support result changed')
 require(cover['offered_ids_only']['false_membership']==0 and cover['offered_ids_only']['false_entry_frame']>0,'honest-ID restriction result changed')
 # Rebuild exact per-output receipts and incrementally transfer only identical
 # dependencies; outside-source diagnostics are neither predicted API returns
 # nor full program assertions.
 def upd(old,k):return query_update(old,deps[k],lambda x,o:rows[k][x][o])
 baseline,_=upd({},'actual');requal={}
 for k in ('freeze','guard_partial','guard_full'):
  old=baseline if k!='guard_full' else upd({},'guard_partial')[0]
  full,_=upd({},k);inc,impact=upd(old,k);require(digest(full)==digest(inc),'incremental query mismatch')
  requal[k]={**{i:impact[i] for i in ('reused_observation_cells','recomputed_observation_cells')},'full_equals_incremental_sha256':digest(full),'affected_counts':{j:z['count'] for j,z in impact['affected'].items()},'changed_counts':{j:z['count'] for j,z in impact['semantically_changed'].items()}}
 # Contract checks only over finite admitted scope.
 require(observations['guard_full']['false_on_VALUE']=={'membership':0,'entry_frame':0,'live_frame':0},'complete-cut frame counterexample')
 require(observations['freeze']['false_on_VALUE']['membership']==0,'shallow frozen membership counterexample')
 require(observations['guard_partial']['false_on_VALUE']['entry_frame']>0,'missing version bypass witness')
 # Distinct source-bound witnesses; selection normalization covers any subset
 # over fixed IDs, but not arbitrary objects/custom __str__.
 probes=[]
 for label,a,w,raw in [
  ('unoffered_index','empty_index',('append_index',),('N',)),
  ('old_free_page_retained','empty_index',('append_index',),('B',)),
  ('clear_old_alias','initial_index',('clear',),('I','B')),
  ('escaped_manifest_list','initial_index',('manifest_alias',),('I',)),
  ('direct_summary','empty_index',('direct_summary',),('A',)),
  ('irrelevant_write','initial_index',('irrelevant',),('I','B')),
  ('append_then_clear','initial_index',('append_index','clear'),('I','N','B'))]:
   raw=tuple(x for x in IDS if x in raw);x=key(a,w,raw);probes.append({'label':label,'input':json.loads(x),'results':{k:rows[k][x] for k in MODES}})
 # Source guard refuses new unadmitted call/control.
 bad=src['engine'].replace('candidate_manifests = [p.manifest for p in candidate_pages]','candidate_pages = external(candidate_pages)\n        candidate_manifests = [p.manifest for p in candidate_pages]',1)
 refused=False
 try:lower_caller(bad)
 except ValueError:refused=True
 require(refused,'unqualified callback admitted')
 # Same actual source runtime cancellation is not used to certify success;
 # explicitly external exceptional terminal, no behavior after this stop.
 r=Router();co=N['actual'](SimpleNamespace(store=native_store(INIT['empty_index']),router=r),'synthetic')
 assert co.send(None)=='controlled-suspension'
 class CancelProbe(Exception):pass
 try:co.throw(CancelProbe('synthetic'));raise AssertionError('exception swallowed')
 except CancelProbe:pass
 finally:co.close()
 result={'scope':scope,'source_pins':pins,'source_caller':C,'manifest_fields':M,'store_read_write_aliases':{k:{f:S[k][f] for f in ('reads','writes','aliases','semantic_key','source_sha256')} for k in ('get_search_pool','add_index_page','clear')},'add_page_cut':A,
 'model_environment_boundary':boundary('heap_snapshot_replay', 'narrow Python AST plus declared environment relation', pins,scope,['entry_offer','returned_aliases','owner_live','version'],['external router implementation','unbounded schedule','ordinary exceptions/cancellation','ABA/wrap','untracked aliases','actual application synchronization']),
 'admitted_environment_words':len(cases),'all_candidate_words':len(cases)+len(illegal),'excluded_words':illegal,'raw_subset_count':len(RAW),'requests_per_mode':len(cases)*len(RAW),'native_comparisons':sum(map(len,rows.values())),
 'environment_rows_sha256':digest(cache.rows),'per_mode_table_sha256':{k:digest(v) for k,v in rows.items()},'counts':observations,'version_cover_analysis':cover,'independent_native_stage_comparisons':len(cases)+len(illegal),'incremental':requal,'probes':probes,'unsupported_callback_refused':refused,'isolated_exception_propagation_observed':True,
 'unknown':['No actual concurrent caller/Router implementation or IO was run','No claim that synthetic version field exists in production','Complete-cut version contract applies only declared event alphabet; direct external aliases are otherwise unknown','No open-world scheduling, reentrancy, version overflow/ABA or exception guarantee','Shallow snapshot assumes stable IDs; it does not snapshot records or manifest nested values','A post-await guard cannot un-mutate an already shared request argument','Second and later awaits and all worker/archive/application behaviors remain unqualified']}
 print(json.dumps(result,sort_keys=True,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
