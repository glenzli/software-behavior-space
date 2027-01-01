"""Actual scoped full/incremental Wave proof cost on identical conditional query."""
import time, argparse
from wave_adapter import *
def epoch():return time.perf_counter_ns()
def timer(times,name,t):times[name]=(epoch()-t)/1e6
def timed_case(mode,facet,baseline,boundaries,qs,base_ir):
 times={};start=epoch();t=epoch();d,pins=load_sources();timer(times,'source_pin_validation_ms',t)
 with tempfile.TemporaryDirectory(prefix='sbs-incremental-wave-') as tmp:
  p=Path(tmp);t=epoch();sem,ast_info=source_extraction(p,d,facet);timer(times,'caller_Clang_extract_ms',t)
  require(sem['non_chain_member_frame']==base_ir['non_chain_member_frame'],'frame source changed requires independent check')
  require(ast_info['private_source_overlay']['only_caller_slice_changed'],'private controlled source variation expected')
  if mode=='full':
   # The same source qualification/effect/domain contract, but no previous
   # source-row evidence reused for this current caller query.
   t=epoch();caller.source_proof(d);driver.callee_proof(d);driver.rust_path(d);driver.vec_native(d);timer(times,'default_and_helper_requalification_ms',t)
   cp=RowCache(boundaries['cpp']['boundary_sha256'],wave.DPORT);rc=RowCache(boundaries['rust']['boundary_sha256'],wave.WIRE)
   t=epoch();pairs=[(sem['initial_owner'],q) for q in qs]
   ns=wave.cpp_native(p,pairs,private_overlay(d,facet)[0]['cpp'],'actual')
   for x,q in pairs:cp.add((x,q),wave.append(x,q,'actual'),ns['native_stream_sha256'])
   timer(times,'cpp_native_requalification_ms',t)
   c_rows=len(pairs);constructs=1
  else:
   t=epoch();newqs,cp,rc,bb,cached_receipts=cached_stages(d,pins)
   require(newqs==qs and bb==boundaries,'cached stage boundary drift');timer(times,'cache_reconstruction_and_receipt_validation_ms',t)
   c_rows=0;constructs=0
  t=epoch();rows,plan=plan_rows(qs,sem,cp,rc,boundaries);timer(times,'compute_demand_and_lookup_ms',t)
  missing=plan['missing'];known=plan['known']
  # Unknown before repair cannot be mislabeled a Rust terminal.
  pending_deps,pending=deps_and_values(rows,rc,boundaries['rust']['boundary_sha256'])
  unknown=[q for q,v in pending.items() if v['decoder_status']=='UNKNOWN_MISSING_RUST_ROW']
  if missing:
   t=epoch();found,native=rust_native_only(p,missing,d)
   for z,v in found.items():rc.add(z,v,native['native_rows_sha256'])
   timer(times,'rust_missing_native_requalification_ms',t)
  else:native=None;times['rust_missing_native_requalification_ms']=0.0
  t=epoch();deps,vals=deps_and_values(rows,rc,boundaries['rust']['boundary_sha256'])
  require(all(v['decoder_status']!='UNKNOWN_MISSING_RUST_ROW' for v in vals.values()),'unqualified demanded downstream output')
  updated,impact=query_update({} if mode=='full' else baseline,deps,lambda q,o:vals[q][o])
  require(all(all(z['value']==vals[q][o] for o,z in cell.items()) for q,cell in updated.items()),'selective reuse changed semantic value')
  timer(times,'bridge_and_observation_check_ms',t)
 timer(times,'total_elapsed_ms',start)
 return {'facet':facet,'mode':mode,'caller_extract':ast_info,'semantic_ir':sem,'rust_demand':{'reused_rows':known,'missing_rows_before_requalification':missing,
   'pending_unknown_requests':len(unknown),'new_native_rows':len(missing),'new_native_artifact':native},
  'counts':{'Clang_caller_AST':1,'RustVec_native':constructs,'C++_append_native_rows':c_rows,'Rust_decoder_native_rows':len(missing),
   'native_compile_invocations':constructs+(1 if c_rows else 0)+(1 if missing else 0)},
  'query':updated,'query_table_sha256':digest(sorted(updated.items())),'impact':impact},times
def run():
 d,pins=load_sources();qs,cp,rc,boundaries,receipts=cached_stages(d,pins)
 base_ir=CALL_OLD['source_admission']['initial_fact']
 # Baseline source IR is separately revalidated by trusted original caller
 # receipt and AST pins. Source extraction now actually repeated once for base
 # to compare normalized IR and derive per-observer baseline values.
 with tempfile.TemporaryDirectory(prefix='sbs-baseline-source-') as t:
  base_sem,base_ast=source_extraction(Path(t),d,'actual')
 require(base_sem['initial_owner']==() and base_sem['return_on_reject'],'baseline fresh source IR')
 rows,plan=plan_rows(qs,base_sem,cp,rc,boundaries);require(not plan['missing'],'accepted baseline downstream')
 dep,vals=deps_and_values(rows,rc,boundaries['rust']['boundary_sha256'])
 baseline,_=query_update({},dep,lambda q,o:vals[q][o])
 def subkeys(sem,ast_info):
  # Normalized semantic boundaries cached only AFTER newly extracting changed
  # source and rechecking these facts. Provenance of new caller is not reused.
  return {'default_ctor':digest(CALL_OLD['source_admission']['default_empty_source']),
   'full_caller_source_AST':ast_info['source_function_sha256'],'init_relation':digest((sem['initial_owner'],CALL_OLD['native_rust_vec']['rust_side_new_source_sha256'])),
   'guard_relation':digest((sem['return_on_reject'],ast_info['guard_source_span_sha256'])),
   'disjoint_member_frame':digest((sem['non_chain_member_frame'],sem['readonly_publication_sites'],sem['remaining_conditions'])),
   'cpp_append':boundaries['cpp']['boundary_sha256'],'rust_decode':boundaries['rust']['boundary_sha256']}
 basekeys=subkeys(base_sem,base_ast);cases={};timings={}
 # Same scoped verification target per facet. Alternate order to reduce warm
 # cache bias, never use elapsed time as a proof or deterministic hash input.
 for facet,order in [('preseed',('full','incremental')),('drop_guard_return',('incremental','full'))]:
  got={}
  for mode in order:
   res,tm=timed_case(mode,facet,baseline,boundaries,qs,base_sem);got[mode]=res;timings[facet+'_'+mode]=tm
  full=got['full'];inc=got['incremental']
  require(full['semantic_ir']==inc['semantic_ir'] and full['query_table_sha256']==inc['query_table_sha256'] and full['query']==inc['query'],'same verifier objective different result')
  semantic_compare=compare_boundaries(basekeys,subkeys(inc['semantic_ir'],inc['caller_extract']))
  # Cacheable normalized facts versus source receipt invalidation are explicit.
  actual_change=[k for k,v in semantic_compare.items() if not v['reuse_semantic_boundary']]
  expected=['full_caller_source_AST','init_relation' if facet=='preseed' else 'guard_relation']
  require(set(actual_change)==set(expected),'unexpected semantic extraction boundary difference')
  expected_new=0 if facet=='preseed' else 7
  require(inc['counts']['Rust_decoder_native_rows']==expected_new,'incremental demand independently calibrated')
  require(inc['counts']['C++_append_native_rows']==0,'unnecessary C++ requal')
  changed=inc['impact']['semantically_changed'];affected=inc['impact']['affected']
  require(changed['decoder_status']['count']==(10 if facet=='preseed' else 390),'decoder impact independent calibration')
  require(changed['local_journal']['count']==changed['local_return']['count']==0,'shared local observer unexpectedly changed')
  require(changed['conditional_feed']['count']==(0 if facet=='preseed' else 390),'control impact')
  counts=Counter(v['decoder_status']['value'] for v in inc['query'].values())
  cases[facet]={'semantic_boundaries':semantic_compare,'full_counts':full['counts'],'incremental_counts':inc['counts'],
    'before_incremental_rust_requalification':{'reused_image_rows':inc['rust_demand']['reused_rows'],'missing_image_rows':inc['rust_demand']['missing_rows_before_requalification'],'unknown_requests':inc['rust_demand']['pending_unknown_requests']},
    'checked_new_Rust_artifact':inc['rust_demand']['new_native_artifact'],'full_Rust_artifact':full['rust_demand']['new_native_artifact'],
    'identical_verified_query_table_sha256':inc['query_table_sha256'],'exact_result_status_counts':dict(counts),
    'affected_state_action_observation':inc['impact'],'source_qualifier':inc['caller_extract'],
    'authority':'changed caller re-extracted; old source AST receipt not reused. Unchanged normalized source facts and module row receipts reused only at exact same dependency/port, new image rows requalified.'}
 # Negative controls of generic cache and dependency policy.
 refused={}
 def bad(k,fn):
  try:fn()
  except ValueError as e:refused[k]=str(e)
  else:raise ValueError('false accept '+k)
 bad('old_decoder_rows_changed_source_key',lambda:rc.plan([(4,)],'changed-source',wave.WIRE))
 bad('old_decoder_rows_changed_observer_or_port',lambda:rc.plan([(4,)],boundaries['rust']['boundary_sha256'],{**wave.WIRE,'value':'new appended segment only'}))
 bad('unknown_new_port_not_terminal',lambda:rc.get(()))
 bad('unsupported_Cpp_initial_owner',lambda:plan_rows(qs,{**base_sem,'initial_owner':(0,)},cp,rc,boundaries))
 with tempfile.TemporaryDirectory(prefix='sbs-incremental-unknown-') as tmp:
  for facet in ('unqualified_alias','unqualified_conditional_write'):
   bad(facet,lambda:source_extraction(Path(tmp),d,facet))
 return {'schema':'SBS.IncrementalSourceEvidenceExperiment.1','prior_pins':{k:v[1] for k,v in PINS.items()},'stage_boundaries':boundaries,
  'baseline_cache_receipts':receipts,'baseline_source_ir':base_sem,'baseline_query_sha256':digest(sorted(baseline.items())),'source_domain_requests':len(qs),
  'cases':cases,'rejection_controls':refused,'scope_limit':UNKNOWN,
  'measurement_definition':'same conditional caller verification result; full mode reextracts changed Clang caller plus unchanged default/helper and all 400 C++ source rows and all demanded Rust vectors; incremental reextracts changed caller, reconstructs/verifies cached prior source receipts, requalifies only missing typed Rust rows; timings exclude independent baseline prior certificate production, include current source pin reads; no app build/performance claim'},timings
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--timings');a=p.parse_args();semantic,timings=run()
 if a.timings:Path(a.timings).write_text(json.dumps(timings,sort_keys=True,indent=2))
 print(json.dumps(semantic,sort_keys=True,indent=2))
