import sys,itertools,hashlib,json
from pathlib import Path
from dynamic import *
R=Path(__file__).resolve().parent
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
P=ARCH/'python-lifecycle';E=ARCH/'incremental-source';C=ARCH/'parametric-store'
pins=json.loads((R/'pins.json').read_text())
def verify(path,k):
 b=path.read_bytes();assert hashlib.sha256(b).hexdigest()==pins[k],(path,k);return b.decode()
if not P.exists():P=Path('/tmp/sbs-astra62-python-lifecycle-0101')
if not E.exists():E=Path('/tmp/sbs-astra62-incremental-source-0101')
if not C.exists():C=Path('/tmp/sbs-astra62-parametric-store-0101')
verify(P/'frontend.py','prior_frontend');verify(P/'case.py','prior_case')
verify(E/'evidence.py','evidence');verify(C/'certificate.py','prior_parametric_certificate')
sys.path[:0]=[str(C),str(P),str(E)]
from certificate import qualify,proof_keys
from case import native_classes,page,idx
from evidence import boundary,digest
ROOT=Path.home()/'lab/paged-context/paged_context'
storage=verify(ROOT/'storage.py','storage');models=verify(ROOT/'models.py','models')
cert=qualify(storage,models)
assert cert['coherence_action'] and cert['comparison']=='coherence_equivalent' and cert['coarsest_repair_quotient_admitted']
assert cert['rule']['owner_map']=='pages_by_id' and cert['rule']['owner_tail_list']=='index_pages'
classes=native_classes(storage,models)
# Bind structural source premises, not the prior mixed-coherence proof's
# coherent-incoming assumption (this query admits arbitrary incoming flags).
structural_keys={'index':digest(cert['rule']),'clear':digest(cert['fresh_epoch']),'add_page_empty_keywords':digest(cert['add_page_cut']),'observer_filters':digest(cert['observers']),'model_schema':cert['model_schema_sha256']}
# Four independently specified finite-topology fixtures. X includes hidden refs.
FIX={
 'reinsert_alias':{'X':'rsa','A':'sa','ids':{'r':'old','s':'k','a':'k'},'visible':'rs','M':{'old':'r','k':'r'}},
 'unreachable_and_overwrite':{'X':'rua','A':'a','ids':{'r':'rkey','u':'u','a':'rkey'},'visible':'ru','M':{'rkey':'r'}},
 'all_reinsertable':{'X':'rs','A':'rs','ids':{'r':'k','s':'k'},'visible':'rs','M':{}},
 'hidden_uninsertable':{'X':'h','A':'','ids':{'h':'hidden'},'visible':'','M':{'hidden':'h'}},
}
def data(d):
 X,A=frozenset(d['X']),frozenset(d['A']);t=top(d['visible'],d['M']);ids=d['ids']
 keys=frozenset(dict(t.mapping))|frozenset(ids[r] for r in A)
 return t,X,A,ids,alphabet(keys,A)
def native(t,X,A,ids,D,word):
 # All reference records are preallocated synthetic ordinary dataclasses.
 # The actual store is an isolated original class. We retain refs in harness
 # across clear to make the admitted reinsert action explicit.
 s=classes['PageStore']();rr={r:page(classes,ids[r],r in D,None) for r in sorted(X)}
 s.pages[:]=[rr[r] for r in sorted(t.visible)];s.pages_by_id.update({k:rr[r] for k,r in t.mapping})
 inv={id(q):r for r,q in rr.items()}
 def inspect():
  visible=frozenset(inv[id(q)] for q in s.pages if id(q) in inv)
  mp={k:inv[id(q)] for k,q in s.pages_by_id.items() if id(q) in inv}
  bad=frozenset(r for r,q in rr.items() if q.indexed!=(q.parent_index_id is not None))
  u=s.get_retrieval_candidates();v=s.get_search_pool()[1]
  good=len(u)==len(v) and all(a is b for a,b in zip(u,v))
  assert all(q.indexed==(q.parent_index_id is not None) for q in s.pages if id(q) not in inv),'fresh incoherent'
  return State(top(visible,mp),bad),good
 ref=State(t,D);h=[]
 assert inspect()==(ref,observed(ref))
 for n,a in enumerate(word):
  op,x=a
  if op=='index':s.add_index_page(idx(classes,'repair-'+str(n),x))
  elif op=='add':s.add_page(rr[x])
  elif op=='clear':s.clear()
  elif op=='fresh':s.add_page(page(classes,x,False,None))
  else:raise ValueError(a)
  ref=step(ref,a,ids);got=inspect();assert got==(ref,observed(ref)),(senc(ref),got)
  h.append((senc(ref),got[1]))
 return h
def mech_words(t,A,ids,actions):
 words=[()]+[(a,) for a in actions]
 allidx=next(a for a in actions if a[0]=='index' and len(a[1])==max(len(x[1]) for x in actions if x[0]=='index'))
 for a in sorted(A):
  ins=('add',a);r=('index',(ids[a],))
  words+=[(('clear',None),ins),(ins,r),(allidx,('clear',None),ins),(('fresh',ids[a]),ins,r)]
 for k in dict(t.mapping):words+=[(('fresh',k),('index',(k,))),(('fresh',k),allidx,('clear',None))]
 # Native loops also test input duplicates/missing outside abstract alphabet.
 words+=[(('index',tuple(allidx[1])+tuple(allidx[1])+('synthetic-missing',)),)]
 return words
def latency_family(m):
 A=frozenset('a'+str(i) for i in range(m));X=A|{'r'};ids={**{a:'k' for a in sorted(A)},'r':'b'}
 t=top(X,{'b':'r'});acts=alphabet({'b','k'},A)
 s1=State(t,A);s2=State(t,A|{'r'})
 w,count=shortest_distinguish(s1,s2,ids,acts)
 assert len(w)==2*m,(m,w)
 n1=native(t,X,A,ids,A,w);n2=native(t,X,A,ids,A|{'r'},w)
 assert [x[1] for x in n1[:-1]]==[x[1] for x in n2[:-1]] and n1[-1][1]!=n2[-1][1]
 return {'m':m,'shortest':len(w),'witness':w,'search_states_discovered':count,'native_good_sequences':[[x[1] for x in h] for h in (n1,n2)]}
def old_alias():
 # Actual get_search_pool returns fresh Page list with old refs. Each subset
 # can be repaired then owner clear, yielding identical current topology and
 # D=A∩bad empty, but distinct old per-reference observations.
 names=tuple('p'+str(i) for i in range(4));A=frozenset(names)
 observed_histories=[];global_bits=set();keys={}
 for S in subsets(names):
  s=classes['PageStore']();rr={r:page(classes,r,False,None) for r in names}
  for r in names:s.add_page(rr[r])
  _,held=s.get_search_pool()
  assert all(a is rr[r] for a,r in zip(held,names))
  before=[(p.indexed,p.parent_index_id) for p in held]
  s.add_index_page(idx(classes,'repair',tuple(sorted(S))));s.clear()
  assert not s.pages and not s.pages_by_id and not s.index_pages
  D={r for r,q in rr.items() if q.indexed!=(q.parent_index_id is not None)}
  assert not D
  changed=tuple(r for r,p,b in zip(names,held,before) if (p.indexed,p.parent_index_id)!=b)
  assert frozenset(changed)==S
  k=State(top((),{}),frozenset(D));q=qenc(quotient(k,A));keys.setdefault(q,[]).append(changed)
  observed_histories.append(changed);global_bits.add(bool(changed))
 assert len(keys)==1 and len(set(observed_histories))==2**len(names) and len(global_bits)==2
 # Reinsert after clear can newly affect an old observer, while current
 # coherence bit remains zero in either history.
 s=classes['PageStore']();r=page(classes,'r',False,None);s.add_page(r);held=s.get_search_pool()[1]
 s.clear();s.add_page(r);s.add_index_page(idx(classes,'new',['r']))
 assert held[0] is r and held[0].parent_index_id=='new'
 # For a different query on an arbitrary held record (actual get_pages_by_ids),
 # endpoint equality can recover while ever-changed is true.
 s=classes['PageStore']();r=page(classes,'r',True,'x');s.add_page(r);p=s.get_pages_by_ids(['r'])[0]
 start=(p.indexed,p.parent_index_id)
 s.add_index_page(idx(classes,'y',['r']));mid=(p.indexed,p.parent_index_id)
 s.add_index_page(idx(classes,'x',['r']));end=(p.indexed,p.parent_index_id)
 assert start==end and mid!=start and p is r
 return {'n':len(names),'identical_current_quotients':len(keys),'distinct_old_per_ref_answer_vectors':len(set(observed_histories)),
   'distinct_global_old_unchanged_answers':len(global_bits),'histories':observed_histories,'reinsert_changes_held_record':True,
   'arbitrary_record_endpoint_vs_ever_changed':{'start':start,'mid':mid,'end':end,'same_endpoint':start==end,'ever_changed':mid!=start}}
def main():
 fit={};records=[]
 for k,d in FIX.items():
  t,X,A,ids,actions=data(d)
  f=explore(t,X,A,ids,actions)
  words=mech_words(t,A,ids,actions)
  for D in subsets(X):
   for w in words:
    h=native(t,X,A,ids,D,w);records.append((k,sorted(D),w,h))
  f['native_words']=len(words)*2**len(X)
  f['native_steps']=sum(len(w) for w in words)*2**len(X)
  fit[k]=f
 # An explicit fixed-map equivalent pair broken by dynamic reinsert:
 # map empty, both have an unreachable inconsistency; after clear+add r
 # query separates by reference-state history.
 d=FIX['all_reinsertable'];t,X,A,ids,actions=data(d)
 word=(('clear',None),('add','r'))
 a=native(t,X,A,ids,frozenset({'r'}),word);b=native(t,X,A,ids,frozenset({'s'}),word)
 assert a[-1][1]!=b[-1][1]
 result={'pins':pins,'source_dependencies':structural_keys,'prior_rule_provenance_only':proof_keys(cert),
 'source_cut':{'index':cert['rule'],'clear':cert['fresh_epoch'],'add_page':cert['add_page_cut'],'observers':cert['observers']},
 'boundary':boundary('dynamic-alias-query','actual PageStore AST; written dynamic quotient argument',structural_keys,
  {'tracked_finite':True,'insertable_finite_known':True,'arbitrary_incoming_flags':True,'fresh_external_records_coherent_distinct':True,'ordinary_typed_atomic_normal_actions':True},
  ['current two Page reference filters equal','old Page frame separate'],['unqualified input/async/exception behaviors','unbounded potentially inconsistent fresh refs','cross-topology minimum','general proof not kernel checked']),
 'finite_graph_fixtures':fit,'native_word_count':len(records),'native_word_table_sha256':digest(sorted(records,key=lambda z:json.dumps(z,sort_keys=True,separators=(',',':'),ensure_ascii=False))),
 'horizon_lower_bound_family':[latency_family(m) for m in (1,2,3,4)],
 'fixed_map_quotient_broken':{'initial_bad_sets':[['r'],['s']],'old_fixed_map_class':'DOOMED','dynamic_word':word,'native_good':[[x[1] for x in h] for h in (a,b)]},
 'old_alias':old_alias(),'parametric_examples':[{'A':a,'P':p,'U':u,'classes':str((2**a)*(2**p+int(u>0)))} for a,p,u in [(0,2,98),(20,2,98),(100,0,0),(100,10,50)]],
 'mechanism_not_universal_proof':True}
 print(json.dumps(result,sort_keys=True,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
