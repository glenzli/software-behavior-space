"""Exact Wave pure guard capability; source evidence sealed, no new parser."""
import hashlib,json,itertools,math,subprocess
from pathlib import Path
BASE=Path.home()/'lab/code-formalization';REPO=Path.home()/'lab/wave'
REV='cf34e65de3b8ca73e1b163ba144320520d5403f5'
EVID='53f1625a8dc9ab3c245f76681619321556e1d9392529c802cefebbf3576f7585'
AUDITOR='f88c4a26b9a94284ea740203fefc1ac65754e4971b49453084bc4eba4ce4e503'
KEYS=('threshold','attack','release')
DOM=dict(zip(KEYS,((-32768,32767),(0,65535),(0,65535))))
TYPES=dict(zip(KEYS,('i16','u16','u16')))
sha=lambda b:hashlib.sha256(b).hexdigest()
canon=lambda v:json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':'))
dig=lambda v:sha(canon(v).encode())
def fixed(p,h):
    b=p.read_bytes();assert sha(b)==h,'Wave sealed artifact changed';return b
def git(*args):return subprocess.check_output(['git','-C',str(REPO),*args],timeout=5,stderr=subprocess.DEVNULL)
def check_bytes(b,pinned,head,live,blob):
    assert sha(pinned)==b['sha256'] and blob==b['blob'],'Wave pinned binding mismatch'
    assert pinned==head==live,'Wave source changed against verified fixed/HEAD/live bindings'
def bounds(expr):
    v={k:[None,None] for k in KEYS}
    def visit(x):
        assert isinstance(x,list) and len(x)==3
        op,a,b=x
        if op=='and':visit(a);visit(b);return
        assert op in ('le','ge') and len(a)==len(b)==2
        if a[0]=='lit' and b[0]=='var':k,n=b[1],a[1];j=int(op=='ge')
        else:assert a[0]=='var' and b[0]=='lit';k,n=a[1],b[1];j=int(op=='le')
        assert k in DOM and type(n)is int and DOM[k][0]<=n<=DOM[k][1] and v[k][j] is None
        v[k][j]=n
    visit(expr)
    assert all(a is not None and b is not None and a<=b for a,b in v.values())
    return v
def source():
    arc=BASE/'experiments/observation-certificates/wave-guard-factors'
    e=json.loads(fixed(arc/'evidence.json',EVID))
    fixed(arc/'audit_wave.py',AUDITOR)
    artifacts=e['archived_artifact_hashes']
    for p,h in artifacts.items():fixed(BASE/p,h)
    plan=json.loads((BASE/'experiments/compile/evidence/plan.json').read_bytes())
    c=next(x for x in plan['cases'] if x['id']=='wave_dynamics');r=next(x for x in c['revisions'] if x['revision']==REV);ext=r['extraction'];ir=ext['ir']
    assert ext['ok'] and ir['result']=='bool' and ir['effects']==[]
    assert [(p['name'],p['type'],p['min'],p['max']) for p in ir['params']]==[(k,'int',*DOM[k]) for k in KEYS]
    b=e['source_bindings'][REV];assert set(b)=={s['file'] for s in ext['sources']}|set(ext['absentSources'])
    live_rev=git('rev-parse','HEAD').decode().strip()
    for p,q in b.items():
        if q.get('status')=='absent':
            assert not (REPO/p).exists()
            for rev in (REV,live_rev):
                assert subprocess.run(['git','-C',str(REPO),'cat-file','-e',rev+':'+p],capture_output=True,timeout=5).returncode!=0
        else:
            check_bytes(q,git('show',REV+':'+p),git('show',live_rev+':'+p),(REPO/p).read_bytes(),git('rev-parse',REV+':'+p).decode().strip())
            assert any(s['file']==p and s['sha256']==q['sha256'] and s['blob']==q['blob'] for s in ext['sources'])
    s=next(x for x in e['supported'] if x['revision']==REV)
    assert bounds(ir['expr'])==s['intervals']
    contract=json.loads((BASE/'experiments/compile'/c['contractPath']).read_bytes())
    assert contract==c['contract'] and contract['params']==ir['params'] and contract['requires']==['lit',True] and contract['result']=='bool'
    ex=contract['ensures'][0]['expr'];assert ex[:2]==['eq',['var','result']]
    ref=bounds(ex[2])
    req={'kind':'axis-guard-equivalence/1','box':{k:list(v) for k,v in DOM.items()},'reference':ref,'observe':'source-and-contract-result'}
    ident={'source_id':'wave-guard','language':'Rust','source_sha256':b[c['file']]['sha256'],'ir_sha256':dig(ir),'accepted_source_artifact_sha256':EVID,'source_detail':REV+':'+c['file'],'source_evidence':'actual sealed Rust AST/typed helper plus archived native-replay evidence; no new Rust execution','domain_sha256':dig({'types':TYPES,'domain':DOM}),'revision':REV,'head_revision':live_rev,'source_bindings':b,'function_sha256':s['function_sha256'],'ast_extraction_sha256':dig(ext),'independent_contract_sha256':c['contractSha256']}
    return {'ir':ir,'family':'wave-axis-guard','source_id':'wave-guard','identity':ident,'full_points':math.prod(b-a+1 for a,b in DOM.values()),'source_ranges':s['intervals'],'standard_requirement':req}
def requirement(r):
    assert isinstance(r,dict) and set(r)=={'kind','box','reference','observe'} and r['kind']=='axis-guard-equivalence/1' and r['observe']=='source-and-contract-result','unsupported Wave requirement (only product-box axis conjunction with final paired result)'
    for a in ('box','reference'):
        assert isinstance(r[a],dict) and set(r[a])==set(KEYS)
        for k,t in r[a].items():
            assert isinstance(t,list) and len(t)==2 and all(type(v)is int for v in t) and DOM[k][0]<=t[0]<=t[1]<=DOM[k][1],'nonempty typed closed interval required'
    return r
def length(*rs):return max(0,min(x[1] for x in rs)-max(x[0] for x in rs)+1)
def cuts(q,s,c):return sorted({q[0],q[1]+1,*(v for a,b in (s,c) for v in (a,b+1) if q[0]<v<=q[1])})
def eval_expr(e,x):
    op,*a=e
    if op=='var':return x[a[0]]
    if op=='lit':return a[0]
    l,r=(eval_expr(v,x) for v in a)
    return {'le':lambda:l<=r,'ge':lambda:l>=r,'and':lambda:l and r}[op]()
def eval_ref(r,x):return all(a<=x[k]<=b for k,(a,b) in r['reference'].items())
def produce(m,r):
    s=m['source_ranges'];q=r['box'];c=r['reference']
    rows={k:{'N':length(q[k]),'S':length(q[k],s[k]),'C':length(q[k],c[k]),'J':length(q[k],s[k],c[k])} for k in KEYS}
    n,a,b,j=(math.prod(rows[k][z] for k in KEYS) for z in ('N','S','C','J'))
    count={'00':n-a-b+j,'01':b-j,'10':a-j,'11':j}
    # Witness only: constant-size AND pair, one common concrete value per axis.
    carry={'11':{}}
    for k in KEYS:
        nxt={}
        for u,x in carry.items():
            for v in cuts(q[k],s[k],c[k])[:-1]:
                p=f'{int(s[k][0]<=v<=s[k][1])}{int(c[k][0]<=v<=c[k][1])}'
                w=''.join(str(int(a==b=='1')) for a,b in zip(u,p))
                nxt.setdefault(w,x|{k:v})
        carry=nxt
    w=next((carry[k] for k in ('01','10') if k in carry),None)
    return {'verdict':'REFUTED' if count['01']+count['10'] else 'PROVED','source_identity_sha256':dig(m['identity']),'requirement_sha256':dig(r),'axis_factors':rows,'joint_counts':count,'counterexample':w}
def verify(m,r,c,budget):
    # Independent local segment classification + weighted AND convolution;
    # no reliance on producer's product/count formula. Check whole source IR
    # predicate for concrete witness, not merely certificate labels.
    assert set(c)=={'verdict','source_identity_sha256','requirement_sha256','axis_factors','joint_counts','counterexample'}
    assert c['source_identity_sha256']==dig(m['identity']) and c['requirement_sha256']==dig(r),'stale Wave source/requirement binding'
    s=bounds(m['ir']['expr']);assert s==m['source_ranges']
    q=r['box'];ref=r['reference'];carry={'11':1};seg=0
    for k in KEYS:
        lo,hi=q[k]; endpoints=sorted(set([lo,hi+1]+[max(lo,min(hi+1,x)) for a,b in (s[k],ref[k]) for x in (a,b+1)]))
        masks={u:0 for u in ('00','01','10','11')}
        for a,b in zip(endpoints,endpoints[1:]):
            assert a<b
            bits=[(v[0]<=a<=v[1],v[0]<=b-1<=v[1]) for v in (s[k],ref[k])]
            assert all(x==y for x,y in bits)
            masks[''.join(str(int(x)) for x,y in bits)]+=b-a;seg+=1
        assert sum(masks.values())==hi-lo+1
        assert c['axis_factors'][k]==dict(N=sum(masks.values()),S=masks['10']+masks['11'],C=masks['01']+masks['11'],J=masks['11'])
        nxt={u:0 for u in masks}
        for u,w in carry.items():
            for v,z in masks.items():nxt[''.join(str(int(a==b=='1')) for a,b in zip(u,v))]+=w*z
        carry=nxt
    full=math.prod(hi-lo+1 for lo,hi in q.values())
    assert sum(carry.values())==full and c['joint_counts']==carry
    bad=carry['01']+carry['10'];w=c['counterexample'];assert c['verdict']==('REFUTED' if bad else 'PROVED')
    if bad:
        assert set(w)==set(KEYS) and all(type(w[k])is int and q[k][0]<=w[k]<=q[k][1] for k in KEYS)
        assert eval_expr(m['ir']['expr'],w)!=eval_ref(r,w)
    else:assert w is None
    assert seg<=budget,'Wave local segment budget exceeded'
    return {'full_points':full,'checked_local_segments':seg,'global_paired_classes':sum(v>0 for v in carry.values()),'joint_counts':carry,'counterexample_points':bad,'full_enumeration_points':0}
def enumerate_bounded(m,r,cap):
    n=math.prod(hi-lo+1 for lo,hi in r['box'].values());assert n<=cap
    out=dict.fromkeys(('00','01','10','11'),0)
    for v in itertools.product(*(range(r['box'][k][0],r['box'][k][1]+1) for k in KEYS)):
        x=dict(zip(KEYS,v));out[f"{int(eval_expr(m['ir']['expr'],x))}{int(eval_ref(r,x))}"]+=1
    return n,out
