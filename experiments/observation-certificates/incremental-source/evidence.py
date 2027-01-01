"""Small generic evidence dependency/row cache. No language or business semantics."""
import hashlib,json,copy
def digest(x):return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()
def require(x,m):
 if not x:raise ValueError(m)
class RowCache:
 """Registered, source-qualified rows only. Row key includes semantic source
 boundary, typed port and input. No self-sealed native evidence trusted."""
 def __init__(self,stage_key,scope):
  self.stage_key=stage_key;self.scope=scope;self.rows={};self.provenance={}
 def add(self,k,v,receipt):
  require(k not in self.rows,'duplicate row qualification')
  require(bool(receipt),'missing registered evidence')
  self.rows[k]=v;self.provenance[k]=receipt
 def plan(self,inputs,stage_key,scope):
  require(stage_key==self.stage_key and scope==self.scope,'stage source/port/observer cut changed')
  s=set(inputs)
  return {'known':sorted(s & self.rows.keys()),'missing':sorted(s-self.rows.keys())}
 def get(self,k):
  require(k in self.rows,'UNKNOWN missing qualified row');return self.rows[k]
def boundary(name,extractor,closure,typed_scope,observations,unknowns):
 data={'name':name,'extractor':extractor,'source_dependency_pins':closure,'typed_scope':typed_scope,'observations':observations,'unknowns':unknowns}
 require(typed_scope and observations and unknowns,'explicit evidence boundary')
 return {**data,'boundary_sha256':digest(data)}
def compare_boundaries(old,new):
 require(set(old)==set(new),'boundary inventory changed')
 return {k:{'old':old[k],'new':new[k],'reuse_semantic_boundary':old[k]==new[k]} for k in old}
def query_update(previous,now_deps,compute):
 """Dependency-driven invalidation per observation coordinate, not entire model.
 Old unchanged value reused only when selected exact qualified dependency tuple
 equals; source provenance still refreshed by registered current adapter."""
 affected={};changed={};new={}
 for x in sorted(now_deps):
  new[x]={}
  for obs,dep in now_deps[x].items():
   old=previous.get(x,{}).get(obs);key=digest(dep)
   if old is not None and old['dependency_sha256']==key:
    v=old['value'];affected.setdefault(obs,[])
   else:
    v=compute(x,obs);affected.setdefault(obs,[]).append(x)
   if old is not None and old['value']!=v:changed.setdefault(obs,[]).append(x)
   else:changed.setdefault(obs,[])
   new[x][obs]={'dependency_sha256':key,'value':v}
 return new,{'affected':{k:{'count':len(v),'requests_sha256':digest(v),'requests':v} for k,v in affected.items()},
    'semantically_changed':{k:{'count':len(v),'requests_sha256':digest(v),'requests':v} for k,v in changed.items()},
    'reused_observation_cells':sum(len(z) for z in now_deps.values())-sum(len(v) for v in affected.values()),
    'recomputed_observation_cells':sum(len(v) for v in affected.values())}
