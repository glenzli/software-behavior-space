"""Read-only restricted source check of Wave guards plus exact interval-factor oracle.
No compiler, native execution, external solver, or project mutations.
"""
from pathlib import Path
import subprocess,json,re,hashlib,itertools,random,sys

ROOT=Path.home()/'lab'
WAVE=ROOT/'wave'
SBS=ROOT/'code-formalization'
OUT=Path(__file__).resolve().parent
PLAN=SBS/'experiments/compile/evidence/plan.json'
RUN=SBS/'experiments/compile/evidence/run.json'
AUDIT=SBS/'experiments/compile/evidence/audit.json'
CONTRACT=SBS/'experiments/compile/contracts/dynamics.json'
MIX='crates/echo-domain/src/assembly/mix.rs'
ADJ='crates/echo-domain/src/adjustment.rs'
LIB='crates/echo-domain/src/lib.rs'
ABSENT='crates/echo-domain/src/adjustment/mod.rs'
DOM={'i16':(-32768,32767),'u16':(0,65535)}
sha=lambda b:hashlib.sha256(b).hexdigest()
def git(*args,allow_fail=False):
    r=subprocess.run(['git',*args],cwd=WAVE,capture_output=True)
    if not allow_fail: assert r.returncode==0, (args,r.stderr.decode())
    return r
def blob(rev,path):return git('show',rev+':'+path).stdout
def one(pattern,text,flags=0):
    m=list(re.finditer(pattern,text,flags));assert len(m)==1,(pattern,len(m))
    return m[0]
def num(x):return int(x.replace('_',''))

def bindings(rev):
    files={p:blob(rev,p) for p in [MIX,ADJ,LIB]}
    assert git('cat-file','-e',rev+':'+ABSENT,allow_fail=True).returncode!=0
    mix,adj,lib=(files[p].decode() for p in [MIX,ADJ,LIB])
    one(r'^use crate::adjustment as limits;\s*$',mix,re.M)
    one(r'^mod adjustment;\s*$',lib,re.M)
    return mix,adj,lib,{p:{'sha256':sha(b),'blob':git('rev-parse',rev+':'+p).stdout.decode().strip()} for p,b in files.items()}|{ABSENT:{'status':'absent'}}

def parse_const(term,typ,src):
    if not term.startswith('limits::'):
        v=num(term)
    else:
        name=term.split('::')[1]
        m=one(r'^pub const '+name+r': (i16|u16) = (-?[0-9_]+);$',src,re.M)
        assert m[1]==typ
        v=num(m[2])
    assert DOM[typ][0]<=v<=DOM[typ][1]
    return v

def parse_range(clause,types,adj):
    tok=re.sub(r'\s+','',clause)
    atom=r'(limits::[A-Z_]+|-?[0-9_]+)'
    m=re.fullmatch(r'\('+atom+r'\.\.='+atom+r'\)\.contains\(&([a-z_]+)\)',tok)
    assert m is not None,('unsupported clause',tok)
    x=m[3];typ=types[x]
    return x,(parse_const(m[1],typ,adj),parse_const(m[2],typ,adj))

def helper(mix,adj):
    f=one(r'^fn valid_dynamics_times\((.*?)\) -> bool \{(.*?)^\}',mix,re.M|re.S)
    entries=[re.fullmatch(r'\s*([a-z_]+): (i16|u16)\s*',x) for x in f[1].split(',')]
    assert all(m is not None for m in entries)
    types={m[1]:m[2] for m in entries}
    assert types=={'threshold':'i16','attack':'u16','release':'u16'}
    atoms=[parse_range(x,types,adj) for x in f[2].strip().split('&&')]
    assert len(atoms)==3 and {x for x,_ in atoms}==set(types)
    return types,dict(atoms),sha(f.group(0).encode()),mix.count('\n',0,f.start())+1

def compressor(mix,adj):
    variant=one(r'^    Compressor \{([^{}]+)\},',mix,re.M)
    field_types={}
    for x in variant[1].split(','):
        if not x.strip(): continue
        m=re.fullmatch(r'\s*([a-z_]+): (bool|i16|u16)\s*',x)
        assert m is not None
        field_types[m[1]]=m[2]
    assert field_types=={'enabled':'bool','threshold_centibels':'i16','ratio_tenths':'u16','attack_millis':'u16','release_millis':'u16','makeup_centibels':'i16'}
    f=one(r'Self::Compressor\s*\{([^{}]*)\}\s*=>\s*\{([^{}]*)\}',mix,re.S)
    bound={x.strip() for x in f[1].split(',') if x.strip()}
    assert bound==set(field_types)-{'enabled'}|{'..'}
    atoms=[]
    for clause in f[2].strip().split('&&'):
        tok=re.sub(r'\s+','',clause)
        if tok=='valid_dynamics_times(threshold_centibels,attack_millis,release_millis)':
            hty,h,_,_=helper(mix,adj)
            mapnames={'threshold':'threshold_centibels','attack':'attack_millis','release':'release_millis'}
            assert all(hty[k]==field_types[mapnames[k]] for k in h)
            atoms.extend((mapnames[k],v) for k,v in h.items())
        else: atoms.append(parse_range(clause,field_types,adj))
    types={k:v for k,v in field_types.items() if v!='bool'}
    assert len(atoms)==5 and {x for x,_ in atoms}==set(types)
    return types,dict(atoms),sha(f.group(0).encode()),mix.count('\n',0,f.start())+1

def flatten(expr):
    if expr[0]=='and':
        assert len(expr)==3
        return flatten(expr[1])+flatten(expr[2])
    return [expr]
def expr_intervals(expr,types):
    intervals={x:[None,None] for x in types}
    for op,l,r in flatten(expr):
        assert op in ('ge','le')
        if l[0]=='var' and r[0]=='lit': name,val=l[1],r[1];idx=0 if op=='ge' else 1
        elif l[0]=='lit' and r[0]=='var': name,val=r[1],l[1];idx=0 if op=='le' else 1
        else: raise ValueError('non-axis predicate')
        assert intervals[name][idx] is None and isinstance(val,int)
        intervals[name][idx]=val
    assert all(None not in v for v in intervals.values())
    return {k:tuple(v) for k,v in intervals.items()}

def contract_intervals(raw,types):
    assert raw['requires']==['lit',True] and raw['result']=='bool' and len(raw['ensures'])==1
    e=raw['ensures'][0]['expr'];assert e[:2]==['eq',['var','result']]
    assert {p['name']:(p['min'],p['max']) for p in raw['params']}=={k:DOM[v] for k,v in types.items()}
    return expr_intervals(e[2],types)

def inter(*ranges):
    a=max(r[0] for r in ranges);b=min(r[1] for r in ranges)
    return (a,b)
def size(r):return max(0,r[1]-r[0]+1)
def prod(xs):
    p=1
    for x in xs:p*=x
    return p
def local(q,s,c):
    q=tuple(q);n=size(q);a=size(inter(q,s));b=size(inter(q,c));j=size(inter(q,s,c))
    if n==0:return {'00':0,'01':0,'10':0,'11':0},{}
    cuts=sorted({q[0],q[1]+1,*[x for x in [s[0],s[1]+1,c[0],c[1]+1] if q[0]<x<=q[1]]})
    count={'00':0,'01':0,'10':0,'11':0};w={}
    for lo,hi in zip(cuts,cuts[1:]):
        sig=''.join('1' if r[0]<=lo<=r[1] else '0' for r in (s,c))
        count[sig]+=hi-lo
        w.setdefault(sig,lo)
    assert count=={'00':n-a-b+j,'01':b-j,'10':a-j,'11':j}
    return count,w

def interval_answer(types,s,c,q,kind):
    q={k:inter(q[k],DOM[types[k]]) for k in types}
    modules={k:local(q[k],s[k],c[k]) for k in types}
    total=prod(size(r) for r in q.values())
    a=prod(v[0]['10']+v[0]['11'] for v in modules.values())
    b=prod(v[0]['01']+v[0]['11'] for v in modules.values())
    j=prod(v[0]['11'] for v in modules.values())
    got={'00':total-a-b+j,'01':b-j,'10':a-j,'11':j}
    # Reconstruct a coherent witness via constant-size AND-pair state, never
    # pick source/ref marginals independently and never enumerate all products.
    witness={'11':{}}
    for k,(_,ws) in modules.items():
        nxt={}
        for p,x in witness.items():
            for m,v in ws.items():
                agg=''.join('1' if p[i]==m[i]=='1' else '0' for i in (0,1))
                nxt.setdefault(agg,{**x,k:v})
        witness=nxt
    assert set(witness)=={p for p,n in got.items() if n}
    for p,x in witness.items():
        actual=all(s[k][0]<=x[k]<=s[k][1] for k in x)
        expected=all(c[k][0]<=x[k]<=c[k][1] for k in x)
        assert all(q[k][0]<=x[k]<=q[k][1] for k in x)
        assert p==f'{int(actual)}{int(expected)}'
    targets={'diff':('01','10'),'source_only':('10',),'ref_only':('01',),'source_accept':('10','11'),'source_reject':('00','01'),'same_accept':('11',)}[kind]
    count=sum(got[p] for p in targets)
    wt=next((witness[p] for p in targets if p in witness),None)
    return {'result':'sat' if count else 'unsat','query_count':count,'joint_counts':got,'domain':total,'witness':wt}

# Read frozen archive & source, independently derive actual interval formulas.
plan=json.loads(PLAN.read_text())
c=next(x for x in plan['cases'] if x['id']=='wave_dynamics')
assert sha(CONTRACT.read_bytes())==c['contractSha256']
assert json.loads(CONTRACT.read_text())==c['contract']
rawrun=json.loads(RUN.read_text()); rawreplay=json.loads(AUDIT.read_text())['replay']
rows=[next(x for x in a['cases'] if x['id']=='wave_dynamics')['revisions'] for a in (rawrun,rawreplay)]
support=[]; source_memo={}
for idx,r in enumerate(c['revisions']):
    rev=r['revision']
    mix,adj,_,bind=bindings(rev);source_memo[rev]=bind
    for p,x in r['sourceBindings'].items():
        if x['status']=='absent':assert bind[p]['status']=='absent'
        else:assert bind[p]['sha256']==x['sha256'] and bind[p]['blob']==x['blob']
    if idx==0:
        assert not r['extraction']['ok'] and 'fn valid_dynamics_times(' not in mix
        assert not any(v[idx]['rows'] for v in rows)
        continue
    hty,h,hsh,line=helper(mix,adj);spec=contract_intervals(c['contract'],hty)
    ir=r['extraction']['ir'];assert ir['effects']==[] and ir['result']=='bool'
    assert {p['name']:(p['min'],p['max']) for p in ir['params']}=={k:DOM[v] for k,v in hty.items()}
    assert expr_intervals(ir['expr'],hty)==h==spec
    proof=r['model']['proof']
    assert proof['gridSize']=='27' and proof['domainSize']==str(2**48)
    got=interval_answer(hty,h,spec,{k:DOM[t] for k,t in hty.items()},'diff')
    assert got['result']=='unsat' and got['joint_counts']['11']==2377596200
    for run in rows:
        assert run[idx]['revision']==rev and len(run[idx]['rows'])==54
        for record in run[idx]['rows']:
            x=record['input']
            assert record['status']=='observed' and len(record['frames'])==1
            assert record['frames'][0]['input']==x
            assert record['frames'][0]['result']==all(h[k][0]<=x[k]<=h[k][1] for k in hty)
            assert record['agreement']=='agrees'
    support.append({'revision':rev,'function_sha256':hsh,'line':line,'intervals':h,'domain':got['domain'],'accepted':got['joint_counts']['11'],'stored_native_rows_replayed':108})
head=c['revisions'][-1]['revision']; old=c['revisions'][0]['revision']; newer=c['revisions'][1]['revision']
assert git('rev-parse','HEAD').stdout.decode().strip()==head
for p in [MIX,ADJ,LIB]:assert (WAVE/p).read_bytes()==blob(head,p)
ot,oi,osh,ol=compressor(*bindings(old)[:2])
nt,ni,nsh,nl=compressor(*bindings(newer)[:2]);assert ot==nt and oi==ni
ht,hi,_,_=helper(*bindings(head)[:2]); hs=contract_intervals(c['contract'],ht)
baseline=interval_answer(ht,hi,hs,{k:DOM[v] for k,v in ht.items()},'diff')
mutated={**hi,'attack':(1,201)}
changed=interval_answer(ht,mutated,hs,{k:DOM[v] for k,v in ht.items()},'diff')
historical=interval_answer(ot,ni,oi,{k:DOM[v] for k,v in ot.items()},'diff')
assert baseline['query_count']==0
assert changed['query_count']==6001*1981==11887981 and changed['joint_counts']['01']==0
assert historical['query_count']==0 and historical['domain']==2**80
# Check factor oracle vs explicitly enumerated *reduced product domains*, never full domain.
rng=random.Random(20270101)
small=0
for _ in range(128):
    q={}
    for k in ht:
        l,u=hi[k]
        center=rng.choice([DOM[ht[k]][0],l,u,DOM[ht[k]][1]])
        q[k]=inter((center-rng.randrange(5),center+rng.randrange(5)),DOM[ht[k]])
    source=rng.choice([hi,mutated]); pred=interval_answer(ht,source,hs,q,'diff')
    cnt=sum(1 for xx in itertools.product(*(range(lo,hi_+1) for lo,hi_ in q.values()))
            if all(source[k][0]<=v<=source[k][1] for k,v in zip(q,xx)) != all(hs[k][0]<=v<=hs[k][1] for k,v in zip(q,xx)))
    assert cnt==pred['query_count'];small+=prod(size(v) for v in q.values())

variants={
'base':{'types':ht,'source':hi,'reference':hs,'kind':'historical_archived_contract'},
'attack_mutation':{'types':ht,'source':mutated,'reference':hs,'kind':'controlled_virtual_guard_edit_not_repository'},
'compressor_refactor':{'types':ot,'source':ni,'reference':oi,'kind':'real_old_inline_vs_new_helper'},
}
# Fixed, typed product-restriction benchmark corpus. Distinct queries and
# explicit expected verdicts/witnesses; not timing claims.
queries=[]
for variant,v in variants.items():
    types=v['types'];s=v['source'];ref=v['reference']
    qfull={k:DOM[t] for k,t in types.items()}
    for kind in ['diff','source_only','ref_only','source_accept','source_reject','same_accept']:
        queries.append({'id':f'{variant}_full_{kind}','variant':variant,'kind':kind,'query':qfull})
    if variant=='attack_mutation':
        for i,(q,kind) in enumerate([
            ({**qfull,'attack':(200,201)},'diff'),
            ({**qfull,'attack':(201,201),'threshold':(-6000,0),'release':(20,2000)},'source_only'),
            ({**qfull,'attack':(201,201),'threshold':(1,32767)},'diff'),
            ({**qfull,'attack':(1,200)},'diff'),
            ({**qfull,'attack':(201,201),'release':(0,19)},'diff')]):
            queries.append({'id':f'{variant}_conditional_{i}','variant':variant,'kind':kind,'query':q})
    for index in range(32):
        # Choice is frozen in this file: use random but deterministic independent
        # full or near-boundary intervals. Same corpus for all comparators.
        q={}
        for k,t in types.items():
            if rng.randrange(4)==0:q[k]=DOM[t];continue
            x=rng.choice([DOM[t][0],DOM[t][1],*s[k],*ref[k]])
            q[k]=inter((x-rng.randrange(17),x+rng.randrange(17)),DOM[t])
        kind=['diff','source_only','ref_only','same_accept','source_accept','source_reject'][index%6]
        queries.append({'id':f'{variant}_q{index:02d}','variant':variant,'kind':kind,'query':q})
# Ensure no repeated semantic query (benchmark repeated corpus separately).
unique=[];seen=set()
for x in queries:
 key=json.dumps([x['variant'],x['kind'],x['query']],sort_keys=True)
 if key in seen:continue
 seen.add(key)
 v=variants[x['variant']];x['expected']=interval_answer(v['types'],v['source'],v['reference'],x['query'],x['kind'])
 unique.append(x)
queries=unique
corpus={'format':'wave-param-guard-query-corpus/1','variants':variants,'queries':queries,
        'note':'Only verdict/witness comparable to ordinary SMT; counts are analytical extras. All domains typed and finite. No timings in artifact.'}
(OUT/'query-corpus.json').write_text(json.dumps(corpus,ensure_ascii=False,indent=2)+'\n')

def bv(v):return f'(_ bv{v%65536} 16)'
def smt_atom(name,typ,r):
    cmp='bvs' if typ=='i16' else 'bvu'
    return f'(and ({cmp}ge {name} {bv(r[0])}) ({cmp}le {name} {bv(r[1])}))'
def smt_guard(types,intervals):
    return '(and '+' '.join(smt_atom(k,t,intervals[k]) for k,t in types.items())+')'
def smt_prefix(v):
    return ['(set-logic QF_BV)','(set-option :produce-models true)']+[f'(declare-fun {k} () (_ BitVec 16))' for k in v['types']]+[
          f"(define-fun actual () Bool {smt_guard(v['types'],v['source'])})",
          f"(define-fun reference () Bool {smt_guard(v['types'],v['reference'])})"]
def smt_asserts(x,v):
    e={'diff':'(xor actual reference)','source_only':'(and actual (not reference))','ref_only':'(and reference (not actual))','source_accept':'actual','source_reject':'(not actual)','same_accept':'(and actual reference)'}[x['kind']]
    return [f"(assert {smt_guard(v['types'],x['query'])})",f'(assert {e})']
smt=OUT/'smtlib';smt.mkdir()
for name,v in variants.items():
    group=[x for x in queries if x['variant']==name]
    cmds=smt_prefix(v)
    for x in group:
        (smt/(x['id']+'.smt2')).write_text('\n'.join(smt_prefix(v)+smt_asserts(x,v)+['(check-sat)','(exit)'])+'\n')
        cmds += [f"; {x['id']} expected {x['expected']['result']}",'(push 1)',*smt_asserts(x,v),'(check-sat)','(pop 1)']
    (smt/(name+'_incremental.smt2')).write_text('\n'.join(cmds+['(exit)'])+'\n')
# Shared old/new solver script: actual attack limit selected by bitvector
# parameter fixed with an assumption, avoid handicapping direct incremental SMT.
v=variants['base']; typ=v['types']
p=['(set-logic QF_BV)','(set-option :produce-models true)']+[f'(declare-fun {k} () (_ BitVec 16))' for k in typ]+['(declare-fun limit_attack () (_ BitVec 16))',
        '(define-fun actual () Bool (and '+smt_atom('threshold','i16',hi['threshold'])+' (bvuge attack (_ bv1 16)) (bvule attack limit_attack) '+smt_atom('release','u16',hi['release'])+'))',
        f"(define-fun reference () Bool {smt_guard(typ,hs)})"]
for x in queries:
    if x['variant'] not in ('base','attack_mutation'):continue
    val=200 if x['variant']=='base' else 201
    p += [f"; {x['id']} expected {x['expected']['result']}",'(push 1)',f'(assert (= limit_attack {bv(val)}))',*smt_asserts(x,variants[x['variant']]),'(check-sat)','(pop 1)']
(smt/'attack_edit_incremental.smt2').write_text('\n'.join(p+['(exit)'])+'\n')

data={'archived_artifact_hashes':{str(p.relative_to(SBS)):sha(p.read_bytes()) for p in (PLAN,RUN,AUDIT,CONTRACT)},
        'source_bindings':source_memo,'supported':support,
        'wave_head':head,'same_live_fixed':True,
        'old_inline_compressor':{'revision':old,'arm_sha256':osh,'line':ol,'types':ot,'intervals':oi,'ignored_enabled':True},
        'new_helper_compressor':{'revision':newer,'arm_sha256':nsh,'line':nl,'types':nt,'intervals':ni,'ignored_enabled':True},
        'baseline':baseline,'controlled_attack_mutation':changed,'historical_refactor':historical,
        'historical_domain_including_enabled':2**81,
        'historical_accepted_including_enabled':2*historical['joint_counts']['11'],
        'archived_raw_and_replay_rows':sum(x['stored_native_rows_replayed'] for x in support),
        'reduced_interpreter_domain_checks':128,'reduced_interpreter_assignments':small,
        'query_count':len(queries),'query_sat':sum(q['expected']['result']=='sat' for q in queries),
        'query_corpus_sha256':sha((OUT/'query-corpus.json').read_bytes()),
        'smt_files':{str(p.relative_to(OUT)):sha(p.read_bytes()) for p in sorted(smt.iterdir())},
        'limits':'Restricted exact source text shape and archived IR only. No new native execution or SMT run. Controlled virtual edit not historical Wave file. Counts exact for named model and source check.'}
(OUT/'evidence.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:data[k] for k in ['wave_head','same_live_fixed','baseline','controlled_attack_mutation','historical_refactor','historical_accepted_including_enabled','archived_raw_and_replay_rows','reduced_interpreter_domain_checks','reduced_interpreter_assignments','query_count','query_sat']},ensure_ascii=False,indent=2))
