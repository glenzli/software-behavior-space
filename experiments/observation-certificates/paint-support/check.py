"""Typed finite record-spread support proof for actual Paint source slice.
Separate AST-checked source IR artifact and independent isolated native digest."""
import json,hashlib,itertools
from pathlib import Path
W=Path(__file__).parent
sha=lambda b:hashlib.sha256(b).hexdigest()
def canon(x):return json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':'))
def dig(x):return sha(canon(x).encode())
def clone(x):return json.loads(json.dumps(x))
D=json.loads((W/'domain.json').read_text())
REQ=json.loads((W/'requirements.json').read_text())
SOURCE_SHA='a90ae7a74796219101137b1a71536f149afb056b6b449b6659a76a7d1e4842d4'
assert sha((W/'source-results.json').read_bytes())==SOURCE_SHA
S=json.loads((W/'source-results.json').read_text());IR=S['ir']
STATE=list(D['state']);ARGS=list(D['action'])
T={f['name']:('opt_num' if f['optional'] else 'num') if f['type']=='number' else 'bool' if f['type']=='boolean' else 'opt_ref' for f in IR['schema']}
assert list(T)==STATE and set(ARGS)=={'sx','sy'}
ENV_TYPES={**{'pre.'+n:t for n,t in T.items()},**{'arg.'+n:'num' for n in ARGS}}
def valid(t,x):
    return ((type(x)is bool) if t=='bool' else (type(x)is int) if t=='num' else
            (type(x)is int or x in ('ABSENT','UNDEF')) if t=='opt_num' else x in ('ABSENT','QUAD') if t=='opt_ref' else False)
assert all(valid(T[k],v) for k,d in D['state'].items() for v in d)
assert all(valid('num',v) and v>0 for d in D['action'].values() for v in d)
def product(obj):
    for v in itertools.product(*obj.values()):yield dict(zip(obj,v))
def count(obj):
    result=1
    for v in obj.values():result*=len(v)
    return result
def compatible(a,b):return a==b or {a,b}=={'num','opt_num'}
def joined(a,b):assert compatible(a,b);return a if a==b else 'opt_num'
def key(op,t,a=(),v=None):return canon([op,t,list(a),v])
class Graph:
    def __init__(self):self.nodes=[];self.keys={}
    def n(self,op,t,a=(),v=None):
        a=list(a)
        # Reflexivity only within exact no-NaN finite typed value model.
        # Optional tags encode presence and opaque values encode identity.
        if op=='eq' and a[0]==a[1]:return self.n('lit','bool',v=True)
        if op=='ite' and a[1]==a[2]:return a[1]
        k=key(op,t,a,v)
        if k in self.keys:return self.keys[k]
        s={v} if op=='input' else {x for i in a for x in self.nodes[i]['support']}
        i=len(self.nodes);self.nodes.append({'op':op,'type':t,'args':a,'value':v,'support':sorted(s)});self.keys[k]=i
        return i
    def t(self,i):return self.nodes[i]['type']
def lower_symbolic(req):
    g=Graph();inputs={n:g.n('input',t,v=n) for n,t in ENV_TYPES.items()}
    pre={n:inputs['pre.'+n] for n in STATE};args={n:inputs['arg.'+n] for n in ARGS}
    def expr(e,record,depth=0):
        assert depth<16;op=e['op'];t=e['type']
        if op=='field':return record[e['name']]
        if op=='arg':return args[e['name']]
        if op=='literal':return g.n('lit',t,v=e['value'])
        if op in ('eq','coalesce'):return g.n(op,t,[expr(a,record,depth+1) for a in e['args']])
        if op=='ite':return g.n(op,t,[expr(e[k],record,depth+1) for k in ('test','then','else')])
        if op=='helper':assert e['name']=='placementScale';return expr(IR['helpers'][e['name']],record,depth+1)
        raise AssertionError(op)
    post=pre|{n:expr(x['value'],pre) for n,x in IR['transition']['overrides'].items()}
    eff={n:expr(IR['helpers'][h],post) for n,h in [('sx','placementScale'),('sy','placementScaleY')]}
    env=inputs|{'post.'+n:i for n,i in post.items()}|{'effective.'+n:i for n,i in eff.items()}
    def term(e):
        op,*a=e
        if op=='var':return env[a[0]]
        if op=='lit':v=a[0];return g.n('lit','num' if type(v)is int else 'opt_num',v=v)
        ids=[term(x) for x in a]
        if op=='eq':assert compatible(g.t(ids[0]),g.t(ids[1]));t='bool'
        elif op=='ite':assert g.t(ids[0])=='bool';t=joined(g.t(ids[1]),g.t(ids[2]))
        else:raise AssertionError(op)
        return g.n(op,t,ids)
    roots={'guarantees':{x['id']:term(x['expr']) for x in req['ensures']},
           'outputs':[term(x) for x in req['observe']['outputs']],'seed':['pre.'+n for n in req['observe']['state']]}
    return g,inputs,post,eff,roots
def dep(nodes,ids):return {v for i in ids for v in nodes[i]['support']}
def closure(nodes,post,q):
    k=set(q['seed'])|dep(nodes,[*q['guarantees'].values(),*q['outputs']]);trace=[sorted(k)]
    while True:
        n=k|dep(nodes,[post[x[4:]] for x in k if x.startswith('pre.')])
        if n==k:return sorted(k),trace
        k=n;trace.append(sorted(k))
def representatives(support):
    d={**{'pre.'+n:v for n,v in D['state'].items()},**{'arg.'+n:v for n,v in D['action'].items()}}
    for p in product({k:d[k] for k in support}):
        yield {k:p.get(k,v[0]) for k,v in d.items()}
def symbolic_row(nodes,post,q,support,point):
    memo={}
    def E(i):
        if i in memo:return memo[i]
        n=nodes[i];op=n['op'];a=n['args']
        if op=='input':v=point[n['value']]
        elif op=='lit':v=n['value']
        elif op=='eq':v=E(a[0])==E(a[1])
        elif op=='ite':v=E(a[1] if E(a[0]) else a[2])
        elif op=='coalesce':
            v=E(a[0]);v=E(a[1]) if v in ('ABSENT','UNDEF') else v
        else:raise AssertionError(op)
        memo[i]=v;return v
    return {'point':{k:point[k] for k in support},'outputs':[E(i) for i in q['outputs']],
            'guarantees':{k:E(i) for k,i in q['guarantees'].items()},'post_projection':{k:E(post[k[4:]]) for k in support if k.startswith('pre.')}}
def coverage(support):
    pre={k:v for k,v in D['state'].items() if 'pre.'+k in support};a={k:v for k,v in D['action'].items() if 'arg.'+k in support}
    full=count(D['state'])*count(D['action']);rep=count(pre)*count(a)
    return {'state_count':count(D['state']),'action_count':count(D['action']),'full_points':full,'state_representatives':count(pre),'action_representatives':count(a),'checked_points':rep,'points_per_rep':full//rep}
def proof(req):
    g,inp,post,eff,q=lower_symbolic(req)
    support,trace=closure(g.nodes,post,q);rows=[symbolic_row(g.nodes,post,q,support,p) for p in representatives(support)]
    bad=next(({'point':r['point'],'failed':k} for r in rows for k,v in r['guarantees'].items() if not v),None)
    return {'verdict':'REFUTED' if bad else 'PROVED','source_certificate_sha256':SOURCE_SHA,'requirement_sha256':dig(req),'nodes':g.nodes,'inputs':inp,'post':post,'effective':eff,'roots':q,
            'support':support,'closure_trace':trace,'coverage':coverage(support),'rows':rows,'counterexample':bad}

# Separate direct interpretation of typed source-IR, rather than DAG.
def direct_source(point):
    # Concrete checker accepts only explicitly declared finite typed points;
    # no coercions, arbitrary Python objects or extra/unknown field tags.
    assert set(point)==set(ENV_TYPES)
    for name,v in point.items():
        side,k=name.split('.',1);dom=D['state' if side=='pre' else 'action'][k]
        assert valid(ENV_TYPES[name],v) and v in dom
    pre={n:point['pre.'+n] for n in STATE};args={n:point['arg.'+n] for n in ARGS}
    def E(e,record):
        op=e['op']
        if op=='field':return record[e['name']]
        if op=='arg':return args[e['name']]
        if op=='literal':return e['value']
        if op=='eq':return E(e['args'][0],record)==E(e['args'][1],record)
        if op=='ite':return E(e['then'] if E(e['test'],record) else e['else'],record)
        if op=='coalesce':
            x=E(e['args'][0],record);return E(e['args'][1],record) if x in ('ABSENT','UNDEF') else x
        if op=='helper':return E(IR['helpers'][e['name']],record)
        raise AssertionError(op)
    out=dict(pre)
    for n,v in IR['transition']['overrides'].items():out[n]=E(v['value'],pre)
    eff={n:E(IR['helpers'][h],out) for n,h in [('sx','placementScale'),('sy','placementScaleY')]}
    return out,eff
def direct_row(req,support,p):
    out,eff=direct_source(p);env=p|{'post.'+k:v for k,v in out.items()}|{'effective.'+k:v for k,v in eff.items()}
    def E(x):
        op,*a=x
        if op=='var':return env[a[0]]
        if op=='lit':return a[0]
        if op=='eq':return E(a[0])==E(a[1])
        if op=='ite':return E(a[1] if E(a[0]) else a[2])
        raise AssertionError(op)
    return {'point':{k:p[k] for k in support},'outputs':[E(x) for x in req['observe']['outputs']],
            'guarantees':{x['id']:E(x['expr']) for x in req['ensures']},'post_projection':{k:out[k[4:]] for k in support if k.startswith('pre.')}}

# Independent symbolic certificate verifier: typed graph and source IR
# equation lookup, root requirement check, support closure, representatives.
def check(req,cert):
    assert cert['source_certificate_sha256']==SOURCE_SHA and cert['requirement_sha256']==dig(req)
    nodes=cert['nodes'];lookup={}
    for i,n in enumerate(nodes):
        op,t,a,v=n['op'],n['type'],n['args'],n['value'];assert all(type(j)is int and 0<=j<i for j in a);types=[nodes[j]['type'] for j in a]
        if op=='input':assert not a and ENV_TYPES[v]==t
        elif op=='lit':assert not a and valid(t,v)
        elif op=='eq':assert len(a)==2 and a[0]!=a[1] and compatible(*types) and t=='bool' and v is None
        elif op=='ite':assert len(a)==3 and types[0]=='bool' and t==joined(types[1],types[2]) and a[1]!=a[2] and v is None
        elif op=='coalesce':assert types==['opt_num','num'] and t=='num' and v is None
        else:raise AssertionError(op)
        assert set(n['support'])==({v} if op=='input' else {x for j in a for x in nodes[j]['support']})
        k=key(op,t,a,v);assert k not in lookup;lookup[k]=i
    def N(op,t,a=(),v=None):
        if op=='eq' and a[0]==a[1]:return lookup[key('lit','bool',v=True)]
        if op=='ite' and a[1]==a[2]:return a[1]
        return lookup[key(op,t,a,v)]
    inputs={k:N('input',t,v=k) for k,t in ENV_TYPES.items()};assert cert['inputs']==inputs
    def E(e,record,depth=0):
        assert depth<16
        op=e['op'];t=e['type']
        if op=='field':i=record[e['name']]
        elif op=='arg':i=inputs['arg.'+e['name']]
        elif op=='literal':i=N('lit',t,v=e['value'])
        elif op in ('eq','coalesce'):i=N(op,t,[E(x,record,depth+1) for x in e['args']])
        elif op=='ite':i=N(op,t,[E(e[k],record,depth+1) for k in ('test','then','else')])
        elif op=='helper':assert e['name']=='placementScale';i=E(IR['helpers'][e['name']],record,depth+1)
        else:raise AssertionError(op)
        assert nodes[i]['type']==t
        return i
    record={n:inputs['pre.'+n] for n in STATE}
    out={}
    for n in STATE:
        out[n]=E(IR['transition']['overrides'][n]['value'],record) if n in IR['transition']['overrides'] else record[n]
    assert out==cert['post'];eff={'sx':E(IR['helpers']['placementScale'],out),'sy':E(IR['helpers']['placementScaleY'],out)};assert eff==cert['effective']
    env=inputs|{'post.'+n:j for n,j in out.items()}|{'effective.'+n:j for n,j in eff.items()}
    def Q(e):
        op,*a=e
        if op=='var':return env[a[0]]
        if op=='lit':return N('lit','num' if type(a[0])is int else 'opt_num',v=a[0])
        ids=[Q(x) for x in a]
        if op=='eq':assert compatible(nodes[ids[0]]['type'],nodes[ids[1]]['type']);return N('eq','bool',ids)
        if op=='ite':assert nodes[ids[0]]['type']=='bool';return N('ite',joined(nodes[ids[1]]['type'],nodes[ids[2]]['type']),ids)
        raise AssertionError(op)
    roots={'guarantees':{x['id']:Q(x['expr']) for x in req['ensures']},'outputs':[Q(x) for x in req['observe']['outputs']],'seed':['pre.'+n for n in req['observe']['state']]}
    assert roots==cert['roots'] and all(nodes[j]['type']=='bool' for j in roots['guarantees'].values())
    initial=set(roots['seed'])|{v for j in [*roots['guarantees'].values(),*roots['outputs']] for v in nodes[j]['support']}
    trace=cert['closure_trace'];assert trace and set(trace[0])==initial
    for a,b in zip(trace,trace[1:]):
        assert set(b)==set(a)|{v for k in a if k.startswith('pre.') for v in nodes[out[k[4:]]]['support']} and len(b)>len(a)
    support=cert['support'];assert set(support)==set(trace[-1]) and initial<=set(support) and all(set(nodes[out[k[4:]]]['support'])<=set(support) for k in support if k.startswith('pre.'))
    assert cert['coverage']==coverage(support)
    by={tuple(r['point'][k] for k in support):r for r in cert['rows']};assert len(by)==len(cert['rows'])==cert['coverage']['checked_points']
    bad=[]
    for p in representatives(support):
        row=by[tuple(p[k] for k in support)];assert row==direct_row(req,support,p)
        bad.extend((row['point'],k) for k,v in row['guarantees'].items() if not v)
    assert cert['verdict']==('REFUTED' if bad else 'PROVED')
    if bad:assert (cert['counterexample']['point'],cert['counterexample']['failed']) in bad
    else:assert cert['counterexample'] is None
    return True
def reject(f):
    try:f()
    except (AssertionError,KeyError,ValueError,TypeError,IndexError):return True
    raise AssertionError('forged support accepted')

def main():
    proofs={k:proof(r) for k,r in REQ.items()}
    for k,p in proofs.items():assert check(REQ[k],p)
    assert proofs['scale-only']['support']==['arg.sx','arg.sy']
    assert proofs['position-turn']['support']==['arg.sx','arg.sy','pre.turn','pre.x','pre.y']
    assert proofs['scale-only']['verdict']==proofs['position-turn']['verdict']=='PROVED' and proofs['incorrect-uniform']['verdict']=='REFUTED'
    # Same-domain full native source digest and independent direct IR oracle.
    # This direct run is corroboration, not part of symbolic proof coverage.
    h=hashlib.sha256();points=0
    by={k:{tuple(row['point'][x] for x in p['support']):row for row in p['rows']} for k,p in proofs.items()}
    for s in product(D['state']):
        for a in product(D['action']):
            point={'pre.'+k:v for k,v in s.items()}|{'arg.'+k:v for k,v in a.items()}
            out,eff=direct_source(point)
            h.update((json.dumps([list(s.values()),list(a.values()),[out[k] for k in STATE],[eff['sx'],eff['sy']]],ensure_ascii=False,separators=(',',':'))+'\n').encode());points+=1
            for k,p in proofs.items():assert direct_row(REQ[k],p['support'],point)==by[k][tuple(point[x] for x in p['support'])]
    assert points==S['native_points'] and h.hexdigest()==S['native_relation_sha256']
    fake=clone(proofs['position-turn']);fake['support'].remove('pre.turn');assert reject(lambda:check(REQ['position-turn'],fake))
    fake=clone(proofs['scale-only']);fake['nodes'][fake['post']['scale']]['support']=[];assert reject(lambda:check(REQ['scale-only'],fake))
    a={k:v[0] for k,v in D['state'].items()};b=a|{'turn':1};args=dict(sx=2,sy=3)
    p=lambda s:{'pre.'+k:v for k,v in s.items()}|{'arg.'+k:v for k,v in args.items()}
    k=['arg.sx','arg.sy','pre.x','pre.y']
    left=direct_row(REQ['position-turn'],k,p(a));right=direct_row(REQ['position-turn'],k,p(b))
    assert left['point']==right['point'] and left['outputs']!=right['outputs']
    outside=p(a);outside['arg.sx']=float('nan');assert reject(lambda:direct_source(outside))
    outside=p(a);outside['pre.scale']=True;assert reject(lambda:direct_source(outside))
    return {'source_certificate_sha256':SOURCE_SHA,'domain_sha256':sha((W/'domain.json').read_bytes()),'requirements_sha256':sha((W/'requirements.json').read_bytes()),
            'proofs':proofs,'full_direct_points':points,'native_digest_matched':h.hexdigest(),'false_support_rejected':2,'outside_declared_domain_rejected':2,
            'false_turn_omission_witness':{'left':left,'right':right},
            'scope':'actual isolated Paint source functions and finite synthetic plain Placement data domain only; source/AST checker and query/support checker separate; no app-runtime or speed claim'}
if __name__=='__main__':print(json.dumps(main(),ensure_ascii=False,indent=2))
