"""Source-to-native-probe handoff. In-memory, deterministic, fail closed.
An adapter is explicitly narrow; registry does not prove arbitrary compiler semantics.
"""
from dataclasses import dataclass,field
import hashlib,json,copy,subprocess
from pathlib import Path
def json_bytes(x):return json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
def hash_bytes(b):return hashlib.sha256(b).hexdigest()
def digest(x):return hash_bytes(json_bytes(x))
class Invalid(Exception):pass
class Unavailable(Exception):pass
def require(b,m):
 if not b:raise Invalid(m)
_tool_lease={}
@dataclass(frozen=True)
class Pin:
 key:str
 path:Path
 expected:str
 role:str
 def actual(self,override=None):
  path=override if override is not None else self.path
  if override is not None or self.role!="installed trusted tool binary lease":return hash_bytes(path.read_bytes())
  stat=path.stat();fp=(stat.st_dev,stat.st_ino,stat.st_size,stat.st_mtime_ns,stat.st_ctime_ns);key=(path,fp)
  if key not in _tool_lease:
   h=hash_bytes(path.read_bytes());after=path.stat();require(fp==(after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns,after.st_ctime_ns),"tool changed during hash");_tool_lease[key]=h
  return _tool_lease[key]
@dataclass
class Adapter:
 capability:str
 cut:str
 scope:str
 cases:dict
 source:dict
 pins:tuple
 execute:object
 verify:object
 def descriptor(self):
  return {'capability':self.capability,'cut':self.cut,'scope':self.scope,'cases':self.cases,'source':self.source,'pins':[(p.key,p.expected,p.role) for p in self.pins]}
 def query(self,selected=None,cut=None,scope=None):
  return {'format':'SBS.NativeProbeRequest.1','capability':self.capability,'cut':cut or self.cut,'scope':scope or self.scope,
          'claim':'replay-distinguishing-observations',
          'cases':sorted(selected if selected is not None else self.cases),
          'adapter_sha256':digest(self.descriptor()),'evidence_basis_sha256':digest(self.source)}
 def admit(self,q):
  require(set(q)=={'format','capability','cut','scope','claim','cases','adapter_sha256','evidence_basis_sha256'},'request schema')
  require(q['format']=='SBS.NativeProbeRequest.1' and q['claim']=='replay-distinguishing-observations','claim format')
  require(type(q['cases']) is list and all(type(k) is str for k in q['cases']) and q['cases']==sorted(set(q['cases'])) and bool(q['cases']),'case list')
  if q['cut']!=self.cut or q['scope']!=self.scope:raise Unavailable('cut/scope not admitted by source adapter')
  if any(c not in self.cases for c in q['cases']):raise Unavailable('candidate or obligation not admitted')
  if q['adapter_sha256']!=digest(self.descriptor()) or q['evidence_basis_sha256']!=digest(self.source):raise Unavailable('source adapter/evidence basis changed')
 def current(self,changes):
  actual={}
  for p in self.pins:
   try:actual[p.key]=p.actual(changes.get(p.key))
   except (OSError,Invalid):actual[p.key]='unavailable'
  drift={p.key:[p.expected,actual[p.key]] for p in self.pins if actual[p.key]!=p.expected}
  return actual,drift
@dataclass
class Registry:
 adapters:dict
 changes:dict=field(default_factory=dict) # only simulated reads in tests; no app writes
 slots:dict=field(default_factory=dict)
 receipts:dict=field(default_factory=dict)
 retired:dict=field(default_factory=dict)
 epoch:int=0
 execute_count:dict=field(default_factory=dict)
 def retire(self,rid,why):
  if rid and rid not in self.retired:self.retired[rid]=why
  for k,v in list(self.slots.items()):
   if v==rid:del self.slots[k]
 def observe_drift(self,a,drift,why='SOURCE_OR_DEPENDENCY_DRIFT'):
  paths={p.path.resolve() for p in a.pins if p.key in drift}
  for rid in list(self.slots.values()):
   r=self.receipts[rid];other=self.adapters[r['request']['capability']]
   if any(p.path.resolve() in paths for p in other.pins):self.retire(rid,{'kind':why,'drift':drift})
 def poll(self):
  # Check only dependencies of currently owned receipts; group actual read by adapter.
  by={}
  for rid in list(self.slots.values()):
   r=self.receipts[rid]
   if digest(r)!=rid:self.retire(rid,{'kind':'RECEIPT_INVALID'});continue
   a=self.adapters[r['request']['capability']]
   if a.capability not in by:by[a.capability]=a.current(self.changes)
   actual,drift=by[a.capability]
   if drift:self.observe_drift(a,drift)
   elif digest(actual)!=r['source_stamp']:self.retire(rid,{'kind':'SOURCE_OR_DEPENDENCY_DRIFT','drift':drift})
  return by
 def request(self,slot,q):
  self.poll()
  stage='admission'
  try:
   require(type(q) is dict and type(q.get('capability')) is str,'request object')
   a=self.adapters.get(q['capability'])
   if a is None:raise Unavailable('no exact registered source-to-probe adapter')
   a.admit(q)
   actual,drift=a.current(self.changes)
   if drift:
    self.observe_drift(a,drift)
    raise Unavailable('source/dependency drift '+','.join(sorted(drift)))
   qhash=digest(q)
   old=self.slots.get(slot)
   if old:
    r=self.receipts[old]
    if r['query_sha256']==qhash:
     try:return self.read(old,q)
     except (Invalid,Unavailable):self.retire(old,{'kind':'RECEIPT_INVALID'})
    else:self.retire(old,{'kind':'CONTRACT_OR_SCOPE_SUPERSEDED','new_query_sha256':qhash})
   # Each qualified experiment binds source at both edges of execution. In trusted local
   # host model this notices ordinary observed file drift, not adversarial ABA/loader attacks.
   stage="execution"
   self.epoch+=1
   self.execute_count[a.capability]=self.execute_count.get(a.capability,0)+1
   data=a.execute(q['cases'])
   a.verify(q['cases'],data)
   post,drift2=a.current(self.changes)
   if post!=actual or drift2:
    self.observe_drift(a,drift2,'SOURCE_DRIFT_DURING_REPLAY')
    raise Unavailable('source/dependency changed during replay')
   r={'request':copy.deepcopy(q),'query_sha256':qhash,'source_stamp':digest(actual),
      'source_pins':actual,'receipt_epoch':self.epoch,'native_status':'OBSERVATIONS_REPLAYED_SCOPED',
      'product_runtime_status':'UNKNOWN','evidence':data}
   rid=digest(r);self.receipts[rid]=copy.deepcopy(r);self.slots[slot]=rid
   return {'status':'CURRENT_SCOPED_RECEIPT','receipt':rid,'fresh_execution':True,'native_status':r['native_status'],'product_runtime_status':'UNKNOWN'}
  except Invalid as e:return {'status':'INVALID_INPUT' if stage=='admission' else 'UNKNOWN','reason':str(e)}
  except Unavailable as e:return {'status':'UNKNOWN','reason':str(e)}
  except (OSError,ValueError,RuntimeError,subprocess.SubprocessError,AssertionError) as e:return {'status':'UNKNOWN','reason':'adapter replay unavailable: '+str(e)}
 def read(self,rid,q):
  self.poll()
  if rid in self.retired:raise Unavailable('retired receipt; historical evidence only')
  if rid not in self.receipts:raise Unavailable('unknown receipt')
  r=self.receipts[rid];require(digest(r)==rid,'receipt bytes changed')
  require(digest(q)==r['query_sha256'] and q==r['request'],'receipt query mismatch')
  # Verify evidence again under exact query. Not a persistent proof cache; owned in-process
  # evidence originates only in execute/verify. No accepting self-sealed external receipts.
  a=self.adapters[q['capability']];a.admit(q);a.verify(q['cases'],r['evidence'])
  actual,drift=a.current(self.changes)
  if drift or digest(actual)!=r['source_stamp']:
   self.observe_drift(a,drift)
   self.retire(rid,{'kind':'SOURCE_OR_DEPENDENCY_DRIFT','drift':drift});raise Unavailable('source/dependency drift')
  return {'status':'CURRENT_SCOPED_RECEIPT','receipt':rid,'fresh_execution':False,'native_status':r['native_status'],'product_runtime_status':'UNKNOWN'}
 def history(self,rid):
  if rid not in self.receipts:return {'status':'UNKNOWN'}
  r=self.receipts[rid]
  return {'status':'HISTORICAL_RETIRED' if rid in self.retired else 'CURRENT',
     'retirement':self.retired.get(rid),'query_sha256':r['query_sha256'],'evidence':r['evidence'],
     'native_historical_status':r['native_status'],'product_runtime_status':'UNKNOWN'}
