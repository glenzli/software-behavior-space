import json,copy,tempfile
from pathlib import Path
from adapters import adapters,ARC,LAB,load_arch
from lifecycle import *
def expect(v,status):
 require(v.get('status')==status,(status,v));return v
def go():
 amap=adapters();r=Registry(amap)
 shadow=amap['shadow.boundary.native.v1'];wave=amap['wave.boundary.native.v1'];paint=amap['paint.geometry.native.v1'];rust=amap['generic.rust.changed-contract.native.v1']
 lanes={'shadow':shadow,'wave':wave,'paint':paint,'rust_generic':rust}
 q={k:a.query() for k,a in lanes.items()}
 logs={};initial={};qual={}
 for k,a in lanes.items():
  got=expect(r.request(k,q[k]),'CURRENT_SCOPED_RECEIPT');initial[k]=got['receipt'];qual[k]=copy.deepcopy(r.receipts[got['receipt']])
  warm=expect(r.read(got['receipt'],q[k]),'CURRENT_SCOPED_RECEIPT');require(not warm['fresh_execution'],'warm read replayed')
  logs[k]={'qualified':got,'warm_read':warm}
 # Explicit generic-query handoff status remains a different algebra from native observation.
 g=load_arch('generic-query/results.json');row=g['results']['rust-changed-contract']
 require(row['status']=='NO_ACTION_IN_DECLARED_ROW' and rust.source['generic_query_digest']==row['query_digest'],'bad handoff')
 logs['generic_source_status']={'mathematical_result':row['status'],'native_result':qual['rust_generic']['native_status'],'full_source_app':'UNKNOWN'}
 for unknown in ('partial-unknown','missing-adapter-unknown'):
  require(g['results'][unknown]['status']=='UNKNOWN','unknown archive')
  logs['generic_'+unknown]=expect(r.request('unavailable',{'capability':'unregistered'}),'UNKNOWN')
 # Request mismatch and no proof-scope promotion: model witness is not actual runtime.
 forged=copy.deepcopy(q['shadow']);forged['scope']='whole actual application runtime';forged['cut']='after-Qt-scheduler'
 logs['unsupported_runtime_cut']=expect(r.request('full-app',forged),'UNKNOWN')
 bad=copy.deepcopy(q['wave']);bad['cases']=['wave-original-validity','wave-original-validity']
 logs['duplicate_case']=expect(r.request('malformed',bad),'INVALID_INPUT')
 bad=copy.deepcopy(q['shadow']);bad['evidence_basis_sha256']='0'*64
 logs['source_basis_mismatch']=expect(r.request('wrong-basis',bad),'UNKNOWN')
 # Source drift test only touches a *private copy* and an injected read path. Original files unchanged.
 with tempfile.TemporaryDirectory(prefix='sbs-source-drift-') as t:
  p=Path(t)/'setter.cpp';real=next(z for z in shadow.pins if z.key=='shadow/source-setter')
  p.write_bytes(real.path.read_bytes()+b'\n// private source-drift test\n');r.changes[real.key]=p
  r.poll()
  require(initial['shadow'] in r.retired,'affected receipt not retired')
  require(all(initial[k] not in r.retired for k in ('wave','paint','rust_generic')),'non-dependent receipt invalidated')
  logs['drift_partition']={'retired':r.retired[initial['shadow']],'still_current':{k:expect(r.read(initial[k],q[k]),'CURRENT_SCOPED_RECEIPT')['receipt'] for k in ('wave','paint','rust_generic')}}
  logs['during_drift']=expect(r.request('shadow',q['shadow']),'UNKNOWN')
  cold=Registry(amap,changes={real.key:p})
  expect(cold.request('shadow',q['shadow']),'UNKNOWN')
  logs['cold_other_lane_under_drift']=expect(cold.request('wave',wave.query(['wave-original-validity'])),'CURRENT_SCOPED_RECEIPT')
  del r.changes[real.key];r.poll()
  try:r.read(initial['shadow'],q['shadow']);raise Invalid('retired old token revived')
  except Unavailable as e:logs['restored_bytes_old_receipt']=str(e)
  renewed=expect(r.request('shadow',q['shadow']),'CURRENT_SCOPED_RECEIPT')
  require(renewed['receipt']!=initial['shadow'] and renewed['fresh_execution'],'no renewed qualification after observed drift')
  logs['restored_bytes_new']=renewed
  # Query contract change, even if selected typed source remains valid: old receipt is
  # retired in same slot. No native row incorrectly interpreted as solving new query.
  q2=shadow.query(['shadow-zero-controller'])
  changed=expect(r.request('shadow',q2),'CURRENT_SCOPED_RECEIPT')
  require(renewed['receipt'] in r.retired and changed['receipt']!=renewed['receipt'], 'contract not segregated')
  require(r.receipts[changed['receipt']]['evidence']['observations'].keys()=={'shadow-zero-controller'},'nonselected claim included')
  logs['contract_change']={'fresh':changed,'retirement':r.retired[renewed['receipt']],'old_history':r.history(renewed['receipt'])['status']}
  try:r.read(changed['receipt'],q['shadow'])
  except Invalid as e:logs['same_source_wrong_query']=str(e)
  else:raise Invalid('wrong old query used')
  # Explicitly inject post-replay drift in private copy after actual native execution
  # to demonstrate failure between initial and final qualification. No real source modified.
  real2=next(z for z in paint.pins if z.key=='paint:geometry')
  p2=Path(t)/'geometry.ts';p2.write_bytes(real2.path.read_bytes()+b'\n// private post replay drift\n')
  oldexecute=paint.execute
  def drift_after(s):
   e=oldexecute(s);r.changes[real2.key]=p2;return e
  paint.execute=drift_after
  count_before=len(r.receipts)
  logs['post_replay_drift']=expect(r.request('separate-paint',q['paint']),'UNKNOWN')
  require(len(r.receipts)==count_before and 'separate-paint' not in r.slots,'published stale after drift')
  require(initial['paint'] in r.retired,'known post-execution drift did not retire active alias')
  logs['post_drift_existing_receipt']=r.retired[initial['paint']]
  del r.changes[real2.key];paint.execute=oldexecute
  try:r.read(initial['paint'],q['paint']);raise Invalid('known post-execution source drift forgotten')
  except Unavailable as e:logs['post_drift_restored_still_retired']=str(e)
 # Internal corruption is not a self-sealed external certificate admission. Public API
 # never loads externally signed or unsafely mutable receipts.
 rid=initial['wave'];r.receipts[rid]['evidence']['observations']['wave-original-validity']={'native_cpp':['forged']}
 r.poll();require(rid in r.retired,'corrupt receipt not retired')
 logs['forged_receipt']={'retirement':r.retired[rid]}
 # Verify source files unchanged at end and declare authority scope.
 require(all(not a.current({})[1] for a in lanes.values()),'unexpected actual drift')
 return {'schema':'SBS.InMemoryNativeProbeLifecycle.Report.1',
 'source_registrations':{k:a.descriptor() for k,a in lanes.items()},'native_qualified_receipts':qual,
 'checks':logs,'executions_per_adapter':r.execute_count,
 'current_slots':r.slots,'retired_records':r.retired,
 'scope':'native isolated cuts only; source/adapter/contracts current under trusted local pin and tool stat lease; no persisted/cross-process receipts, app runtime proof or whole-product reachability'}
if __name__=='__main__':print(json.dumps(go(),indent=2,sort_keys=True))
