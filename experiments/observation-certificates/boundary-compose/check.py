import itertools,math,random,tempfile,json
from pathlib import Path
from collections import Counter
from native import native,ck
from bil import Outcome,Relation,Refused,compose,equality_relation,image_certificate,fiber_query
N=22;MASTER=4;STD=tuple(range(N))
isarray=lambda x:type(x) is tuple and len(x)==2 and type(x[0]) is int and 0<=x[0]<=255 and len(x[1])==N and all(type(v) is int and 0<=v<=255 for v in x[1])
islist=lambda x:type(x) is tuple and all(type(v) is int and 0<=v<=255 for v in x)
def good(a): return 1<=len(a)<=N and a[-1]==MASTER and all(0<=x<N for x in a) and len(set(a))==len(a)
def canon(p):
 assert good(p)
 return len(p),p+tuple(x for x in STD if x not in p)
def strict(a):
 k,v=a
 return 1<=k<=N and good(v[:k]) and set(v)==set(STD)
def loose(a):
 k,v=a
 return 1<=k<=N and good(v[:k])
def out(a):
 k,v=a;return f'OK:{k}:'+','.join(map(str,v))+':'+','.join(map(str,v[:k]))
def cpp_append(w,initial=()):
 if not 1<=len(w)<=N or w[-1]!=4:return False,tuple(initial),()
 seen=set();dst=list(initial);events=[]
 for x in w:
  if x not in STD or x in seen:return False,tuple(dst),tuple(events)
  seen.add(x);dst.append(x);events.append(('local_append',x))
 return True,tuple(dst),tuple(events)
def rust_list(w):
 if not islist(w):return 'NA'
 if any(x>=N for x in w):return 'ERR:enum'
 return out(canon(w)) if good(w) else 'ERR:shape'
def fixtures():
 # Every integer-list word over a 24-value boundary alphabet through length 3,
 # plus all active count scales, more permutations/tail errors, and negative/oversize.
 vals=STD+(22,255);words=set()
 for n in range(4):words.update(itertools.product(vals,repeat=n))
 words.update([(-1,4),(256,4),(3,-1,4),(4,)*23,tuple(range(21))+ (4,4)])
 rng=random.Random(20270101)
 full=set()
 for k in range(1,N+1):
  for _ in range(6):
   rest=[x for x in STD if x!=MASTER];rng.shuffle(rest);p=tuple(rest[:k-1])+(4,)
   words.add(p)
   for a in [p[:-1]+(21,),p+(4,),p[:-1]+(255,4),p+tuple(rest[k-1:])]:words.add(a)
   v=canon(p)[1];full.add((k,v))
   tail=list(v[k:]);rng.shuffle(tail);full.add((k,p+tuple(tail)))
   for bad in (4,22,255):
    if len(tail):full.add((k,p+(bad,)+tuple(tail[1:])))
   for x in (0,23,255):full.add((x,v))
   full.add((k,(255,)+v[1:]))
   full.add((k,v[:-1]+(v[0],)))
 # Distinct counterexample of validator order and distinct valid noncanonical tail.
 c=canon((4,));full.update([c,(1,c[1][:1]+tuple(reversed(c[1][1:]))),(1,(4,)*N),(1,(4,22)+c[1][2:])])
 # All images of any successful case explicitly materialized, ensuring independent
 # finite relation image closure rather than extrapolating missing evidence.
 for a in list(full):
  if loose(a):full.add(canon(a[1][:a[0]]))
 for w in words:
  if good(w):full.add(canon(w))
 return sorted(words),sorted(full)
def count_law(n,alphabet=22):
 assert n<=alphabet
 # n=22 code and all values enum. General formula uses integer product (not float).
 rows=[]
 for k in range(1,n+1):
  prefixes=math.prod(range(n-k+1,n)) # P(n-1,k-1)
  tail=n-k
  r=math.factorial(tail)
  c=alphabet**tail
  # independent recurrence for permutation count, as a second arithmetic checker;
  # source proof of prefix/tail invariants stated separately.
  rr=1
  for j in range(2,tail+1):rr*=j
  pp=1
  for j in range(k-1):pp*=n-1-j
  cc=1
  for j in range(tail):cc*=alphabet
  ck((rr,pp,cc)==(r,prefixes,c),'count verification')
  rows.append({'active_count':k,'distinct_prefixes':prefixes,'rust_fiber':r,'engine_fiber':c,'strict_domain':prefixes*r,'loose_domain':prefixes*c,'changed_by_order':prefixes*(c-r)})
 sums={x:sum(v[x] for v in rows) for x in ('distinct_prefixes','strict_domain','loose_domain','changed_by_order')}
 ck(sums['strict_domain']==n*(math.factorial(n-1))) # Exactly each Master position over all permutations.
 ck(sums['loose_domain']-sums['strict_domain']==sums['changed_by_order'])
 return {'alphabet':alphabet,'count_including_invalid_active_count':256*alphabet**n,'by_active_count':rows,'totals':sums}
def verify():
 words,full=fixtures()
 inp=''.join('P'+' '+ ' '.join(map(str,w))+'\n' for w in words)+''.join('F '+str(k)+' '+' '.join(map(str,v))+'\n' for k,v in full)
 with tempfile.TemporaryDirectory(prefix='sbs-wave-native-') as d:
  (rr,cc),seal=native(Path(d),inp)
 rlines=rr.splitlines();clines=cc.splitlines()
 ck(len(rlines)==len(clines)==len(words)+len(full))
 counts=Counter()
 for w,rs,cs in zip(words,rlines,clines):
  ck(rs==rust_list(w),('rust wire',w,rs))
  view=out(canon(w)) if good(w) else 'ERR:shape'
  pieces=[view]
  for init in ((),(22,)):
   a,b,j=cpp_append(w,init);pieces.append(str(int(a))+':'+','.join(map(str,b)))
  ck(cs=='|'.join(pieces),('cpp wire/prefix local effect',w,cs))
  counts['wire_qml_cases']+=1
  if good(w):counts['valid_active_lists']+=1
  if cpp_append(w)[0]==False and cpp_append(w)[2]:counts['rejected_after_local_writes']+=1
  if any(x not in STD for x in w):counts['wrong_enum_or_signed_byte']+=1
 # Use common full-field record with enum tokens or integer bytes. Out-of-range Rust tokens
 # fail the explicitly modeled port type lift (native fixture reports NA; no undefined Rust enum).
 strict_rows={};loose_rows={};prefix_rows={};list_rows={}
 for x,rs,cs in zip(full,rlines[len(words):],clines[len(words):]):
  k,v=x;exp_r='NA' if any(z>=N for z in v) else out(canon(v[:k]))+'|RAW:'+','.join(map(str,v[:k])) if strict(x) else 'ERR:storage'
  exp_c=out(canon(v[:k])) if loose(x) else 'ERR:engine'
  ck(rs==exp_r and cs==exp_c,('full source',x,rs,cs,exp_r,exp_c))
  strict_rows[x]=Outcome('VALUE',canon(v[:k])) if strict(x) else Outcome('RustPort' if rs=='NA' else 'RustStorage')
  loose_rows[x]=Outcome('VALUE',canon(v[:k])) if loose(x) else Outcome('EngineShape')
  prefix_rows[x]=Outcome('VALUE',v[:k]) if strict(x) else Outcome('RustPort' if rs=='NA' else 'RustStorage')
  counts['full_field_cases']+=1
  counts['strict_values']+=strict(x);counts['engine_values']+=loose(x)
 ends={a for a in prefix_rows.values() if a.tag=='VALUE'}
 for a in ends:
  list_rows[a.value]=Outcome('VALUE',canon(a.value))
 # Second independent native equality: Rust full->wire output prefix from actual function
 # matches C++ direct effectChainFromQml(w) for these w (used explicit words).
 ck(set(list_rows)<=set(words))
 tags=frozenset({'RustPort','RustStorage','EngineShape'})
 A=Relation('rust normalize','Array22+count','Array22+count',strict_rows,isarray,isarray,tags).checked(full)
 B=Relation('engine normalize','Array22+count','Array22+count',loose_rows,isarray,isarray,tags).checked(full)
 P=Relation('rust projection','Array22+count','ActiveWire',prefix_rows,isarray,islist,tags).checked(full)
 Q=Relation('QML reconstruction','ActiveWire','Array22+count',list_rows,islist,isarray,tags).checked(list_rows)
 ck(not equality_relation(A,compose(P,Q,'rust→wire→QML canonical')),'composed actual port')
 # No normalization reordering unless domain and terminal trace also preserved.
 BA=compose(A,B,'B after A')
 AB=compose(B,A,'A after B')
 i=image_certificate(A);ck(i==image_certificate(B)==image_certificate(BA)==image_certificate(AB))
 dif=equality_relation(BA,AB)
 ck(len(dif)>0)
 domain_dif=[(x,a,b) for x,a,b in dif if b.tag=='VALUE']
 provenance_dif=[(x,a,b) for x,a,b in dif if b.tag!='VALUE']
 ck(all(not strict(x) and loose(x) and a.tag in ('RustStorage','RustPort') and b==B.rows[x] for x,a,b in domain_dif),'exact domain disagreement scope')
 ck(all(not loose(x) and a.tag in ('RustStorage','RustPort') and b.tag=='EngineShape' for x,a,b in provenance_dif),'terminal origin scope')
 ck(len(dif)==sum(not strict(x) for x in full) and len(domain_dif)==sum(loose(x) and not strict(x) for x in full))
 # Example query over same raw array, does Rust storage validator accept?
 f=fiber_query(B,strict);ck(not f['exact'])
 # After restricting to Rust valid domain this query is exact; tail order may still differ.
 g=fiber_query(B,strict,precondition=strict);ck(g['exact'])
 c=fiber_query(B,lambda x:loose(x) and x==canon(x[1][:x[0]]),precondition=strict);ck(not c['exact'])
 # Prefix observation is exact under both, even if an entire physical tail is not.
 def prefix_contains0(x):return 0 in x[1][:x[0]]
 h=fiber_query(B,prefix_contains0);ck(h['exact'])
 # Verify a compositional fiber transfer independently against the directly composed relation.
 # Intermediate classes outside first's successful reachability are excluded.
 def stage_transport(first,second,pred):
  reached={}
  for x,o in first.rows.items():
   if o.tag=='VALUE' and second.rows[o.value].tag=='VALUE':
    reached.setdefault(o.value,set()).add(pred(x))
  images={}
  for y,bs in reached.items():
   z=second.rows[y].value;images.setdefault(z,set()).update(bs)
  a={'must_true':0,'must_false':0,'mixed':0}
  for bs in images.values():a['must_true' if bs=={True} else 'must_false' if bs=={False} else 'mixed']+=1
  direct=fiber_query(compose(first,second,'fiber composed'),pred)
  ck(all(direct[k]==v for k,v in a.items()),'sequential exact fiber transfer')
  return a
 transfer1=stage_transport(P,Q,prefix_contains0);transfer2=stage_transport(B,A,strict)
 ck(transfer1['mixed']==0 and transfer2['mixed']>0)
 naive=fiber_query(A,strict,precondition=loose);ck(naive['exact'] and naive['mixed']==0)
 # Across independent typed View and Array relations, no matching row evidence or name-only linking.
 neg={}
 def refuses(k,fn):
  try:fn()
  except (Refused,ValueError):neg[k]='refused'
  else:raise RuntimeError(k)
 refuses('wrong_port',lambda:compose(A,Q,'bad'))
 qq=Relation(Q.name,Q.source,Q.target,dict(Q.rows),islist,isarray,tags);qq.rows.pop(next(iter(qq.rows)))
 refuses('missing_bridge_row',lambda:compose(P,qq,'bad'))
 refuses('hide_terminal',lambda:ck(not equality_relation(BA,AB),'terminal not same'))
 # Generic finite idempotents A,B whose composite is not idempotent, all value case;
 # shows independent idempotence isn't a sufficient law.
 typ=lambda x:isinstance(x,tuple) and len(x)==1 and x[0] in range(4)
 def map4(n,vals):return Relation(n,'four','four',{(j,):Outcome('VALUE',(v,)) for j,v in enumerate(vals)},typ,typ,frozenset()).checked([(j,) for j in range(4)])
 # A maps 0→1 and 3→2. A fixes 1,2; B maps 1→3 and fixes 0,2,3.
 a4=map4('a',(1,1,2,2));b4=map4('b',(0,3,2,3));image_certificate(a4);image_certificate(b4)
 bad4=compose(a4,b4,'b∘a')
 refuses('mere_idempotence_of_both',lambda:image_certificate(bad4))
 # Actual C++ local write: even when output data is interpreted as retaining same abstract
 # active prefix, repeated local append has a visible history and is not an erasable hop.
 before=cpp_append((0,0,4))
 ck(before==(False,(0,),(('local_append',0),)))
 refuses('partial_append_as_pure_error',lambda:ck(not before[2],'local mutation discarded'))
 # Successful appends are not state-idempotent when the destination persists.
 ok,d0,j0=cpp_append((4,));ok2,d1,j1=cpp_append((4,),d0)
 ck(ok and ok2 and d0==(4,) and d1==(4,4))
 # Arithmetic all-size proof separately from native rows. Additional brute-force small n
 # validates count recurrence as a check on indexing, not extrapolation from a test sample.
 small=[]
 for n in (2,3,4):
  strict_n=loose_n=canonical_n=0
  for k in range(1,n+1):
   for v in itertools.product(range(n),repeat=n):
    p=v[:k]
    if p[-1]==0 and len(set(p))==k:
     loose_n+=1;strict_n+=len(set(v))==n
     canonical_n+=v==p+tuple(x for x in range(n) if x not in p)
  t=count_law(n,n)['totals'];ck([strict_n,loose_n,canonical_n]==[t['strict_domain'],t['loose_domain'],t['distinct_prefixes']])
  small.append([n,strict_n,loose_n,canonical_n])
 symbolic=count_law(22,22)
 # Counterexample easier to understand than first sorted random tuple.
 x=(1,(4,)*22);ck(BA.rows[x].tag=='RustStorage' and AB.rows[x].tag=='VALUE')
 return {'counts':dict(counts),'composition':{'domain_mismatch_native_fixture_count':len(domain_dif),'both_reject_terminal_origin_mismatch':len(provenance_dif),'all_outcome_order_mismatch':len(dif),'checked_common_images_in_fixture':len(i),'same_image_different_domain_witness':{'input':x,'validate_rust_then_engine':BA.rows[x].tag,'engine_then_rust':AB.rows[x].value},'actual_rust_wire_qml_link':True,'fiber_rust_validity_after_engine_normalization':f,'fiber_rust_validity_after_engine_on_rust_precondition':g,'fiber_physical_canonical_before_after_on_rust_precondition':c,'fiber_active_zero_membership_after_engine':h,'fiber_union_Rust_prefix_then_QML':transfer1,'fiber_union_Engine_then_Rust':transfer2,'unsafe_ignoring_preimages_A_strict_query':naive,'four_point_composite_counterexample':{'x':0,'B_A':bad4.rows[(0,)].value,'B_A_twice':bad4.rows[bad4.rows[(0,)].value].value},'local_append_reject_witness':{'input':[0,0,4],'destination':before[1],'journal':before[2]},'local_append_repeated_witness':{'first':d0,'second':d1},'controls':neg},'symbolic_enum_storage':symbolic,'small_count_independent_brute':small,'evidence':seal,'scope':'native snippets, integer QML value semantics and owned vector only; no full compiler ABI, serde parsing, real application reachability, destination escaping, DSP behavior or app timing claim'}
if __name__=='__main__':print(json.dumps(verify(),indent=2,sort_keys=True))
