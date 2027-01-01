"""Bounded exactly 3 graphs, 3 cold samples and 5 warm samples, four modes.
No compile. Explicit fresh root-exclusive grant mandatory. No system
introspection, no resource measurements; see READY for limitations.
"""
import argparse,hashlib,json,os,random,statistics,subprocess,time
from pathlib import Path
from cases import cases
from oracle import verify
R=Path(__file__).resolve().parent
OLD=R.parent/'sbs-astra62-kernel-bench-portable-0101'
BIN=OLD/'portable-kernel-bin'
OUT=R/'perf-attempt.json'
RECEIPT_SHA='562c35b0cc73c3b5539d46e62b099ab6b6a7e1ac718919203a3ee500558cea37'
BIN_SHA='eddb846f28b9c2b74a06285c2ffffb220454ef6af308badff7d01e9ae4639f29'
KERNEL_SHA='22454ef666daab549189d9afb9420c59e8dbd457a1c14c5514c3fbfc5f9b5269'
PROOF_OUTPUT='38a20824dbe3c6f8c078d96cff3006723b4af43f1da99c983af21c6a98ef5608'
LAB=Path.home()/'lab'
SRC={'powers':'src/behavior/powers.mjs','solve':'src/region/solve.mjs','input':'src/region/input.mjs','check':'src/region/check.mjs','compile_ir':'src/compile/ir.mjs','transfer_challenge':'src/transfer/challenge.mjs'}
MODES=['original','instrumented','compact','rust']
COLD=3; WARM=5
MAX_WINDOW_S=90
def sha(x):return hashlib.sha256(x).hexdigest()
def fsha(p):return sha(p.read_bytes())
def need(ok,msg):
    if not ok:raise ValueError(msg)
def save(x):
    OUT.write_text(json.dumps(x,sort_keys=True,indent=2)+'\n')
def verify_bound():
    names=set()
    for l in (R/'MANIFEST.sha256').read_text().splitlines():
        h,n=l.split('  ',1);need(n not in names and '/' not in n,'seal format')
        names.add(n);need(fsha(R/n)==h,'seal mismatch '+n)
    need(names=={'READY.md','cases.py','portable-perf.py','kernel.rs','bench-js.mjs','oracle.py','pins.json','portable-attempt.json','portable-output.bin'},'seal set')
    need(fsha(R/'kernel.rs')==KERNEL_SHA and fsha(OLD/'kernel.rs')==KERNEL_SHA,'verified kernel source drift')
    need(fsha(R/'portable-attempt.json')==RECEIPT_SHA and fsha(OLD/'portable-attempt.json')==RECEIPT_SHA,'direct compile receipt drift')
    need(fsha(R/'portable-output.bin')==PROOF_OUTPUT and fsha(OLD/'portable-output.bin')==PROOF_OUTPUT,'verified tiny output drift')
    b=json.loads((R/'portable-attempt.json').read_text())
    need(b['status']=='DIRECT_COMPILE_AND_ONE_FIXTURE_EXACT' and b['direct_compile_completed'] and b['source_sha256']==KERNEL_SHA and b['binary_sha256']==BIN_SHA and b['proof']['output_sha256']==PROOF_OUTPUT and set(b['output_modes'].values())=={PROOF_OUTPUT},'compile receipt not accepted')
    need(all(p['direct_exit']==0 for p in b['processes']) and len(b['processes'])==6,'direct subprocess receipt')
    need(fsha(BIN)==BIN_SHA,'already verified binary drift')
    p=json.loads((R/'pins.json').read_text())
    for k,path in SRC.items():need(fsha(LAB/'code-formalization'/path)==p[k],'live JS source drift '+path)
    return b
def cmd(mode,repeat):
    return [str(BIN),str(repeat)] if mode=='rust' else ['node',str(R/'bench-js.mjs'),mode,str(repeat)]
def direct(mode,repeat,raw,deadline):
    left=deadline-time.monotonic()
    need(left>0,'global window exceeded')
    timeout=min(10.0,left)
    need(1<=repeat<=WARM+1,'repetition cap')
    # Existing binary is reused at exactly the verified original path.
    t=time.monotonic_ns()
    p=subprocess.run(cmd(mode,repeat),input=raw,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout,check=False,env={**os.environ,'LC_ALL':'C'})
    elapsed=(time.monotonic_ns()-t)/1e6
    need(p.returncode==0, f'{mode} direct exit {p.returncode}: {p.stderr[-500:]!r}')
    j=[x for x in p.stderr.decode('utf8').splitlines() if x.startswith('{') and x.endswith('}')]
    need(len(j)==1,'phase receipt missing or ambiguous')
    phase=json.loads(j[0]);need(len(phase['samples'])==repeat,'phase sample count')
    need(phase['input_bytes']==len(raw) and phase['output_bytes']==len(p.stdout),'phase input/output accounting')
    need(phase['products']==6,'same relation product count')
    return p.stdout,{'mode':mode,'repeat':repeat,'wall_ms':elapsed,'timeout_seconds':timeout,'direct_exit':p.returncode,
        'output_sha256':sha(p.stdout),'phase':phase}
def vals(m,include):
    a={}
    for record in m:
        for d in include(record['phase']['samples']):
            # Do not compare JS machine construction or output/public rows
            # to Rust kernel. Aggregate separate explicitly named phases.
            d=dict(d)
            if mode_has(d,'setup_ms','build_ms','kernel_ms','materialize_ms','serialize_ms'):
                d['phase_sum_with_normalized_output_ms']=sum(d[k] for k in ('setup_ms','build_ms','kernel_ms','materialize_ms','serialize_ms'))+d.get('machine_ms',0.0)
            d['output_materialize_and_serialize_ms']=d['materialize_ms']+d['serialize_ms']
            for k,v in d.items():a.setdefault(k,[]).append(v)
    return {k:{'median_ms':statistics.median(v),'min_ms':min(v),'max_ms':max(v),'n':len(v)} for k,v in a.items()}
def mode_has(d,*keys):return all(k in d for k in keys)
def summarize(cold,warm):
    ans={}
    for m in MODES:
        w=warm[m]
        ans[m]={'cold_wall_ms':[r['wall_ms'] for r in cold[m]],
                'cold_wall_median_ms':statistics.median(r['wall_ms'] for r in cold[m]),
                'cold_internal':vals(cold[m],lambda s:s),
                'warm_discard_first':w['phase']['samples'][0],
                'warm_retained':vals([w],lambda s:s[1:]),
                'warm_whole_process_wall_ms':w['wall_ms'],
                'warm_read_parse_module_ms':{k:w['phase'][k] for k in ('read_ms','parse_ms','module_load_ms','write_ms') if k in w['phase']}}
    def median(mode,field):return ans[mode]['warm_retained'][field]['median_ms']
    # These ratios are conditional on measured implementation and shape, not
    # general language performance. Numerators/denominators retained explicitly.
    pairs={}
    for m in ('instrumented','compact'):
        for field in ('kernel_ms','phase_sum_with_normalized_output_ms','output_materialize_and_serialize_ms'):
            j=median(m,field);r=median('rust',field)
            pairs[f'{m}_over_rust_{field}']={'js_ms':j,'rust_ms':r,'ratio':j/r if r>0 else None}
    return {'by_mode':ans,'warm_conditional_ratios':pairs}
def main():
    p=argparse.ArgumentParser();p.add_argument('--approved-window',action='store_true');p.add_argument('--perf-three',action='store_true');x=p.parse_args()
    if not(x.approved_window and x.perf_three):p.error('requires explicit new root exclusive perf grant')
    prior=verify_bound()
    need(not OUT.exists(),'one attempt only; no automatic retry')
    log={'status':'STARTED_NO_BENCHMARK_ACCEPTED','manifest_sha256':fsha(R/'MANIFEST.sha256'),'binary_sha256':BIN_SHA,
         'binary_receipt_sha256':RECEIPT_SHA,'rustc_version':prior['rustc_version'],
         'RSS':'UNAVAILABLE_NOT_MEASURED_OR_ENFORCED','candidate_cases':3,
         'window_seconds':MAX_WINDOW_S,'cold_samples':COLD,'warm_retained':WARM,
         'warm_discarded_first':1,'admission_runs_per_mode':1,'records':[]}
    with OUT.open('x') as f:json.dump(log,f);f.write('\n')
    deadline=time.monotonic()+MAX_WINDOW_S
    try:
        for ci,(case,raw) in enumerate(cases()):
            need(time.monotonic()<deadline,'global budget before case')
            # Admission: check original output against independent oracle FIRST.
            # Every other runner and every cold/warm process must equal these bytes.
            reference,first=direct('original',1,raw,deadline)
            ot=time.monotonic_ns();proof=verify(raw,reference);oracle_ms=(time.monotonic_ns()-ot)/1e6
            need(proof['input_sha256']==case['input_sha256'] and proof['output_sha256']==sha(reference),'oracle binding')
            admission={'original':first}
            for mode in MODES[1:]:
                o,r=direct(mode,1,raw,deadline);need(o==reference,'admission output mismatch '+mode);admission[mode]=r
            record={'case':case,'proof':proof,'oracle_ms':oracle_ms,'admission':admission,
                    'status':'PARITY_ONLY_TIMING_PENDING','cold':{m:[] for m in MODES},'warm':{}}
            log['records'].append(record);save(log)
            # Preserve raw case/output for independent replay; each modest size.
            (R/(case['name']+'.input.bin')).write_bytes(raw)
            (R/(case['name']+'.output.bin')).write_bytes(reference)
            for i in range(COLD):
                order=list(MODES);random.Random(7300+ci*10+i).shuffle(order)
                for m in order:
                    o,r=direct(m,1,raw,deadline);need(o==reference,'cold output mismatch '+m)
                    record['cold'][m].append(r)
                save(log)
            order=list(MODES);random.Random(7500+ci).shuffle(order)
            for m in order:
                o,r=direct(m,WARM+1,raw,deadline);need(o==reference,'warm final output mismatch '+m)
                record['warm'][m]=r;save(log)
            record['summary']=summarize(record['cold'],record['warm'])
            record['status']='COMPLETE_EXACT_PROCESS_OUTPUTS';save(log)
            print(case['name'],'exact, 3 cold + 5 retained warm samples per mode',flush=True)
        need(len(log['records'])==3 and verify_bound()['binary_sha256']==BIN_SHA,'final binding')
        log['status']='ALL_THREE_COMPLETE_EXACT';save(log)
    except BaseException as e:
        log['status']='STOPPED_PARTIAL_NO_FULL_BENCHMARK'
        log['error_type']=type(e).__name__;log['error']=str(e);save(log);raise
if __name__=='__main__':main()
