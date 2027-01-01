"""Offline archive verification; no subprocess, compile, timing or network.
Verify exact input reconstruction, prior qualification receipt identity,
output bytes using independent oracle, and observed measurement accounting.
"""
import argparse,hashlib,importlib.util,json,statistics,sys
from pathlib import Path
sys.dont_write_bytecode=True
R=Path(__file__).resolve().parent
def sha(raw):return hashlib.sha256(raw).hexdigest()
def fsha(p):return sha(p.read_bytes())
def check(x,m):
    if not x:raise ValueError(m)
def manifest(root,name):
    found=set()
    for l in (root/name).read_text().splitlines():
        h,n=l.split('  ',1)
        p=Path(n)
        check(not p.is_absolute() and '..' not in p.parts and n not in found,'bad manifest path')
        found.add(n);check(fsha(root/p)==h,f'seal mismatch {name}:{n}')
    return found
def mod(k,p):
    s=importlib.util.spec_from_file_location(k,p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
def main():
    p=argparse.ArgumentParser();p.add_argument('--repo-root',type=Path,help='optional current folder containing sibling code-formalization and shadow repos; does not modify them')
    x=p.parse_args()
    files=manifest(R,'ARCHIVE.sha256')
    actual={str(p.relative_to(R)) for p in R.rglob('*') if p.is_file() and p.name!='ARCHIVE.sha256'}
    check(files==actual,'unrecognized/missing archive file')
    for k in ('static-original','portable-one','perf'):manifest(R/k,'MANIFEST.sha256')
    manifest(R/'perf','PERF-RESULTS.sha256')
    pins=json.loads((R/'source-snapshots.json').read_text())
    for n,h in pins.items():
        check(fsha(R/'pinned-source'/n)==h,'source snapshot drift')
        if x.repo_root:check(fsha(x.repo_root/n)==h,'live repo source or evidence drift '+n)
    prev=json.loads((R/'portable-one/previous-denial.json').read_text())
    check(prev['outer_exit']==1 and prev['actual_error']=='time: sysctl kern.clockrate: Operation not permitted' and prev['status']=='WRAPPER_PERMISSION_DENIED_NO_COMPILE_RECEIPT_NO_RUST_PARITY','denial receipt changed')
    one=json.loads((R/'portable-one/portable-attempt.json').read_text())
    check(one['status']=='DIRECT_COMPILE_AND_ONE_FIXTURE_EXACT' and one['direct_compile_completed'],'one fixture acceptance')
    check(one['source_sha256']==fsha(R/'portable-one/kernel.rs')==fsha(R/'perf/kernel.rs') and len(one['processes'])==6 and all(q['direct_exit']==0 for q in one['processes']),'compiler/source receipt')
    oracle=mod('archive_oracle',R/'perf/oracle.py')
    tiny=oracle.verify((R/'portable-one/wide-mixed.bin').read_bytes(),(R/'portable-one/portable-output.bin').read_bytes())
    check(tiny==one['proof'] and set(one['output_modes'].values())=={tiny['output_sha256']},'tiny independent proof')
    # Exact archived dependency paths, not mutation of the historical source.
    # Uses the original sealed recipe function with the two explicit pinned
    # input file locators substituted. Does not execute a native/application
    # module and does not perform a timed run.
    cases=mod('archive_cases',R/'perf/cases.py')
    s=R/'pinned-source'
    cases.ARCHIVE=s/'code-formalization/experiments/observation-certificates/bounded-evaluability/results.json'
    cases.SHADOW=s/'shadow/crates/shadow-domain/src/recipe/raw_foundation_denoise.rs'
    perf=json.loads((R/'perf/perf-attempt.json').read_text())
    check(perf['status']=='ALL_THREE_COMPLETE_EXACT' and perf['binary_sha256']==one['binary_sha256'] and perf['binary_receipt_sha256']==fsha(R/'portable-one/portable-attempt.json'),'perf receipt binding')
    check(len(perf['records'])==3 and perf['RSS']=='UNAVAILABLE_NOT_MEASURED_OR_ENFORCED','perf count/RSS')
    modes={'original','instrumented','compact','rust'}
    reports=[]
    for (case,raw),r in zip(cases.cases(),perf['records']):
        name=case['name'];inp=(R/'perf'/(name+'.input.bin')).read_bytes();out=(R/'perf'/(name+'.output.bin')).read_bytes()
        # JSON round trip canonicalizes Python terminal tuples to JSON arrays;
        # their order/content and the complete input bytes must remain equal.
        check(json.dumps(case,sort_keys=True,separators=(',',':'))==json.dumps(r['case'],sort_keys=True,separators=(',',':')) and raw==inp,'generated case or metadata divergence '+name)
        proof=oracle.verify(inp,out);check(proof==r['proof'],'independent exact result '+name)
        check(set(r['admission'])==set(r['cold'])==set(r['warm'])==modes and r['status']=='COMPLETE_EXACT_PROCESS_OUTPUTS','measurement record')
        hs=proof['output_sha256']
        for m in modes:
            check(len(r['cold'][m])==3,'cold sample count')
            for q,n in [(r['admission'][m],1)]+[(q,1) for q in r['cold'][m]]+[(r['warm'][m],6)]:
                check(q['direct_exit']==0 and q['output_sha256']==hs and q['repeat']==n and len(q['phase']['samples'])==n and q['phase']['products']==proof['products'],'measurement byte/result/repetition binding')
        measured={}
        for m in ('compact','rust'):
            vals=[q['kernel_ms'] for q in r['warm'][m]['phase']['samples'][1:]]
            med=statistics.median(vals)
            check(med==r['summary']['by_mode'][m]['warm_retained']['kernel_ms']['median_ms'],'reported kernel median drift')
            measured[m]=med
        check(measured['compact']/measured['rust']==r['summary']['warm_conditional_ratios']['compact_over_rust_kernel_ms']['ratio'],'reported ratio drift')
        reports.append({'name':name,'input_sha256':proof['input_sha256'],'output_sha256':hs,'native_binary_hash_from_historical_receipt':one['binary_sha256'],'cold_processes_verified_per_mode':3,'warm_process_final_output_verified_per_mode':1,'reported_retained_kernel_median_ms':measured,'reported_ratio':measured['compact']/measured['rust']})
    print(json.dumps({'status':'ARCHIVE_EXACT_INPUT_ORACLE_RECEIPT_REPLAY','archive_files':len(files),'current_repo_pins_checked':bool(x.repo_root),'native_compiled_or_run':False,'timing_rerun':False,'one_fixture':tiny,'cases':reports},sort_keys=True,indent=2))
if __name__=='__main__':main()
