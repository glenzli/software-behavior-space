import runpy,time,json,statistics,copy,random
from pathlib import Path
W=Path(__file__).resolve().parent;d=runpy.run_path(str(W/'check.py'));clk=time.perf_counter_ns
def ms(fn):
    t=clk();v=fn();return (clk()-t)/1e6,v
def summary(xs):return {'samples_ms':xs,'median_ms':statistics.median(xs),'min_ms':min(xs),'max_ms':max(xs)}
cold=[]
for _ in range(3):
    t,s=ms(lambda:d['Session']('rust-shadow-fixed'));cold.append(t)
r=s.m['standard_requirement'];queries=[]
# Distinct contract declarations on same fixed checked source; no answer memo.
for k in ('enabled','bypassed'):
    for e in (['pre',k],['lit',True],['lit',False],['action','present'],['and',['pre',k],['pre','present']],['and',['pre',k],['pre','enabled']]):
        q=copy.deepcopy(r);q['post'][k]=e
        if d['dig'](q) not in [d['dig'](x) for x in queries]:queries.append(q)
rng=random.Random(20270101);tim={'frame_query_and_check':[],'direct_full_IR_count':[],'warm_frame_with_pins':[],'warm_full_IR_with_pins':[],'pin_check':[],'strict_full_rehash_pin_check':[]}
for req in queries:
    p,x=ms(lambda:s.check_pins());tim['pin_check'].append(p)
    def frame():
        c=d['produce'](s.m,s.sc,req);return d['verify'](s.m,s.sc,req,c)['counts']
    def full():return d['offline'](s.m,req)
    def warm_frame():return s.query(req)['verified']['counts']
    def warm_full():s.check_pins();return full()
    fns=[('frame_query_and_check',frame),('direct_full_IR_count',full),('warm_frame_with_pins',warm_frame),('warm_full_IR_with_pins',warm_full)]
    rng.shuffle(fns);res=[]
    for k,fn in fns:
        t,v=ms(fn);tim[k].append(t);res.append(v)
    assert all(x==res[0] for x in res)
for _ in range(3):
    t,_=ms(lambda:s.check_pins(strict=True));tim['strict_full_rehash_pin_check'].append(t)
print(json.dumps({'scope':'same fresh qualified fixed Rust source and distinct typed contracts; same exact agreement count with different verification strength; warm trusted process-local stat lease; alternatively strict cryptographic tool rehash; no SMT or native runtime comparison','unique_contract_count':len(queries),'source_identity_sha256':s.source_seal,'tool_files_hashed_cold':len(s.paths),'cold_source_tool_qualification':summary(cold),**{k:summary(v) for k,v in tim.items()},'limitations':'cold includes source/MIR/64 compiler assertions and initial tool hashes; warm frame includes producer+independent 16-row checker, direct is one full IR count pass; both warm paths perform exact source+tool metadata pin checks; strict pin rehash reported separately, no whole-app/general solver speed claim'},indent=2))
