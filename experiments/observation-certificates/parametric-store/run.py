import sys,ast,copy,itertools,json,hashlib
from pathlib import Path
from collections import Counter
R=Path(__file__).resolve().parent
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
P=ARCH/'python-lifecycle'
E=ARCH/'incremental-source'
pins=json.loads((R/'pins.json').read_text())
def verify(path,k):
 b=path.read_bytes();assert hashlib.sha256(b).hexdigest()==pins[k],(path,k);return b.decode()
if not P.exists():P=Path('/tmp/sbs-astra62-python-lifecycle-0101')
if not E.exists():E=Path('/tmp/sbs-astra62-incremental-source-0101')
verify(P/'frontend.py','prior_frontend');verify(P/'case.py','prior_case');verify(E/'evidence.py','evidence')
sys.path.insert(0,str(P));sys.path.insert(0,str(E))
from frontend import require,digest,lower,Runtime,Ref
from case import native_classes,page,idx
from evidence import compare_boundaries,boundary
from certificate import qualify,proof_keys,keyed_overwrite_append
ROOT=Path.home()/'lab/paged-context/paged_context'
storage=verify(ROOT/'storage.py','storage');models=verify(ROOT/'models.py','models')
cert=qualify(storage,models)
require(cert['mixed_invariant_admitted'] and cert['coarsest_repair_quotient_admitted'],'actual source proof rule not admitted')
classes=native_classes(storage,models)
# Arbitrary identity alias examples, not production states. Page r0 and r1
# share display id intentionally; all observations use identity not ==.
FIXTURES={
 'alias_all':{'order':['r0','r1','r0'],'map':{'a':'r0','alias':'r0','b':'r1','hidden':'r2'}},
 'unreachable':{'order':['r0','r1','r0'],'map':{'a':'r0','alias':'r0','hidden':'r2'}},
 'empty_order':{'order':[],'map':{'hidden':'r2'}},
 'empty_map':{'order':['r0','r1'],'map':{}},
}
FIELDS=('indexed','parent_index_id')
NAMES=('r0','r1','r2')
# Action record ref, id, arbitrary ordered member list. Same reference repeats
# only with identical record payload.
ACT={
 'X':{'id':'x','page_ids':['a','missing','alias','b','hidden']},
 'Y':{'id':'y','page_ids':['b','a','a']},
 'Z':{'id':'z','page_ids':[]},
 'W':{'id':'w','page_ids':['missing','missing']},
 'L':{'id':'long','page_ids':['alias','missing','b','a','hidden']*8},
 # same parent string as X but distinct IndexPage object
 'Q':{'id':'x','page_ids':['a']}
}
WORDS=[(),('X',),('Y',),('Z',),('W',),('L',),('X','Y'),('Y','X'),
       ('X','X'),('Q','X'),('X','Z','Y'),('L','Y','L','Z'),('X','Y')*8]
def merge(s,t):
 # This operation is generic for the admitted overwrite+append shape.
 # Right-bias applies on touched referents; appended reference order matters.
 return ({**s[0],**t[0]},s[1]+t[1])
def action(rule,mp,ref,arg):
 lookup=[mp[k] for k in arg[rule['input_list_field']] if k in mp]
 vals={k:(v[1] if v[0]=='lit' else arg[v[2]]) for k,v in rule['updates']}
 return ({r:vals for r in lookup},[ref]),lookup
def summary(rule,mp,word,acts=ACT):
 s=({},[]);trace=[]
 for ref in word:
  a,lookup=action(rule,mp,ref,acts[ref]);s=merge(s,a)
  trace.extend((r,k,v) for r in lookup for k,v in a[0][r].items())
  trace.append(('append',ref))
 return s,trace
def initial_flags(bits):
 return {r:{'indexed':f,'parent_index_id':p} for r,(f,p) in zip(NAMES,bits)}
def flag_options():
 return itertools.product(((False,None),(False,'old'),(True,None),(True,'old')),repeat=3)
def get_obs(order,flags):
 return ([r for r in order if not flags[r]['indexed']], [r for r in order if flags[r]['parent_index_id'] is None])
def disagreement(order,flags):
 return {r for r in order if flags[r]['indexed']!=(flags[r]['parent_index_id'] is not None)}
def native_heap(shape,flags,cls=classes):
 s=cls['PageStore']()
 rec={r:page(cls,'duplicate' if r in ('r0','r1') else 'hidden',v['indexed'],v['parent_index_id']) for r,v in flags.items()}
 s.pages[:]=[rec[r] for r in shape['order']];s.pages_by_id.update({k:rec[r] for k,r in shape['map'].items()})
 return s,rec
def inspect(s,rec,ix):
 inv={id(v):k for k,v in rec.items()}
 ids={id(v):k for k,v in ix.items()}
 a=s.get_retrieval_candidates();b= s.get_search_pool()[1]
 return {'fields':{r:{'indexed':x.indexed,'parent_index_id':x.parent_index_id} for r,x in rec.items()},
         'page_order':[inv[id(x)] for x in s.pages],'map':{k:inv[id(v)] for k,v in s.pages_by_id.items()},
         'append_refs':[ids[id(x)] for x in s.index_pages],
         'observers':([inv[id(x)] for x in a],[inv[id(x)] for x in b])}
def expected(shape,flags,s):
 f={r:{**v,**s[0].get(r,{})} for r,v in flags.items()}
 return {'fields':f,'page_order':shape['order'],'map':shape['map'],'append_refs':s[1],'observers':get_obs(shape['order'],f)}
def native_row(shape,flags,word,acts=ACT,cls=classes):
 s,rec=native_heap(shape,flags,cls)
 ix={k:idx(cls,v['id'],v['page_ids']) for k,v in acts.items()}
 slots={k:getattr(s,k) for k in ('pages','pages_by_id','index_pages','keyword_index','theme_index')}
 unrelated={r:(q.content,q.summary,tuple(q.keywords),q.timestamp,q.id,q.is_pivot) for r,q in rec.items()}
 for a in word:s.add_index_page(ix[a])
 require(all(getattr(s,k) is v for k,v in slots.items()),'unexpected owner rebind')
 require(unrelated=={r:(q.content,q.summary,tuple(q.keywords),q.timestamp,q.id,q.is_pivot) for r,q in rec.items()},'unrelated record changed')
 require(all(tuple(ix[k].page_ids)==tuple(v['page_ids']) and ix[k].id==v['id'] for k,v in acts.items()),'input changed')
 return inspect(s,rec,ix)
def ir_trace(shape,flags,word,acts=ACT):
 # Independently execute prior qualified generic heap IR and compare source
 # write journal including duplicate writes. No tracing hooks in native oracle.
 h={'store':{k:Ref(k) for k in ('pages','pages_by_id','index_pages','keyword_index','theme_index')},
    'pages':[Ref(r) for r in shape['order']], 'pages_by_id':{k:Ref(v) for k,v in shape['map'].items()},
    'index_pages':[],'keyword_index':{},'theme_index':{}}
 for r,v in flags.items():h[r]=dict(v)
 for k,arg in acts.items():
  h['I:'+k]={'id':arg['id'],'page_ids':Ref('members:'+k)}
  h['members:'+k]=arg['page_ids']
 r=Runtime(h);m=lower(storage,models)['add_index_page']
 for a in word:r.call(m,Ref('I:'+a))
 trace=[]
 for ev in r.events:
  if ev[0]=='field_write':trace.append((ev[1],ev[2],ev[4]))
  elif ev[0]=='referent_append':trace.append(('append',ev[3][1][2:]))
  else:raise ValueError('unexpected event')
 return trace
def targetable(shape):
 R=set(shape['order']);P=R&set(shape['map'].values());U=R-P
 return R,P,U
def minimal_quotient(shape):
 R,P,U=targetable(shape);p=sorted(P);rr=sorted(R);signatures={};classes={};native_probes=0
 # A completely symbolic proof for arbitrary R,P is in REPORT. Here check
 # each mechanism over tiny fixture, all disagreement masks and all repair subsets.
 for bits in itertools.product((False,True),repeat=len(rr)):
  D={r for r,b in zip(rr,bits) if b}
  flags={r:{'indexed':r in D,'parent_index_id':None} for r in NAMES}
  q='DOOMED' if D&U else tuple(sorted(D&P))
  values=[]
  for mask in itertools.product((False,True),repeat=len(p)):
   T={r for r,b in zip(p,mask) if b}
   keys=[next(k for k,v in shape['map'].items() if v==r) for r in sorted(T)]
   acts={'one':{'id':'new','page_ids':keys}}
   out=native_row(shape,flags,('one',),acts)
   good=out['observers'][0]==out['observers'][1]
   require(good==(not (D-T)),'quotient safety formula mismatch')
   values.append(good);native_probes+=1
  sign=tuple(values)
  signatures.setdefault(sign,set()).add(q)
  classes.setdefault(q,set()).add(sign)
 require(all(len(v)==1 for v in signatures.values()) and all(len(v)==1 for v in classes.values()),'quotient not exact at fixture')
 formula=2**len(P)+int(bool(U))
 require(len(signatures)==formula,'quotient class formula mismatch')
 return {'refs':rr,'targetable':p,'unreachable':sorted(U),'concrete_disagreement_states':2**len(R),'coarsest_classes':formula,'native_comparisons':native_probes,
  'formula':'2^|P| + 1_{U nonempty}; all doomed states one class; otherwise exactly D subset P'}
def overlays():
 s=storage;lines=s.splitlines(True)
 target='                p.parent_index_id = index_page.id\n'
 require(s.count(target)==1,'controlled assignment anchor')
 drop=s.replace(target,'',1)
 fals=s.replace('                p.indexed = True\n','                p.indexed = False\n',1)
 obs=s.replace('p.parent_index_id is None','not p.indexed',1)
 # Remove missing-key guard but preserve actual field writes and append.
 unguard=s.replace('            if pid in self.pages_by_id:\n                p = self.pages_by_id[pid]\n                p.indexed = True\n                p.parent_index_id = index_page.id\n',
                   '            p = self.pages_by_id[pid]\n            p.indexed = True\n            p.parent_index_id = index_page.id\n',1)
 require(unguard!=s,'controlled guard edit')
 tail='        self.index_pages.append(index_page)\n'
 require(s.count(tail)==1,'append anchor')
 # Move the exact original tail into the guarded body in the private source.
 tail_in=''.join('' if x==tail else x+('                self.index_pages.append(index_page)\n' if x==target else '') for x in lines)
 require(tail_in!=s,'controlled tail edit')
 return {'drop_parent':drop,'false_index':fals,'same_filter':obs,'drop_membership_guard':unguard,'append_inside_loop':tail_in}
def mutations(base):
 out={}
 shape={'order':['r0'],'map':{'a':'r0'}}
 flags={r:{'indexed':False,'parent_index_id':None} for r in NAMES}
 acts={'one':{'id':'new','page_ids':['a']}}
 for name,src in overlays().items():
  try:q=qualify(src,models)
  except ValueError as ex:
   out[name]={'qualified':False,'reason':str(ex),'source_sha256':hashlib.sha256(src.encode()).hexdigest()};continue
  keys=proof_keys(q);changes=compare_boundaries(proof_keys(base),keys)
  cls=native_classes(src,models)
  result=native_row(shape,flags,('one',),acts,cls)
  ss,_=summary(q['rule'],shape['map'],('one',),acts)
  sf={r:{**v,**ss[0].get(r,{})} for r,v in flags.items()}
  require(result['fields']==sf,'mutant admitted generic endpoint summary mismatch')
  out[name]={'qualified':True,'coherence_action':q['coherence_action'],'mixed_invariant_admitted':q['mixed_invariant_admitted'],
    'observer_comparison':q['comparison'],'repair_quotient_admitted':q['coarsest_repair_quotient_admitted'],
    'changed_dependencies':{k:not v['reuse_semantic_boundary'] for k,v in changes.items()},
    'native_probe':result,'source_sha256':hashlib.sha256(src.encode()).hexdigest()}
 require(not out['drop_parent']['coherence_action'] and not out['false_index']['coherence_action'],'coherence mutant not rejected')
 require(out['same_filter']['changed_dependencies']=={'parametric_endpoint_summary':False,'mixed_coherence':False,'observer_equivalence_and_repair_quotient':True},'observer-only invalidation')
 require(not out['drop_membership_guard']['qualified'] and not out['append_inside_loop']['qualified'],'structural mutation admitted')
 # Concrete exceptions/trace cardinality witnesses without attempting arbitrary unsafe execution.
 u=native_classes(overlays()['drop_membership_guard'],models)
 st,rc=native_heap(shape,flags,u)
 try:st.add_index_page(idx(u,'new',('missing',)));raise AssertionError('missing guard unexpectedly accepted')
 except KeyError:out['drop_membership_guard']['native_missing_key_raises']=True
 a=native_classes(overlays()['append_inside_loop'],models)
 st,rc=native_heap(shape,flags,a)
 q=idx(a,'new',('a','a'));st.add_index_page(q)
 out['append_inside_loop']['native_append_count_for_two_repeats']=len(st.index_pages)
 return out
def mixed_probe():
 s=classes['PageStore']();r=page(classes,'dup',False,None);b=page(classes,'dup',True,'older')
 s.add_page(r);oldp=s.pages;oldm=s.pages_by_id;oldi=s.index_pages
 s.add_page(b);s.add_index_page(idx(classes,'first',('dup','missing','dup')))
 # Duplicate logical id: actual map points b, earlier r remains unchanged.
 require(r.indexed is False and r.parent_index_id is None and b.parent_index_id=='first','duplicate-id routing')
 require(len(oldp)==2 and oldm['dup'] is b and len(oldi)==1,'old frame')
 s.clear();require(s.pages is not oldp and s.pages_by_id is not oldm and s.index_pages is not oldi,'clear did not rebind')
 require(len(oldp)==2 and len(oldi)==1 and oldm['dup'] is b,'clear mutated old containers')
 # Reinsert old r: clear stopped future owner traversal of old lists, but
 # a held record can become reachable again absent a no-reinsertion contract.
 s.add_page(r);s.add_index_page(idx(classes,'after',('dup',)))
 require(oldp[0] is r and r.indexed and r.parent_index_id=='after','reinserted external reference should mutate')
 count=0
 for cycle in range(12):
  s.add_page(page(classes,'p'+str(cycle),False,None));count+=1
  s.add_index_page(idx(classes,'i'+str(cycle),['p'+str(cycle)]*9+['missing']));count+=1
  if cycle%3==2:s.clear();count+=1
  p=s.get_retrieval_candidates();q=s.get_search_pool()[1]
  require(len(p)==len(q) and all(a is b for a,b in zip(p,q)),'mixed invariant probe mismatch')
 return {'extra_actions':count,'old_list_identity_detached':True,'old_alias_reinserted_changed':True,'duplicate_logical_id_routes_latest_ref':True,'coherent_observer_identity_match':True}
def main():
 rt=[];counts=Counter();qproofs={};trace_witness={}
 for name,shape in FIXTURES.items():
  qproofs[name]=minimal_quotient(shape)
  R,P,U=targetable(shape)
  for bits in flag_options():
   flags=initial_flags(bits);D=disagreement(shape['order'],flags)
   for w in WORDS:
    ss,tr=summary(cert['rule'],shape['map'],w)
    exp=expected(shape,flags,ss);out=native_row(shape,flags,w)
    require(exp==out,'parametric model/native endpoint mismatch')
    d1=disagreement(shape['order'],out['fields'])
    require(d1==D-set(ss[0]),'residual disagreement')
    require((out['observers'][0]==out['observers'][1])==(not d1),'comparison identity lemma')
    # Independent grouping of arbitrary finite action word. Rule proof is
    # associativity, this checks its operational implementation.
    cut=len(w)//2;l,_=summary(cert['rule'],shape['map'],w[:cut]);r,_=summary(cert['rule'],shape['map'],w[cut:])
    require(merge(l,r)==ss,'summary composition')
    counts[name]+=1;counts['native_endpoint']+=1
    rt.append((name,bits,w,digest(out)))
  # Small independent IR event witness for each word (trace, not native).
  for w in WORDS:
   f=initial_flags(((False,None),(True,'old'),(False,None)))
   _,tr=summary(cert['rule'],shape['map'],w)
   require(ir_trace(shape,f,w)==tr,'IR trace composition mismatch');counts['trace_ir']+=1
 # Endpoint projections can erase within-loop repeated writes; full input
 # record member lists differ, so do not call those full-state identical.
 shape=FIXTURES['alias_all'];flg=initial_flags(((False,None),(False,None),(False,None)))
 single={'R':{'id':'same','page_ids':['a']}}
 repeat={'R':{'id':'same','page_ids':['a','alias','a']}}
 a,ta=summary(cert['rule'],shape['map'],('R',),single);b,tb=summary(cert['rule'],shape['map'],('R',),repeat)
 require(a==b and ta!=tb,'trace-loss witness')
 require(native_row(shape,flg,('R',),single)==native_row(shape,flg,('R',),repeat),'projected endpoint witness')
 x,_=summary(cert['rule'],shape['map'],('X','Y'));y,_=summary(cert['rule'],shape['map'],('Y','X'))
 require(x[0]['r0']['parent_index_id']!=y[0]['r0']['parent_index_id'],'noncommutative last-writer witness')
 trace_witness={'same_projected_endpoint':a,'one_write_list_trace':ta,'repeated_member_list_trace':tb,'same_full_heap_claim':False,
   'noncommutative_parent_order':{'XY':x[0]['r0']['parent_index_id'],'YX':y[0]['r0']['parent_index_id']},
   'noncommutative_append_order':{'XY':x[1],'YX':y[1]}}
 out={'source_pins':pins,'structural_certificate':cert,'proof_qualification_keys':proof_keys(cert),
 'proof_boundary':boundary('parametric-keyed-overwrite','typed AST matcher; written induction/theorems',proof_keys(cert),cert['assumptions'],['owner frame','last writer','observer equality residual','coarsest continuation quotient'],['no generic Python theorem','no exceptions/concurrency','no untracked alias mutation','no mechanically kernel-checked general proof']),
 'fixture_counts':dict(counts),'quotient_fixtures':qproofs,'native_table_sha256':digest(rt),'mechanism_probes_not_proof':True,
 'mutations':mutations(cert),'mixed_probe':mixed_probe(),'trace_witness':trace_witness,
 'symbolic_class_examples':[{'R':n,'P':p,'U':n-p,'classes':str(2**p+int(n>p))} for n,p in ((0,0),(1,0),(100,2),(100,100),(1000,20))]}
 print(json.dumps(out,ensure_ascii=False,sort_keys=True,indent=2))
if __name__=='__main__':main()
