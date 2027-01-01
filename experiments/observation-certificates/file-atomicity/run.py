"""Finite models for explicit IO contracts, not native Rust execution."""
import sys,json,itertools,hashlib
from pathlib import Path
from rust_cut import qualify,variant,sha
R=Path(__file__).resolve().parent
pins=json.loads((R/'pins.json').read_text())
E=Path.home()/'lab/code-formalization/experiments/observation-certificates/incremental-source'
if not E.exists():E=Path('/tmp/sbs-astra62-incremental-source-0101')
assert hashlib.sha256((E/'evidence.py').read_bytes()).hexdigest()==pins['evidence']
sys.path.insert(0,str(E))
from evidence import RowCache,boundary,digest,query_update,compare_boundaries
src=(Path.home()/'lab/paint/src-tauri/src/save_stream.rs').read_text()
assert sha(src)==pins['rust']
actual=qualify(src);edited=qualify(variant(src),'no_seek')
assert [k for k in actual if actual[k]['semantic_key']!=edited[k]['semantic_key']]==['stage_file_stream_chunk']
ts=json.loads((R/'ts-results.json').read_text())
assert ts['manifests']['actual']['source']==pins['ts']
# Simple input words over tiny synthetic byte tokens. No real IO or arrays.
ACTIONS=(('ab','ok',2),('ab','err',0),('ab','err',1),('ab','err',2),('d','ok',1),('d','err',1),('xyz','ok',3),('xyz','err',2))
def write_at(p,pos,val):
 assert 0<=pos<=len(p)
 end=pos+len(val)
 return p[:pos]+val+p[end:]
def operation_model(mode,initial,word,limit=5):
 """Normal typed reserve <=> logical budget; external qualified writes
 either exact success or declared prefix error at current cursor."""
 logical=len(initial); physical=initial;cur=logical;success=initial;spool=bool(initial)
 statuses=[];failed_prefixes=0;successful_words=[]
 for data,status,n in word:
  if len(data)>limit-logical:
   statuses.append('RESERVE_ERR');continue
  if mode!='append':
   spool=True
   if mode=='stage':cur=logical
  payload=data if status=='ok' else data[:n]
  physical=write_at(physical,cur,payload);cur+=len(payload)
  if status=='ok':
   logical+=len(data);success+=data;successful_words.append(data);statuses.append('OK')
  else:
   failed_prefixes+=n;statuses.append('WRITE_ERR')
  assert logical<=limit
 return {'statuses':statuses,'logical':logical,'physical':physical,'cursor':cur,'success_word':success,'pending_spool':spool if mode!='append' else None,
  'logical_prefix_ok':physical[:logical]==success,'drift':len(physical)-logical,'failed_prefix_bytes':failed_prefixes}
def independently_expected(initial,word,limit):
 logical=len(initial);success=initial;append_physical=initial;status=[];f=0;spool=bool(initial)
 for data,s,n in word:
  if logical+len(data)>limit:status.append('RESERVE_ERR');continue
  spool=True
  if s=='ok':
   logical+=len(data);success+=data;append_physical+=data;status.append('OK')
  else:
   append_physical+=data[:n];f+=n;status.append('WRITE_ERR')
 return logical,success,append_physical,status,f,spool
def io_rows():
 out={m:{} for m in ('append','stage','stage_no_seek')}
 for initial in ('','q'):
  for n in range(4):
   for w in itertools.product(ACTIONS,repeat=n):
    key=json.dumps([initial,w],separators=(',',':'))
    L,S,AP,stats,f,spool=independently_expected(initial,w,5)
    for m in out:
     v=operation_model(m,initial,w)
     assert (v['logical'],v['success_word'],v['statuses'],v['failed_prefix_bytes'])==(L,S,stats,f)
     if m=='stage':assert v['logical_prefix_ok'] and v['pending_spool']==spool
     if m in ('append','stage_no_seek'):
      assert v['physical']==AP and v['drift']==f and v['cursor']==len(AP)
     out[m][key]=v
 return out
def assemble(case):
 """Abstract local assembly cut, explicitly no real file operations.
 Pending membership consumed before length/spool guards; slot release
 conditional on clean Drop lock. Output prefix and logical counters separate.
 """
 if case.get('busy'):return {'status':'BUSY','pending':True,'assembling':True,'persist_called':False,'target':'OLD','logical':0,'physical':''}
 present=case.get('pending',True)
 if not present:return {'status':'MISSING','pending':False,'assembling':False,'persist_called':False,'target':'OLD','logical':0,'physical':''}
 # Take file: later returns do not reinsert.
 length=case.get('prewritten',0);physical='i'*length
 def result(status,slot=False,persist=False,target='OLD'):
  return {'status':status,'pending':False,'assembling':slot and not case.get('drop_lock_ok',True),'persist_called':persist,'target':target,'logical':length,'physical':physical}
 if length:return result('PREWRITTEN')
 spool=case.get('spool')
 if spool is None:return result('NO_SPOOL')
 committed=case.get('spool_logical',len(spool));inline=0
 expected=''
 for k,p in enumerate(case.get('parts',[])):
  mode,value=p
  if mode=='bytes':
   payload=value
   if len(payload)>case.get('inline_limit',4)-inline:return result('INLINE_LIMIT',True)
   inline+=len(payload)
  else:
   off,n=value
   if off>committed or n>committed-off:return result('RANGE_ERR',True)
   payload=spool[off:off+n]
  if len(payload)>case.get('limit',8)-length:return result('CAPACITY',True)
  failure=case.get('fail_at')
  if failure==k:
   # A declared partial write/read-error cut; for a range the completed
   # physical prefix may include earlier successful chunks, while logical
   # length increments only after the whole range.
   physical+=payload[:case.get('prefix',0)]
   return result('IO_ERR',True)
  physical+=payload;length+=len(payload);expected+=payload
 assert physical==expected and length==len(expected)
 if not length:return result('EMPTY',True)
 if case.get('sync_err'):return result('SYNC_ERR',True)
 if case.get('persist_err'):return result('PERSIST_ERR_UNKNOWN',True,True,'UNKNOWN')
 return result('OK',True,True,'NEW')
def assembly_probes():
 sp='abcdefTAIL';base={'spool':sp,'spool_logical':6}
 probes={
  'busy':{**base,'busy':True},
  'missing':{**base,'pending':False},
  'prewritten':{**base,'prewritten':1},
  'no_spool':{'spool':None},
  'range_after_inline':{**base,'parts':[('bytes','H'),('range',(5,2))]},
  'range_hides_physical_tail':{**base,'parts':[('bytes','H'),('range',(6,1))]},
  'capacity_after_prefix':{**base,'parts':[('bytes','H'),('range',(0,6))],'limit':3},
  'part_write_failure':{**base,'parts':[('bytes','H'),('range',(0,6))],'fail_at':1,'prefix':3},
  'guard_drop_lock_unknown':{**base,'parts':[('range',(5,2))],'drop_lock_ok':False},
  'all_good':{**base,'parts':[('bytes','H'),('range',(2,3)),('range',(0,2))]},
  'empty_all':{**base,'parts':[('range',(0,0))]},
  'sync_fail':{**base,'parts':[('bytes','H')],'sync_err':True},
  'opaque_persist':{**base,'parts':[('bytes','H')],'persist_err':True}
 }
 out={k:assemble(v) for k,v in probes.items()}
 assert out['part_write_failure']['logical']==1 and out['part_write_failure']['physical']=='Habc' and not out['part_write_failure']['pending']
 assert out['range_hides_physical_tail']['status']=='RANGE_ERR'
 assert out['guard_drop_lock_unknown']['assembling']
 assert out['all_good']['physical']=='Hcdeab' and out['all_good']['target']=='NEW'
 return {k:{'input':v,'output':out[k]} for k,v in probes.items()}
def source_keys(r):return {k:v['semantic_key'] for k,v in r.items()}
def stable_effects(r,name,exclude=None):
 return [(e['effect'],e['tokens']) for e in r[name]['effects'] if not(exclude and exclude(e))]
def update_bridge(rows):
 # Driver mock stage includes original source prefix and mock transport
 # result. Source cleanup mutation cannot alter target under explicit
 # cancel-only-removes-pending contract or error identity under settled
 # Promises. No real Rust execution receipts.
 fr={m:{json.dumps(r['plan'],sort_keys=True,separators=(',',':')):{k:v for k,v in r.items() if k!='plan'} for r in ts['rows'][m]} for m in ('actual','no_cancel')}
 common_ts=[ts['manifests']['actual']['appendKey'],ts['manifests']['actual']['packetKey'],actual['append_file_stream']['semantic_key'],actual['finish_file_stream']['semantic_key'],actual['publish']['semantic_key'],'settled mock transport effect alphabet']
 for k in ('appendKey','packetKey','cancelKey'):assert ts['manifests']['actual'][k]==ts['manifests']['no_cancel'][k]
 cache=RowCache(digest(common_ts),'declared mock transport')
 for k,v in fr['no_cancel'].items():cache.add(k,{j:v[j] for j in ('logical','physical','target','error')},{'mock_source_oracle':digest(v)})
 deps={}
 for m in fr:
  deps[m]={}
  for k,v in fr[m].items():
   assert all(v[j]==cache.get(k)[j] for j in ('logical','physical','target','error'))
   deps[m][k]={j:[cache.stage_key,k] if j in ('logical','physical','target','error') else [cache.stage_key,k,ts['manifests'][m]['driverKey'],actual['cancel_file_stream']['semantic_key']] for j in v}
 def upd(old,m):return query_update(old,deps[m],lambda k,j:fr[m][k][j])
 base,_=upd({},'actual');inc,im=upd(base,'no_cancel');full,_=upd({},'no_cancel');assert inc==full
 front={'row_stage':cache.stage_key,'rows':len(cache.rows),'full_equals_incremental':digest(full),'recomputed':im['recomputed_observation_cells'],'reused':im['reused_observation_cells'],'changed':{k:x['count'] for k,x in im['semantically_changed'].items()}}
 # Contract-specific logical increment/spool creation/guard relation is
 # independent of seek under fixed injected write outcomes and no seek errors.
 sk=[actual['reserve']['semantic_key'],stable_effects(actual,'stage_file_stream_chunk',lambda e:'external write' in e['effect']), 'fixed ordinary write outcome; successful seek or none; no real Rust execution']
 sk2=[edited['reserve']['semantic_key'],stable_effects(edited,'stage_file_stream_chunk',lambda e:'external write' in e['effect']),sk[-1]]
 assert sk==sk2
 shared={'statuses','logical','success_word','pending_spool','failed_prefix_bytes'}
 stagecache=RowCache(digest(sk),'write-outcome finite model')
 for k,v in rows['stage'].items():stagecache.add(k,{j:v[j] for j in shared},{'model_source_rule':digest(v)})
 deps2={}
 for m in ('stage','stage_no_seek'):
  source=actual if m=='stage' else edited
  deps2[m]={}
  for k,v in rows[m].items():
   assert all(v[j]==stagecache.get(k)[j] for j in shared)
   deps2[m][k]={j:[stagecache.stage_key,k] if j in shared else [stagecache.stage_key,k,source['stage_file_stream_chunk']['semantic_key']] for j in v}
 def upd2(old,m):return query_update(old,deps2[m],lambda k,j:rows[m][k][j])
 base,_=upd2({},'stage');inc,im=upd2(base,'stage_no_seek');full,_=upd2({},'stage_no_seek');assert inc==full
 stage={'row_stage':stagecache.stage_key,'rows':len(stagecache.rows),'full_equals_incremental':digest(full),'recomputed':im['recomputed_observation_cells'],'reused':im['reused_observation_cells'],'changed':{k:x['count'] for k,x in im['semantically_changed'].items()}}
 return {'frontend_cleanup_variant':front,'stage_seek_variant':stage}
def main():
 rows=io_rows()
 counts={m:{'rows':len(rr),'prefix_violations':sum(not v['logical_prefix_ok'] for v in rr.values()),'physical_logical_length_diff':sum(v['drift']!=0 for v in rr.values()),'digest':digest(rr)} for m,rr in rows.items()}
 w=(('ab','err',1),('d','ok',1));tail=(('xyz','err',2),('d','ok',1))
 probes={k:{m:operation_model(m,'',ww) for m in rows} for k,ww in [('retry_after_partial',w),('shorter_retry_leaves_tail',tail)]}
 assert probes['retry_after_partial']['stage']['logical_prefix_ok'] and not probes['retry_after_partial']['append']['logical_prefix_ok']
 assert probes['shorter_retry_leaves_tail']['stage']['physical']=='dy' and probes['shorter_retry_leaves_tail']['stage']['logical']==1
 unsupported=src.replace('file.length += bytes.len();','file.length += bytes.len(); file.length += 1;',1)
 refused=False
 try:qualify(unsupported)
 except ValueError:refused=True
 assert refused
 result={'pins':pins,'rust_qualification':actual,'rust_variant':{'changed':['stage_file_stream_chunk'],'source_sha256':sha(variant(src)),'qualification':edited['stage_file_stream_chunk'],'impact':compare_boundaries(source_keys(actual),source_keys(edited))},
 'boundary':boundary('file-stream-failure-cuts','TS AST, strict whole-body Rust token shape; declared IO/transport contract',{'ts':pins['ts'],'rust':pins['rust']}, {'ordinary_blob_size_safe_integer':True,'settled_promises':True,'logical_length_within_limit':True,'temporary_isolated_target':True,'ordinary_writer_prefix_effect':True,'stage_successful_seek_exact':True,'no_external_actor':True},
 ['typed terminal','logical length','physical temporary prefix','pending registry ownership','target publication','cleanup result'],['real Rust runtime execution not performed','persist contract opaque','external IO error effects','transport loss','lock poisoning/panic/cancellation/resource failures','crash durability']),
 'io_models':counts,'io_probes':probes,'assembly_conditional_model_probes':assembly_probes(),'frontend_counts':ts['counts'],'frontend_manifest':ts['manifests'],'frontend_word_table':digest(ts['rows']),'small_packet':ts['smallActualPacket'],
 'incremental':update_bridge(rows),'unqualified_extra_mutation_refused':refused,
 'external_contract_notes':['Rust source order is static token-qualified, no Rust or full app run','TS actual source is executed under a synthetic dependency-injected mock only','write_all partial prefix and seek semantics are explicit assumptions, not native disk observations','publication error outcome is UNKNOWN absent persist contract; transport failure after actual publish is a declared possible counterexample, not observed production behavior']}
 print(json.dumps(result,sort_keys=True,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
