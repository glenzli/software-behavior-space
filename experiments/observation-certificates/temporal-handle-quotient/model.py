from collections import defaultdict
from itertools import product
from heapq import heappush,heappop
def exact_observer(rows):
 # triples (observation, required allowed-output set, capture identity).
 # A monitor that must implement some allowed action per concrete row exists
 # iff intersections of allowed outputs on each observed fiber nonempty.
 fibers={}
 for o,Q,_ in rows:
  if o not in fibers:fibers[o]=set(Q)
  else:fibers[o]&=set(Q)
 return fibers
def maximal_safe(rows):
 fibers=defaultdict(list)
 for obs,good in rows:fibers[obs].append(good)
 return {o for o,v in fibers.items() if all(v)}
def color(intervals):
 # Closed discrete intervals (birth, expiry). Reuse if previous expiry < birth.
 busy=[];free=[];nextnum=0;out={}
 for i,(lo,hi) in sorted(enumerate(intervals),key=lambda kv:(kv[1][0],kv[0])):
  assert lo<=hi
  while busy and busy[0][0]<lo:
   _,c=heappop(busy);heappush(free,c)
  if free:c=heappop(free)
  else:c=nextnum;nextnum+=1
  out[i]=c;heappush(busy,(hi,c))
 return nextnum,[out[i] for i in range(len(intervals))]
def overlaps(a,b):return max(a[0],b[0])<=min(a[1],b[1])
def oracle_color(I):
 # brute graph coloring with backtracking (small n only)
 for k in range(1,len(I)+1):
  def seek(c):
   if len(c)==len(I):return c
   for j in range(k):
    if all(c[i]!=j or not overlaps(I[i],I[len(c)]) for i in range(len(c))):
     z=seek(c+[j])
     if z is not None:return z
   return None
  if seek([]) is not None:return k
 return 0
def peak(I):
 return max((sum(a<=t<=b for a,b in I) for t,_ in I),default=0)
# Actual source semantics restricted to legal enum values, independent pure oracle.
POL=['Interactive','NeighborWarmup','Settled','PresentationCommit','NeutralBefore']
def accepts(r,p,c,b,g):
 policy,photo,rev,before,gesture,token=r
 return photo==p and (before==b if policy=='NeutralBefore' else rev==c)
def present(r,p,c,b,g):
 policy,photo,rev,before,gesture,token=r
 if policy=='NeutralBefore' or photo!=p or rev>c:return False
 if policy=='Interactive':return g!=0 and gesture==g
 return g==0 or rev==c
def qexact(r):
 policy,p,r0,b,g,t=r
 return ('before',p,b) if policy=='NeutralBefore' else ('current',p,r0)
def qpresent(r):
 policy,p,r0,b,g,t=r
 if policy=='NeutralBefore' or policy=='Interactive' and g==0:return ('never',)
 if policy=='Interactive':return ('interactive',p,r0,g)
 return ('noninteractive',p,r0)
