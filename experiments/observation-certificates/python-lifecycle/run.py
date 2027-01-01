"""Actual finite Python owner actions/observers with unchanged generic cache."""
import argparse,importlib.util
from collections import Counter
from case import *
PRE=Path('/Users/g4i/lab/code-formalization/experiments/observation-certificates/incremental-source')
if not PRE.exists():PRE=Path('/tmp/sbs-astra62-incremental-source-0101')
require(H((PRE/'evidence.py').read_bytes())=='905149221e47faada9a11eda81bd7f228f7f27b8a7dae5f31cd9607605962873','accepted generic evidence core pin')
sp=importlib.util.spec_from_file_location('generic_evidence',PRE/'evidence.py');ev=importlib.util.module_from_spec(sp);sp.loader.exec_module(ev)
SC={'domain':'unique Page ids in owner list, pages_by_id maps identical exact Page instances; exact ordinary dataclasses/list/dict/set/string, no interference/custom descriptors; structural status flags independent, old index list structural',
 'actions':'local new IndexPage reference and finite exact member-id list incl duplicate/missing; no router/LLM/network',
 'observations':'actual ordered page-id/state values, reference identity relative owner, local append/field-write IR journal; no full metadata, external aliases mutate or IO',
 'unknowns':['full engine async router/worker, exception/resource failure, runtime class monkeypatching/proxy/subclass','actual UUID uniqueness/duplicate identities, external mutations to returned index list or page refs','full application reachability/persistence/logger/network']}
OBS=('get_retrieval_candidates','get_search_pool')
def rowid(r):return json.dumps(r,separators=(',',':'))
def action_native(ir,g,row):
 s,n=nact(g,*row);r,a=iact(ir,*row)
 require(n==a[:2],'actual source/IR poststate+alias mismatch')
 return a
def observer_native(ir,g,state,k):
 s=nstore(g,state);r=heap(state);n=nobs(s,k);v=iobs(ir,r,k)
 require(n==v,'native observer/IR mismatch '+k)
 return v
def action_cache(ir,g,rows):
 key=stage_key(ir,'add_index_page',SC);c=ev.RowCache(key,SC);values={rowid(r):action_native(ir,g,r) for r in rows}
 native_seal=digest(sorted(values.items()))
 for r,x in values.items():c.add(r,x,native_seal)
 return c,{'rows':len(rows),'stream_sha256':native_seal,'native_observation':'poststate and alias flags, journal derived from independently checked syntax'}
def observer_cache(ir,g,states,k,old=None):
 support=observer_support(ir,k);scope={'observation':k,'support':support,**SC}
 key=stage_key(ir,k,scope)
 reps={}
 for state in states:reps.setdefault(projection(state,support),state)
 reused=0;missing=[];c=ev.RowCache(key,scope);old_key_match=old is not None and old.stage_key==key and old.scope==scope
 if old_key_match:
  plan=old.plan(reps,key,scope);missing=plan['missing']
  for p in plan['known']:c.add(p,old.get(p),old.provenance[p]);reused+=1
 else:missing=sorted(reps)
 values={p:observer_native(ir,g,reps[p],k) for p in missing};seal=digest(sorted(values.items()))
 for p,x in values.items():c.add(p,x,seal)
 # Verify all finite post-states against the separately interpreted real AST,
 # not just the representative. Read-capability facts justify omitted fields.
 require(all(iobs(ir,heap(s),k)==c.get(projection(s,support)) for s in states),'observer projection not sufficient')
 return c,{'native_rows':len(missing),'reused_rows':reused,'source_key_same':old_key_match,'demanded_projection_count':len(reps),'new_input_projection_keys':missing,'new_native_stream_sha256':seal,'support':support}
def composed(rows,ac,oc,ir):
 vals={};deps={}
 for r in rows:
  v=ac.get(rowid(r));state,alias,j=v;r=rowid(r)
  o={k:oc[k].get(projection(state,observer_support(ir,k))) for k in OBS}
  # Explicitly retain action field/alias/journal and per-query selected proof
  # dependencies. Reused values must still be rebound to current source keys.
  vals[r]={'post_pages':state[0],'index_owners':state[1],'owner_aliases':alias,'ordered_local_journal':j,**o}
  deps[r]={'post_pages':state[0],'index_owners':state[1],'owner_aliases':alias,'ordered_local_journal':j}
  for k in OBS:deps[r][k]=(oc[k].stage_key,projection(state,observer_support(ir,k)))
 return vals,deps
def full_native_combined(ir,g,rows):
 out={}
 for r in rows:
  s,v=nact(g,*r);mod,x=iact(ir,*r);require(v==x[:2],'combined action direct')
  nv={k:nobs(s,k) for k in OBS};require(all(nv[k]==iobs(ir,mod,k) for k in OBS),'combined observer directly')
  out[rowid(r)]={'post_pages':v[0][0],'index_owners':v[0][1],'owner_aliases':v[1],'ordered_local_journal':x[2],**nv}
 return out
def setup_proof(d):
 m=methods(d['storage']);ctor=m['__init__'];a=m['add_page']
 require(ast.unparse(ctor.body[0])=='self.clear()' and ast.unparse(a.body[0])=='self.pages.append(page)' and ast.unparse(a.body[1])=='self.pages_by_id[page.id] = page','initial owner source prefix changed')
 require(len(a.body)==3 and isinstance(a.body[2],ast.For) and ast.unparse(a.body[2].iter)=='page.keywords','empty-keyword initial source path')
 return {'init_sha256':H(ast.get_source_segment(d['storage'],ctor).encode()),'add_page_sha256':H(ast.get_source_segment(d['storage'],a).encode()),
 'condition':'actual PageStore init invokes clear; actual add_page append+map bind same Page; fixture zero keywords means remaining loop is empty. Unique IDs enforced by fixture, not assumed generally; whole add_page for nonempty keywords not qualified'}
def source_index(d):
 t=ast.parse(d['engine']);calls=[]
 for n in ast.walk(t):
  if isinstance(n,ast.Call) and isinstance(n.func,ast.Attribute) and isinstance(n.func.value,ast.Attribute) and ast.unparse(n.func.value)=='self.store':
   calls.append({'method':n.func.attr,'line':n.lineno,'source_sha256':H(ast.get_source_segment(d['engine'],n).encode())})
 require(any(x['method']=='get_search_pool' for x in calls) and any(x['method']=='add_index_page' for x in calls),'actual engine link')
 src=d['engine'];require('ips_all, p_all = self.store.get_search_pool()' in src and 'await self.router.broad_recall' in src and 'candidate_pages = [p for p in ips_all' in src,'actual retained owner reference across await')
 return {'actual_store_calls':sorted(calls,key=lambda x:x['line']),'await_count':sum(isinstance(n,ast.Await) for n in ast.walk(t)),
    'unknown':'actual engine holds alias ips_all from get_search_pool across external router awaits then iterates; reentrancy/parallel mutation and external router/worker persist not qualified'}
def probes(d,irs):
 # Source-native reference/owner behavior on fixed synthetic ordinary objects.
 g=native_classes(d['storage'],d['models']);state=((('A',False,None),),())
 s=nstore(g,state);oldidx,oldpool=s.get_search_pool();oldcand=s.get_retrieval_candidates();old_page=oldcand[0]
 n=idx(g,'new',['A']);s.add_index_page(n)
 require(oldidx is s.index_pages and oldidx==[n] and oldpool[0] is old_page and old_page.indexed and old_page.parent_index_id=='new' and s.get_retrieval_candidates()==[] and s.get_search_pool()[1]==[],'actual alias lifecycle')
 oldpages=s.pages;oldmap=s.pages_by_id;s.clear()
 require(oldidx is not s.index_pages and oldidx==[n] and s.index_pages==[] and oldpages is not s.pages and oldmap is not s.pages_by_id and oldpages[0] is old_page,'clear rebind not mutate old referent')
 # Check actual clear AST/IR owner rebinding, distinct from list referent append.
 rr=heap(state);rr.call(irs['actual']['add_index_page'],Ref('index:new'));oldrr=rr.get(Ref('store'))['index_pages'];rr.call(irs['actual']['clear'])
 require(oldrr!=rr.get(Ref('store'))['index_pages'] and rr.get(oldrr)==[Ref('index:new')] and rr.get(rr.get(Ref('store'))['index_pages'])==[],'IR clear owner rebinding')
 clear_journal=tuple(rr.events[-5:])
 # Real get_pages_by_ids preserves repeated IDs/current map identity; exact
 # source observer compared on a small native diagnostic, not a full app use.
 psi=nstore(g,state);actual=psi.get_pages_by_ids(['A','missing','A'])
 irs1=heap(state);ids=irs1.new(['A','missing','A']);ret=irs1.call(irs['actual']['get_pages_by_ids'],ids)
 require(len(actual)==2 and actual[0] is actual[1] is psi.pages_by_id['A'] and irs1.get(ret)==[Ref('page:A'),Ref('page:A')],'lookup repeated reference probe')
 # Unique-ID capability necessary: add_page duplicate ID (synthetic out of scope),
 # list has two distinct objects but map references only later one.
 dups=g['PageStore']();p=page(g,'A',False,None);q=page(g,'A',False,None);dups.add_page(p);dups.add_page(q);dups.add_index_page(idx(g,'new',['A']))
 require(p is not q and dups.pages_by_id['A'] is q and not p.indexed and q.indexed and dups.get_retrieval_candidates()==[p],'duplicate alias probe')
 # Duplicate member ID does not change final state but does repeat actual
 # derived field-write effects; direct endpoint equality cannot observe history.
 r1,o1=iact(irs['actual'],state,('A',));r2,o2=iact(irs['actual'],state,('A','A'))
 require(o1[:2]==o2[:2] and len(o1[2])==3 and len(o2[2])==5,'repeated member derived journal')
 _,n1=nact(g,state,('A',));_,n2=nact(g,state,('A','A'));require(n1==n2,'native equal endpoint repeated member')
 # Outside-ordinary instrumentation corroborates the derived repeated journal
 # order in actual source without declaring instrumentation a native proof of
 # uninstrumented setter internals.
 log=[];glog=native_classes(d['storage'],d['models']);ss=nstore(glog,state)
 original_set=glog['Page'].__setattr__
 def observed_set(p,k,v):
  if k in ('indexed','parent_index_id'):log.append(('field_write','page:'+p.id,k,getattr(p,k),v))
  return original_set(p,k,v)
 class SeenList(list):
  def append(self,v):log.append(('referent_append','index_pages',len(self),['ref','index:'+v.id]));return super().append(v)
 glog['Page'].__setattr__=observed_set;ss.index_pages=SeenList(ss.index_pages)
 ss.add_index_page(idx(glog,'new',['A','A']))
 require(tuple(log)==o2[2],'instrumented actual repeated journal')
 # Coherent initial page: removing parent write causes indexed flag and parent
 # observer routes to disagree. Private query edit masks divergence on indexed
 # pages with stale parent in structurally inconsistent input domain.
 ga=native_classes(overlay(d['storage'],'drop_parent'),d['models']);gb=native_classes(overlay(d['storage'],'search_indexed'),d['models'])
 s1,_=nact(ga,state,('A',));require(nobs(s1,'get_retrieval_candidates')[0]==() and nobs(s1,'get_search_pool')[1]==('A',),'drop parent probe')
 incoherent=((('A',True,None),),())
 oa=nobs(nstore(g,incoherent),'get_search_pool');ob=nobs(nstore(gb,incoherent),'get_search_pool')
 require(oa[1]==('A',) and ob[1]==(),'filter source mutation witness')
 return {'actual_retained_alias_probe':'index_pages returned as original list; prior alias sees append; prior candidate lists retain Page identity whose status changes; fresh queries exclude it',
   'actual_clear_probe':'owner slots rebound to fresh empty collections; retained old aliases still hold previous index/page','clear_IR_rebind_journal':clear_journal,
   'get_pages_by_ids_probe':'A,missing,A returns same Page twice in native and IR; missing absent',
   'out_of_scope_duplicate_id':'two distinct same-id native Page objects, map selects only last; earlier remains unindexed. unique id/map-list identity precondition necessary, no engine occurrence claim',
   'repeated_member_same_endpoint':{'members':['A','A'], 'single_derived_journal':o1[2],'duplicate_derived_journal':o2[2],'native_final_same':True,'instrumented_actual_trace':log,'scope':'ordinary source final-state check plus separate out-of-admission subclass/list and patched setter diagnostic, not generic proof that instrumentation equals ordinary native trace'},
   'drop_parent_minimal_probe':{'page_initial':[False,None],'request_members':['A'],'retrieval':nobs(s1,'get_retrieval_candidates'),'pool':nobs(s1,'get_search_pool')},
   'search_filter_mutation_minimal_probe':{'structural_page':[True,None],'original':oa,'private_filter':ob,'scope':'incoherent_prior_state_not_assumed_reachable'}}
def run():
 d,pins=load()
 SC['source_dependency_pins']={'storage_baseline':pins['storage'],'actual_models':pins['models'],'engine_caller':pins['engine'],'frontend_checker':H((Path(__file__).parent/'frontend.py').read_bytes())}
 rows=fixture();facets=['actual','drop_parent','search_indexed'];irs={k:lower(overlay(d['storage'],k),d['models']) for k in facets}
 # Baseline native complete stages and combined direct actual replay.
 g=native_classes(d['storage'],d['models']);ac,ae=action_cache(irs['actual'],g,rows)
 states=[ac.get(rowid(r))[0] for r in rows];oc={};oe={}
 for k in OBS:oc[k],oe[k]=observer_cache(irs['actual'],g,states,k)
 baseval,basedep=composed(rows,ac,oc,irs['actual']);base,_=ev.query_update({},basedep,lambda r,o:baseval[r][o])
 require(full_native_combined(irs['actual'],g,rows)==baseval,'actual combined source equality')
 results={};timings={}
 for facet,order in [('drop_parent',('full','incremental')),('search_indexed',('incremental','full'))]:
  current={}
  for mode in order:
   start=time.perf_counter_ns();d2,pins2=load();require(pins2==pins,'source pins drift')
   src=overlay(d2['storage'],facet);ir=lower(src,d2['models']);ng=native_classes(src,d2['models'])
   action_same=stage_key(ir,'add_index_page',SC)==ac.stage_key
   if mode=='incremental' and action_same:
    require(not ac.plan([rowid(r) for r in rows],ac.stage_key,SC)['missing'],'baseline rows missing')
    ca=ac;ae2={'rows':0,'reused_rows':len(rows),'same_stage':True}
   else:ca,ae2=action_cache(ir,ng,rows)
   st=[ca.get(rowid(r))[0] for r in rows];o2={};e2={}
   for k in OBS:o2[k],e2[k]=observer_cache(ir,ng,st,k,oc[k] if mode=='incremental' else None)
   val,dep=composed(rows,ca,o2,ir);new,impact=ev.query_update(base if mode=='incremental' else {},dep,lambda r,o:val[r][o])
   require(all(all(v['value']==val[r][o] for o,v in z.items()) for r,z in new.items()),'generic selective update differs')
   direct=full_native_combined(ir,ng,rows) if mode=='full' else None
   if direct is not None:require(direct==val,'full direct source vs composed')
   elapsed=(time.perf_counter_ns()-start)/1e6
   current[mode]={'action':ae2,'observer':e2,'table_sha256':digest(sorted(val.items())),'values':val,'impact':impact,'combined_native_rows':len(rows) if mode=='full' else 0}
   timings[facet+'_'+mode]=elapsed
  f,i=current['full'],current['incremental'];require(f['values']==i['values'] and f['table_sha256']==i['table_sha256'],'full/inc exact table mismatch')
  # Distinguish coherent prior states from general typed structural state.
  def coherent(r):return all(flag==(parent is not None) for _,flag,parent in r[0][0])
  dif=[r for r in rows if i['values'][rowid(r)]!=baseval[rowid(r)]]
  observers={k:sum(i['values'][rowid(r)][k]!=baseval[rowid(r)][k] for r in rows) for k in OBS}
  coh=[r for r in rows if coherent(r)]
  results[facet]={'full':{k:v for k,v in f.items() if k not in ('values','impact')},
   'incremental':{k:v for k,v in i.items() if k!='values'},'observer_semantic_changes_on_structural_rows':observers,
   'changed_composed_rows':len(dif),'coherent_prior_rows':len(coh),'changed_coherent_prior_rows':sum(r in dif for r in coh),
   'coherent_observer_changes':{k:sum(i['values'][rowid(r)][k]!=baseval[rowid(r)][k] for r in coh) for k in OBS},
   'semantic_stage_changes':[k for k in irs['actual'] if irs['actual'][k]['semantic_key']!=irs[facet][k]['semantic_key']],
   'source_raw_sha256':H(overlay(d['storage'],facet).encode())}
 controls={}
 for f in ('alias_escape','unqualified_exception'):
  try:lower(overlay(d['storage'],f),d['models'])
  except ValueError as e:controls[f]=str(e)
  else:raise ValueError('unsupported source accepted')
 return {'schema':'SBS.PythonOwnerLifecycle.1','pins':pins,'generic_evidence_sha256':H((PRE/'evidence.py').read_bytes()),'source_ir':irs,'source_schema':schema(d['storage'],d['models']),
  'scope':SC,'source_actual_caller':source_index(d),'source_initialization_setup':setup_proof(d),'fixture_rows':len(rows),'baseline':{'action':ae,'observers':oe,'combined_native_rows':len(rows),'table_sha256':digest(sorted(baseval.items()))},
  'variants':results,'direct_native_probes':probes(d,irs),'controls':controls,
  'claim':'actual PageStore isolated methods, exact finite state/ref identity observations; journal order source-derived, not native instrumentation; no whole engine/IO/async or production guarantee'},timings
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--timings');a=p.parse_args();s,t=run()
 if a.timings:Path(a.timings).write_text(json.dumps(t,indent=2,sort_keys=True))
 print(json.dumps(s,indent=2,sort_keys=True))
