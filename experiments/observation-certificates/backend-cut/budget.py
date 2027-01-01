"""Deterministic derivation only; no new performance runs or system metrics."""
import hashlib,json
from pathlib import Path
R=Path(__file__).resolve().parent
repo=Path.home()/'lab/code-formalization'
def sha(x):return hashlib.sha256(x).hexdigest()
perf_path=repo/'experiments/observation-certificates/kernel-bench/perf/perf-attempt.json'
region_path=repo/'experiments/region/performance.json'
p=perf_path.read_bytes();q=region_path.read_bytes()
assert sha(p)=='136c514f34453cab647ab17913ea402c7728f5b84b67cc297a2f3e06f5435dee'
assert sha(q)==json.loads((R/'pins.json').read_text())['experiments/region/performance.json']
data=json.loads(p);reg=json.loads(q);assert data['status']=='ALL_THREE_COMPLETE_EXACT'
kernels=[]
for r in data['records']:
    a=r['summary']['by_mode']['compact']['warm_retained']['kernel_ms']['median_ms']
    b=r['summary']['by_mode']['rust']['warm_retained']['kernel_ms']['median_ms']
    kernels.append({'name':r['case']['name'],'measured_compact_kernel_median_ms':a,'measured_rust_kernel_median_ms':b,'measured_kernel_ratio':a/b,
                    'derived_extra_cost_break_even_ms':a-b,'recorded_independent_oracle_ms':r['oracle_ms'],
                    'candidate_with_full_new_oracle_ms':b+r['oracle_ms'],
                    'scope':'same fixed graph only; no transfer to smaller CLI graph or full pipeline'})
s=kernels[-1]['measured_kernel_ratio']
# Conditional normalized Amdahl scenarios, no measured f for store query.
scenarios=[]
for f in [0.1,0.25,0.5,0.75,0.9]:
    for h in [0,0.025,0.05]:
        scenarios.append({'hypothetical_affected_fraction':f,'hypothetical_added_cost_as_fraction_of_total':h,
                          'conditional_total_speedup':1/(1-f+f/s+h),'infinite_kernel_speedup_no_extra_cost':1/(1-f)})
m=reg['ms'];T=m['request']+m['firstBuild']+m['firstSolve']+m['firstCheck']
f=m['firstSolve']/T
region={'first_request_build_solve_check_ms':T,'request_ms':m['request'],'build_ms':m['firstBuild'],'solve_ms':m['firstSolve'],'check_ms':m['firstCheck'],
        'measured_whole_solve_fraction_of_first_pipeline':f,'impossible_optimistic_bound_if_ENTIRE_solve_were_22x_faster':1/(1-f+f/s),
        'absolute_limit_if_ENTIRE_solve_cost_vanished':1/(1-f),
        'actual_power_backend_effect_on_region_path':'NONE: region solve invokes dual terminal shortest distances + observation projection, not relation power',
        'repeated_distance_sweep_median_ms':m['distanceMedian'],'repeated_dp_sweep_median_ms':m['dpMedian'],
        'sweep_scope':'classification from already-computed distances, not BFS kernel time'}
out={'scope':'conditional arithmetic from archived measurements, not transferred timing or estimated current production performance',
     'kernel_receipt_sha256':sha(p),'region_measurement_sha256':sha(q),'same_graph_break_even':kernels,
     'conditional_reference_ratio':s,'hypothetical_scenarios':scenarios,
     'minimum_kernel_fraction_for_2x_IF_H_0_and_same_ratio':(1-1/2)/(1-1/s),
     'measured_actual_CLI_power_fraction':'UNKNOWN; no admitted timing profile',
     'region_observation':region}
print(json.dumps(out,sort_keys=True,indent=2))
