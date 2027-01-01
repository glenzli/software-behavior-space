"""Narrow fixed Rust fragment timing; no app runtime or SMT comparison."""
import json,statistics,time,random,runpy
from pathlib import Path
W=Path(__file__).resolve().parent
a=runpy.run_path(str(W/'rust_adapter.py'));clock=time.perf_counter_ns
def ms(fn):
    t=clock();v=fn();return (clock()-t)/1e6,v
extract=[]
for _ in range(5):
    t,m=ms(lambda:a['source']('rust-shadow-fixed'));extract.append(t)
ck=m['checker'];r=m['standard_requirement'];contract=ck['compile_req'](r);ir=m['ir']
def counts(amounts,mult):
    equal=other=0
    for p,b in ck['rows'](amounts):
        if ck['evaluate'](ir,p,b)==contract(p,b):equal+=mult
        else:other+=mult
    return {'equal':equal,'different':other}
# Same frozen typed relation and same exact agreement population; count-only.
# Randomize per-pair evaluation order, no repeated answer memoization.
rng=random.Random(20270101);t={'full_IR_count':[],'frame_count':[]}
for _ in range(15):
    order=[('full_IR_count',lambda:counts(range(256),1)),('frame_count',lambda:counts([0],256))];rng.shuffle(order)
    for name,f in order:
        x,v=ms(f);assert v=={'equal':4096,'different':0};t[name].append(x)
proof=[]
for _ in range(5):
    x,v=ms(lambda:a['relation'](m,r,ir));assert v['verdict']=='PROVED';proof.append(x)
def summary(xs):
    s=sorted(xs);return {'samples_ms':xs,'median_ms':statistics.median(xs),'min_ms':s[0],'max_ms':s[-1]}
print(json.dumps({'scope':'actual isolated Rust owned-frame helper, already checked same typed IR and contract; fixed source extraction includes local pins/AST/MIR compiler; proof validation includes reduced and full direct IR count and 64 compiler constexpr checks; no app runtime, SMT or pipeline speedup claim',
 'counts':{'full_points':4096,'frame_points':16,'representative_multiplicity':256},'source_identity_sha256':a['dig'](m['identity']),
 'fresh_source_extraction':summary(extract),'full_IR_count':summary(t['full_IR_count']),'frame_count':summary(t['frame_count']),
 'combined_proof_validation_on_existing_source':summary(proof),'timing_order':'numbered 15 randomized paired query-only samples, 5 fresh extraction and 5 proof validation samples; no answer memoization; Python process warm; not independent cold process benchmark'},indent=2))
