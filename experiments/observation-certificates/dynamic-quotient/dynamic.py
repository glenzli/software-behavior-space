"""Generic finite reference/topology relation for exact future-Boolean queries.
Universal result is the written theorem, not finite enumeration.
"""
from dataclasses import dataclass
from collections import deque
from itertools import product
@dataclass(frozen=True)
class Top:
 visible:frozenset
 mapping:tuple
@dataclass(frozen=True)
class State:
 top:Top
 bad:frozenset
DOOM='DOOMED'
def top(v,m):return Top(frozenset(v),tuple(sorted(m.items())))
def target(t,keys):
 m=dict(t.mapping);return frozenset(m[k] for k in keys if k in m)
def parts(t,A):
 R=t.visible-A
 P=R & frozenset(dict(t.mapping).values())
 return P,R-P
def quotient(s,A):
 P,U=parts(s.top,A)
 return s.bad&A,DOOM if s.bad&U else s.bad&P
def observed(s):return not bool(s.bad&s.top.visible)
def read_q(t,q):
 a,b=q
 return not (a&t.visible) and b!=DOOM and not b
def topology_step(t,a,ids):
 op,x=a;v=t.visible;m=dict(t.mapping)
 if op=='index':return t
 if op=='add':return top(v|{x},{**m,ids[x]:x})
 if op=='fresh':
  # Ordinary fresh coherent ref never aliases tracked references;
  # its key shadows an old tracked mapping but it is not tracked itself.
  m.pop(x,None);return top(v,m)
 if op=='clear':return top((),{})
 raise ValueError(a)
def step(s,a,ids):
 new=topology_step(s.top,a,ids)
 return State(new,s.bad-target(s.top,a[1]) if a[0]=='index' else s.bad)
def quotient_step(t,q,a,ids,A):
 x,y=q;new=topology_step(t,a,ids);P,U=parts(t,A);Pn,Un=parts(new,A)
 if a[0]=='index':
  T=target(t,a[1]);return new,(x-T,DOOM if y==DOOM else y-T)
 if a[0]=='clear':return new,(x,frozenset())
 assert Pn<=P and U<=Un
 if y==DOOM or y&(P-Pn):return new,(x,DOOM)
 return new,(x,y&Pn)
def subsets(xs):
 xs=tuple(sorted(xs))
 for bits in product((False,True),repeat=len(xs)):
  yield frozenset(x for x,b in zip(xs,bits) if b)
def alphabet(keys,A):
 return [('index',tuple(sorted(q))) for q in subsets(keys)]+[('add',a) for a in sorted(A)]+[('fresh',k) for k in sorted(keys)]+[('clear',None)]
def qenc(q):
 x,y=q;return (tuple(sorted(x)),DOOM if y==DOOM else tuple(sorted(y)))
def senc(s):return (tuple(sorted(s.top.visible)),s.top.mapping,tuple(sorted(s.bad)))
def explore(t,X,A,ids,actions,limit=2500):
 """Exact finite graph of this fixture; no proof of universal formula asserted."""
 initial=[State(t,D) for D in subsets(X)]
 todo=deque(initial);seen={s:i for i,s in enumerate(initial)};order=list(initial)
 transitions=[];edge_checks=0
 while todo:
  s=todo.popleft();assert seen[s]==len(transitions)
  q=quotient(s,A);assert observed(s)==read_q(s.top,q);row=[]
  for a in actions:
   n=step(s,a,ids);t2,q2=quotient_step(s.top,q,a,ids,A)
   assert n.top==t2 and q2==quotient(n,A);edge_checks+=1
   if n not in seen:
    if len(order)>=limit:raise RuntimeError('small fixture cap exceeded')
    seen[n]=len(order);order.append(n);todo.append(n)
   row.append(seen[n])
  transitions.append(tuple(row))
 # Coarsest deterministic finite horizon equivalence, common action alphabet.
 def assign(signatures):
  reg={};out=[]
  for sig in signatures:
   if sig not in reg:reg[sig]=len(reg)
   out.append(reg[sig])
  return out
 cls=assign([observed(s) for s in order]);counts=[];max_h=30
 for h in range(max_h):
  counts.append({'horizon':h,'initial_classes':len(set(cls[:len(initial)])),'reachable_graph_classes':len(set(cls))})
  nex=assign([(observed(s),tuple(cls[j] for j in successors)) for s,successors in zip(order,transitions)])
  if nex==cls:break
  cls=nex
 else:raise RuntimeError('partition did not stabilize')
 # All initial states share same topology. Whole reachable graph can have
 # more coincidences between different topologies; theorem does not claim
 # topology quotient minimal across those.
 qgroup={};hgroup={}
 for s,c in zip(initial,cls):
  q=qenc(quotient(s,A));qgroup.setdefault(q,set()).add(c);hgroup.setdefault(c,set()).add(q)
 assert all(len(z)==1 for z in qgroup.values()) and all(len(z)==1 for z in hgroup.values())
 P,U=parts(t,A);formula=2**len(A)*(2**len(P)+bool(U));assert len(qgroup)==formula
 return {'states':len(order),'edges':edge_checks,'actions':len(actions),'initial_flag_masks':len(initial),'initial_exact_classes':formula,
  'P':sorted(P),'U':sorted(U),'A':sorted(A),'horizon_partition':counts,
  'class_membership':[(sorted(s.bad),qenc(quotient(s,A)),c) for s,c in zip(initial,cls)]}
def shortest_distinguish(s1,s2,ids,actions,limit=10000):
 assert s1.top==s2.top
 root=(s1,s2);work=deque([root]);parent={root:None};lab={}
 while work:
  p=work.popleft()
  if observed(p[0])!=observed(p[1]):
   w=[];cur=p
   while parent[cur] is not None:w.append(lab[cur]);cur=parent[cur]
   return list(reversed(w)),len(parent)
  for a in actions:
   nxt=tuple(step(x,a,ids) for x in p)
   if nxt not in parent:
    if len(parent)>=limit:raise RuntimeError('small pair cap exceeded')
    parent[nxt]=p;lab[nxt]=a;work.append(nxt)
 return None,len(parent)
