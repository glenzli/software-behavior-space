"""Rebuild trusted adapter receipts; test common envelope without compiling/running apps."""
import json,copy
from collections import Counter
from core import *
from families import *
def main():
 issuer=Issuer()
 manifests={
  'ts.actual':ts_adapter(issuer,'actual'),'ts.drop':ts_adapter(issuer,'drop'),'ts.clock':ts_adapter(issuer,'clock'),
  'rust.fixed':rust_adapter(issuer,'fixed'),'rust.reorder':rust_adapter(issuer,'equivalent_reorder'),'rust.drop':rust_adapter(issuer,'drop_enabled'),
  'rust.amount_design_unmapped':rust_adapter(issuer,'fixed','unmapped'),'rust.amount_design_refined':rust_adapter(issuer,'fixed','refine')
 }
 val={k:validate(issuer,m) for k,m in manifests.items()}
 reports={}
 for k,v in val.items():
  req=[q for q in v['requirement_ids'] if 'observable-exact-write-history' not in q and 'duplicate-clock' not in q and 'return-preserve-enabled' not in q]
  # Proposed default bundle selection exactly stated; do not include differing
  # alternative policy unintentionally. This is structural domain, not software score.
  reports[k]={'verified_ledger':v['manifest_sha256'],'scope':v['scope_sha256'],'source_authority':manifests[k]['source_basis']['relation_authority'],'abstract_guarantee_regions_for_selected_requirement_bundle':bundle(v,req),'selected_requirement_bundle':req,'coarse_design_refinement_by_fine_region':v['refinement'],
     'unmapped_coarse_rows':v['coarse_rows_with_no_mapped_structural_region'],'quantitative_assurance':v['quantitative_assurance'],'quantitative_scope':v['quantitative_scope']}
 def cmp(a,b):return compare(issuer,manifests[a],manifests[b])
 deltas={'ts_delete':cmp('ts.actual','ts.drop'),'ts_clock':cmp('ts.actual','ts.clock'),'rust_equivalent_reorder':cmp('rust.fixed','rust.reorder'),'rust_drop_enabled':cmp('rust.fixed','rust.drop')}
 require(len(deltas['rust_equivalent_reorder']['changed_obligation_cells'])==0 and len(deltas['rust_equivalent_reorder']['refinement_changes'])==0 and not deltas['rust_equivalent_reorder']['old_receipts_transferable'],'equivalent result but distinct qualification')
 def rr(k):return issuer.evidence[manifests[k]['refinement_receipts'][0]['receipt']]['proof_support']
 k1=rr('rust.fixed');k2=rr('rust.reorder')
 require(k1['write_occurrences_not_observable_trace']!=k2['write_occurrences_not_observable_trace'],'reorder source occurrences')
 source_reorder={'fixed_order_occurrences':k1['write_occurrences_not_observable_trace'],'changed_order_occurrences':k2['write_occurrences_not_observable_trace'],'trace_requirement':'UNKNOWN_OBSERVATION_UNQUALIFIED','claim':'same returned-record refinement scope only; ordered observable trace not transferred'}
 require(Counter(val['ts.actual']['refinement'].values())=={'PROVED_REFINEMENT':10})
 require(Counter(val['ts.drop']['refinement'].values())=={'PROVED_REFINEMENT':5,'UNIFORM_REFINEMENT_VIOLATION':5})
 require(Counter(val['ts.clock']['refinement'].values())=={'UNKNOWN_REFINEMENT':9,'NATIVE_POINT_REFINEMENT_VIOLATION':1})
 require(Counter(val['rust.fixed']['refinement'].values())=={'PROVED_REFINEMENT':16})
 require(Counter(val['rust.drop']['refinement'].values())=={'PROVED_REFINEMENT':12,'UNIFORM_REFINEMENT_VIOLATION':4})
 require(Counter(val['rust.amount_design_unmapped']['refinement'].values())=={'UNKNOWN_MAPPING':16})
 require(Counter(val['rust.amount_design_refined']['refinement'].values())=={'PROVED_REFINEMENT':28,'UNIFORM_REFINEMENT_VIOLATION':4})
 require(reports['ts.actual']['quantitative_assurance']['largest_certified_uniform_design_prefix_steps']==1 and reports['rust.fixed']['quantitative_assurance']['largest_certified_uniform_design_prefix_steps']==1)
 controls={}
 def reject(name,key,edit):
  x=copy.deepcopy(manifests[key]);edit(x)
  try:validate(issuer,x)
  except Refused as e:controls[name]=str(e)
  else:raise Refused('false acceptance '+name)
 reject('missing_region','ts.actual',lambda m:m['partition']['regions'].pop())
 reject('missing_cell','ts.actual',lambda m:m['cells'].pop())
 reject('duplicate_cell','rust.fixed',lambda m:m['cells'].append(m['cells'][0]))
 def drop_req(m):
  q=m['requirements'].pop()['id'];m['cells']=[c for c in m['cells'] if c['requirement']!=q]
 reject('omitted_independent_requirement','rust.fixed',drop_req)
 reject('hidden_unknown_obligation','ts.actual',lambda m:m['unresolved_outside_scope'].pop())
 reject('missing_mapping','rust.fixed',lambda m:m['refinement_receipts'].pop())
 reject('wrong_scope_cross_family','ts.actual',lambda m:m['cells'][0].update(receipt=manifests['rust.fixed']['cells'][0]['receipt']))
 reject('stale_source_ticket_reorder','rust.reorder',lambda m:m['cells'][0].update(receipt=manifests['rust.fixed']['cells'][0]['receipt']))
 reject('overstate_scope','ts.actual',lambda m:m['scope'].update(authority_limit='PRODUCTION_SAFE'))
 reject('overstate_horizon100','rust.fixed',lambda m:m['scope']['horizon'].update(steps=100))
 reject('overstate_invariant','ts.actual',lambda m:m['scope']['horizon'].update(kind='INVARIANT',steps=None))
 reject('invent_measure','rust.fixed',lambda m:m['partition']['measurement'].update(denominator='all reachability or software confidence'))
 reject('alter_requirement','ts.actual',lambda m:m['requirements'][0].update(origin='UNRATIFIED_ALTERNATIVE'))
 reject('runtime_cut_upgrade','rust.fixed',lambda m:m['scope'].update(cut='whole app effect trace'))
 reject('upgrade_unknown_to_proved','ts.clock',lambda m:next(c for c in m['cells'] if c['status'].startswith('UNKNOWN')).update(status='PROVED_CONDITIONAL'))
 reject('upgrade_point_to_uniform','ts.clock',lambda m:next(c for c in m['cells'] if c['status']=='REFUTED_AT_SCOPED_NATIVE_POINT').update(status='REFUTED_IN_DECLARED_REGION'))
 reject('change_coarse_post_constraint','ts.actual',lambda m:next(iter(m['coarse_design']['allowed_rows'].values()))['allowed'].update(pd_matches=False))
 reject('incomplete_coarse_table','rust.fixed',lambda m:m['coarse_design']['allowed_rows'].pop(next(iter(m['coarse_design']['allowed_rows']))))
 reject('falsely_link_amount_unmapped','rust.amount_design_unmapped',lambda m:m['refinement_receipts'][0].update(receipt=manifests['rust.fixed']['refinement_receipts'][0]['receipt']))
 reject('cross_region_refinement_receipt','ts.actual',lambda m:m['refinement_receipts'][0].update(receipt=m['refinement_receipts'][1]['receipt']))
 for name,a,b in [('compare_languages', 'ts.actual','rust.fixed'),('compare_different_coarse_support', 'rust.fixed','rust.amount_design_refined')]:
  try:cmp(a,b)
  except Refused as e:controls[name]=str(e)
  else:raise Refused('incomparable compared')
 # Actual proposed source ledger remains available; counts are exact interface
 # cardinalities and status cells, NEVER software test coverage/quality scores.
 return {'schema':'SBS.CommonEvaluabilityExperiment.1','manifests':manifests,
         'in_process_trusted_receipts':issuer.evidence,
         'verified_scope_summaries':reports,'independent_changed_source_comparisons':deltas,
         'reorder_scope_limit':source_reorder,'rejection_controls':controls,
         'interpretation':'independent coarse designs A/Shadow and requirement-driven amount split; native source qualification reused from accepted archives, not new full app executions; no test-based percentage, multi-step promise or production proof'}
if __name__=='__main__':print(json.dumps(main(),sort_keys=True,indent=2))
