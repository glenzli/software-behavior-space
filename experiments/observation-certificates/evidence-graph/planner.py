"""Typed, content-addressed AND/OR proof graph and exact small-group planner.
Recipes are independently admitted premises, not arbitrary implication.
Planning never self-certifies unexecuted groups.
"""
from dataclasses import dataclass
from itertools import combinations,product
import hashlib,json
def dig(x):return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()).hexdigest()
@dataclass(frozen=True)
class Claim:
 name:str
 contract:str
@dataclass(frozen=True)
class Rule:
 name:str
 output:Claim
 inputs:tuple
 supports:tuple
 group:str|None
 enabled:bool=True
 version:str='rule-v1'
def need(b,m):
 if not b:raise ValueError(m)
class Graph:
 def __init__(self,claims,rules,source,costs):
  self.claims={c.name:c for c in claims};self.rules={r.name:r for r in rules};self.source=source;self.costs=costs
  need(len(self.claims)==len(claims) and len(self.rules)==len(rules),'duplicate')
  for r in rules:
   need(self.claims.get(r.output.name)==r.output and all(self.claims.get(i.name)==i for i in r.inputs),'typed claim mismatch')
   need(all(k in source for k in r.supports),'unknown source support')
   need(r.group is None or r.group in costs,'unknown group')
  # Reject cycles in claim dependency graph even with alternative recipes.
  active=set();done=set()
  def visit(n):
   need(n not in active,'cyclic proof graph')
   if n in done:return
   active.add(n)
   for r in rules:
    if r.output.name==n:
     for i in r.inputs:visit(i.name)
   active.remove(n);done.add(n)
  for c in self.claims:visit(c)
 def recipe_receipt(self,r,deps):
  data={'rule':r.name,'rule_version':r.version,'claim':r.output.name,'contract':r.output.contract,'source':{k:self.source[k] for k in r.supports},
    'premises':{i.name:deps[i.name]['sha256'] for i in r.inputs},'group':r.group}
  return {**data,'sha256':dig(data)}
 def validate_old(self,old):
  """Only previously registered exact receipts whose dependencies are
  still active, enabled and content-bound survive. Others are stale."""
  active={};by_hash={}
  changed=True
  while changed:
   changed=False
   for stamp,v in sorted(old.items()):
    if stamp in by_hash:continue
    r=self.rules.get(v.get('rule'))
    if not r or not r.enabled or any(p not in by_hash for p in v.get('premises',{}).values()):continue
    deps={i.name:by_hash[v['premises'][i.name]] for i in r.inputs if i.name in v.get('premises',{})}
    if len(deps)!=len(r.inputs):continue
    exp=self.recipe_receipt(r,deps)
    if exp!=v or stamp!=exp['sha256'] or any(deps[i.name]['claim']!=i.name or deps[i.name]['contract']!=i.contract for i in r.inputs):continue
    by_hash[stamp]=v;active.setdefault(r.output.name,v);changed=True
  return active,by_hash
 def closure(self,seed,groups,receipts=None):
  """Counterfactual derivability under supplied proof groups. Callers
  must supply earned group receipts to issue real certificates."""
  active=dict(seed);out=dict(receipts or {})
  change=True
  while change:
   change=False
   for r in sorted(self.rules.values(),key=lambda z:z.name):
    if not r.enabled or (r.group is not None and r.group not in groups):continue
    if any(i.name not in active for i in r.inputs):continue
    dep={i.name:active[i.name] for i in r.inputs}
    need(all(dep[i.name]['contract']==i.contract for i in r.inputs),'premise scope mismatch')
    v=self.recipe_receipt(r,dep)
    out[v['sha256']]=v
    if r.output.name not in active:active[r.output.name]=v;change=True
  return active,out
 def candidate_groups(self,goals,active):
  seen=set();out=set()
  def rec(n):
   if n in active or n in seen:return
   seen.add(n)
   for r in self.rules.values():
    if r.enabled and r.output.name==n:
     if r.group:out.add(r.group)
     for i in r.inputs:rec(i.name)
  for n in goals:rec(n)
  return tuple(sorted(out))
 def plan(self,goals,active):
  # Exact small-group subset optimization, nonnegative declared unit costs.
  candidates=self.candidate_groups(goals,active);best=None;sets=[]
  for n in range(len(candidates)+1):
   for groups in combinations(candidates,n):
    cost=sum(self.costs[g] for g in groups)
    if best is not None and cost>best:continue
    yes,_=self.closure(active,set(groups))
    if not all(g in yes for g in goals):continue
    if best is None or cost<best:best=cost;sets=[]
    if cost==best:sets.append(groups)
  return {'cost':best,'groups':sets,'candidate_groups':candidates}
 def independent(self,goals,active):
  # Independent AND/OR derivation-set oracle, not subset closure search.
  memo={}
  def rec(n):
   if n in active:return {frozenset()}
   if n in memo:return memo[n]
   ans=set()
   for r in self.rules.values():
    if not r.enabled or r.output.name!=n:continue
    for deps in product(*(rec(i.name) for i in r.inputs)):
     ans.add(frozenset().union(*deps,({r.group} if r.group else set())))
   ans={x for x in ans if not any(y<x for y in ans)}
   memo[n]=ans;return ans
  allsets={frozenset().union(*a) for a in product(*(rec(g) for g in goals))}
  if not allsets:return None
  return min(sum(self.costs[k] for k in a) for a in allsets)
