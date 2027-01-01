"""Exact fixed-leaf/historical projection, independent from source JS replay."""
from itertools import product
from fractions import Fraction
from collections import deque
def merge(b,l,e):
 # A changed local coordinate wins, with exact-value coincidence dropping the conflict.
 return tuple(v if v!=p else w for p,v,w in zip(b,l,e)), any(v!=p and w!=p and v!=w for p,v,w in zip(b,l,e))
def safe(v,cap=10):return all(x>=0 for x in v) and v[1]>=1 and sum(v)<=cap
def support(b,l):return frozenset(i for i,(x,y) in enumerate(zip(b,l)) if x!=y)
def closed_merge(initial_base,initial_local,externals):
 b,l=initial_base,initial_local
 for e in externals:
  l,c=merge(b,l,e);b=e
 yield l
def projected(initial_base,initial_local,externals):
 # M_t = M_0 minus coordinates where any authoritative incoming equals the authored value.
 M=support(initial_base,initial_local)
 if not externals:return initial_local,M
 M=frozenset(i for i in M if all(e[i]!=initial_local[i] for e in externals))
 e=externals[-1]
 return tuple(v if i in M else e[i] for i,v in enumerate(initial_local)),M
def bound_history(hist,i,g,eps,H):
 lo=max(0,i-H);hi=min(len(hist)-1,i+H)
 vals=hist[lo:hi+1]
 bad=[abs(j-i) for j,h in enumerate(hist) if abs(h-g)>eps]
 return (min(vals),max(vals),min(bad) if bad else None)
def bfs_history(hist,i,g,eps,H):
 seen={i};cur={i};first=0 if abs(hist[i]-g)>eps else None
 for k in range(1,H+1):
  cur={max(0,min(len(hist)-1,x+a)) for x in cur for a in [-1,1]}
  seen|=cur
  if first is None and any(abs(hist[x]-g)>eps for x in cur):first=k
 bad=[abs(j-i) for j in range(len(hist)) if abs(hist[j]-g)>eps]
 assert first==(min(bad) if bad and min(bad)<=H else None)
 vals=[hist[j] for j in seen]
 return min(vals),max(vals)
def wave_model(actions,retain=True):
 # single source fixture; all other fields fixed; asset observation and persisted actual
 # are deliberately independent, acknowledgements explicitly injected by the harness.
 a=None;b=0;g=0;s=0;hist=[];i=-1;publ=False;conf=False;key=None;gesture=None
 def status():return dict(asset=a,base=b,gain=g,saved=s,hist=hist[:],idx=i,pub=publ,conf=conf,
  dirty=a is not None and g!=s,revisionConflict=a is not None and (conf or float(a[0])!=b))
 out=[]
 for op,arg in actions:
  if op=='asset':
   a=arg
   now=tuple(a) if a is not None else None
   # source key in fixture encodes only revision (asset identity fixed); gain changes without revision
   # is forbidden in ordinary cases; separate collision case tested.
   now=None if a is None else a[0]
   if now!=key:
    old=key;key=now
    same=a is not None and old is not None
    if same and (g!=s or publ or conf):pass
    elif same and retain and g==a[1]:b=float(a[0]);s=g
    else:
     b=float(a[0]) if a is not None else 0;conf=False
     g=a[1] if a is not None else 0;s=g;hist=[g];i=0;gesture=None
  elif op=='reload':
   if a is not None and arg is not None and (len(arg)<3 or arg[2]!='missing'):
    a=arg[:2];key=a[0];b=float(a[0]);conf=False;g=a[1];s=g;hist=[g];i=0;gesture=None
  elif op=='reset':
   b=float(a[0]) if a is not None else 0;conf=False;g=a[1] if a is not None else 0;s=g;hist=[g];i=0;gesture=None
  elif op=='gain':
   g=max(-2400,min(1200,arg))
   if gesture is None and (i<0 or g!=hist[i]):hist=hist[:i+1]+[g];i=len(hist)-1
  elif op=='undo' and i>0:i-=1;g=hist[i]
  elif op=='redo' and i>=0 and i<len(hist)-1:i+=1;g=hist[i]
  elif op=='revert':
   g=s
   if gesture is None and (i<0 or g!=hist[i]):hist=hist[:i+1]+[g];i=len(hist)-1
  elif op=='pub':publ=arg
  elif op=='ack' and publ:b=float(arg);conf=False
  elif op=='conf':conf=True
  elif op=='mark':
   if publ and a is not None and not conf and float(a[0])==b and g==a[1]:
    s=g
    if not retain:hist=[g];i=0
    gesture=None
  elif op=='begin':
   if gesture is None:gesture=g
  elif op=='cancel':
   if gesture is not None:g=gesture;gesture=None
  elif op=='end':
   if gesture is not None:
    start=gesture;gesture=None
    if start!=g and (i<0 or g!=hist[i]):hist=hist[:i+1]+[g];i=len(hist)-1
  out.append(status())
 return out
