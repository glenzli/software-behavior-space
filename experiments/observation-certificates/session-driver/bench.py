"""Exact integrated session API frame vs explicit strict-full timings.
Different setup/check overhead, same agreement population; not algorithm-only."""
import json,runpy,statistics,time,random,copy
from pathlib import Path
W=Path(__file__).resolve().parent
d=runpy.run_path(str(W/'driver.py'),run_name='session_bench_driver')
s=runpy.run_path(str(W/'session_api.py'),run_name='session_bench')
def ms(f):
    t=time.perf_counter_ns();r=f();return (time.perf_counter_ns()-t)/1e6,r
def stats(xs):return {'samples_ms':xs,'median_ms':statistics.median(xs),'min_ms':min(xs),'max_ms':max(xs)}
cold=[]
for i in range(3):
    api=s['API'](d['Registry'](),d['run_query'])
    t,q=ms(lambda:api.qualify('fixed','rust-shadow-fixed'));assert q['status']=='QUALIFIED';cold.append(t)
r=api.handles['fixed']['session'].m['standard_requirement'];queries=[]
for k in ('enabled','bypassed'):
    for e in (['pre',k],['lit',False],['action','present']):
        v=copy.deepcopy(r);v['post'][k]=e;queries.append(v)
assert len(set(map(s['dig'],queries)))==6
rng=random.Random(20270101);out={'frame':[],'strict-full':[]};counts=[]
for i,r in enumerate(queries):
    modes=['frame','strict-full'];rng.shuffle(modes);rr={}
    for mode in modes:
        budget={'representatives':16,'finite_points':1 if mode=='frame' else 4096}
        t,v=ms(lambda:api.query('fixed',q['receipt'],r,mode,budget,id=str(i)+'-'+mode));assert v['verdict'] in ('PROVED','REFUTED');out[mode].append(t);rr[mode]=v
    assert rr['frame']['coverage']['counts']==rr['strict-full']['coverage']['counts'];counts.append(rr['frame']['coverage']['counts'])
print(json.dumps({'scope':'registered integrated API modes on same source, six distinct constraints, same agreement counts; frame warm checked receipt, strict-full fresh MIR+full validation and compiler assertions, both with receipt pin audit; different setup/check scope, not algorithm-only comparison','unique_constraints':len(queries),'counts':counts,'cold_qualification':stats(cold),'warm_frame_with_pins':stats(out['frame']),'explicit_strict_full':stats(out['strict-full']),'limits':'process-local trusted stat lease, no native app or SMT, no algorithm-only or whole-system speed claim; samples are original observation not deterministic replay'},indent=2))
