"""Finite typed BIL partial deterministic relations with explicit terminal/effect envelope.
Rows are supplied by independently scoped evidence/adapter, not inferred from names.
"""
from dataclasses import dataclass
from collections import defaultdict
class Refused(Exception): pass
def require(b,m):
 if not b:raise Refused(m)
@dataclass(frozen=True)
class Outcome:
 tag:str # VALUE or typed terminal
 value:tuple=()
 journal:tuple=()
@dataclass
class Relation:
 name:str
 source:str
 target:str
 rows:dict
 input_pred:object
 output_pred:object
 terminal_tags:frozenset
 def checked(self,domain):
  require(set(self.rows)==set(domain),'wrong/partial domain table')
  for x,y in self.rows.items():
   require(self.input_pred(x),'untyped source')
   require(isinstance(y,Outcome),'missing result envelope')
   if y.tag=='VALUE':require(self.output_pred(y.value),'untyped target')
   else:require(y.tag in self.terminal_tags and y.value==(),'untagged terminal or terminal fabricated value')
   require(all(isinstance(e,tuple) and len(e)==2 and e[0] in ('local_append','emit') for e in y.journal),'unknown journal')
  return self
def compose(first,second,name):
 require(first.target==second.source,'port identity mismatch')
 rows={}
 for x,a in first.rows.items():
  if a.tag!='VALUE':rows[x]=a;continue
  require(first.output_pred(a.value) and second.input_pred(a.value),'port type mismatch')
  require(a.value in second.rows,'no downstream evidence')
  b=second.rows[a.value]
  rows[x]=Outcome(b.tag,b.value,a.journal+b.journal)
 return Relation(name,first.source,second.target,rows,first.input_pred,second.output_pred,first.terminal_tags|second.terminal_tags).checked(first.rows)
def equality_relation(a,b):
 require(a.source==b.source and a.target==b.target and a.rows.keys()==b.rows.keys(),'scope mismatch')
 return [(x,a.rows[x],b.rows[x]) for x in sorted(a.rows) if a.rows[x]!=b.rows[x]]
def image_certificate(n):
 require(n.source==n.target,'not endomorphism')
 image={o.value for o in n.rows.values() if o.tag=='VALUE'}
 require(image<=n.rows.keys(),'missing image evidence')
 for y in image:
  # Compare full trace equality if this relation is to be erasable. Same result isn't enough.
  require(n.rows[y]==Outcome('VALUE',y),'image not a pure fixed point')
 return image
def fiber_query(rel,q,include_journal=False,precondition=lambda x:True,include_rejects=False):
 vals=defaultdict(list)
 for x,o in rel.rows.items():
  if precondition(x) and (include_rejects or o.tag=='VALUE'):
   k=(o.tag,o.value,o.journal) if include_journal else (o.tag,o.value)
   b=q(x);require(type(b) is bool,'invalid predicate');vals[k].append((x,b))
 counts={k:0 for k in ('must_true','must_false','mixed')};w=None
 for k,items in sorted(vals.items()):
  truth={v for x,v in items}
  if truth=={True}:counts['must_true']+=1
  elif truth=={False}:counts['must_false']+=1
  else:
   counts['mixed']+=1
   if w is None:w={'result':k,'true_input':next(x for x,v in items if v),'false_input':next(x for x,v in items if not v)}
 return {**counts,'exact':counts['mixed']==0,'witness':w}
