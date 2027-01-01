"""Checkable static support over admitted local typed SBS IR.
Exact symbolic cover without enumerating dropped bits. Synthetic scaling only;
archived original source IR and independent contracts are bound separately."""
import hashlib,itertools,json,time,sys
from pathlib import Path
BASE=Path.home()/'lab/code-formalization/experiments/observation-certificates'
W=Path(__file__).parent
sha=lambda b:hashlib.sha256(b).hexdigest()
def canon(v):return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(',',':'))
def digest(v):return sha(canon(v).encode())
def clone(v):return json.loads(json.dumps(v))
class Unknown(ValueError):pass
def need(x,m):
    if not x:raise Unknown(m)
def frozen(p,h):
    raw=p.read_bytes();assert sha(raw)==h;return json.loads(raw)
PY_SHA='c6d91cdec09f884984e79ece04a49b456f645a0f0b08fae9397ef1e67ad2566d'
JC_SHA='f4134aa8d4d8b0675c9e4616aba6b40d00f8c733c27651de86e71339206b584d'
REQ_SHA='a778dbbd62e1e6b8d70480826becfcf4ed851f148966afe775c04d4ab0a32b2d'
ROUND7_SHA='9130811fc8062bef12a875c7d8a9f6d66076d2c1f52e47bc6ad8ddde380a0ab8'

# DAG nodes carry type and exact syntactic support. No claim semantic-minimal
# support: conservative equalities are acceptable. ITE(x,a,a)=a simplification
# drops a guard only with literal same node witness, not sample agreement.
def key(op,t,args=(),value=None):
    return canon({'op':op,'type':t,'args':list(args),'value':value})
class DAG:
    def __init__(self):self.nodes=[];self.ids={}
    def make(self,op,t,args=(),value=None):
        args=list(args)
        if op=='ite' and args[1]==args[2]:return args[1]
        k=key(op,t,args,value)
        if k in self.ids:return self.ids[k]
        deps={value} if op=='input' else set().union(*(self.nodes[i]['support'] for i in args))
        i=len(self.nodes);self.ids[k]=i
        self.nodes.append({'op':op,'type':t,'args':args,'value':value,'support':sorted(deps)})
        return i
    def ty(self,i):return self.nodes[i]['type']

def source_symbolic(ir):
    names=[x['name'] for x in ir['params']]
    need(names and len(names)==len(set(names)) and all(x['type']=='bool' for x in ir['params']),'exact bool parameters')
    need(len(names)<=32,'symbolic dimension cap')
    d=DAG();inp={n:d.make('input','bool',value=n) for n in names};fresh=None;ret=None
    def E(e,env):
        need(e['type']=='bool' and 'source' in e,'bool source expression')
        op=e['op']
        if op=='read':
            n=e['name'];need(n in env and d.ty(env[n])=='bool','unknown bool read');return env[n]
        if op=='literal':need(type(e['value']) is bool,'bool literal');return d.make('lit','bool',value=e['value'])
        if op=='not':return d.make('not','bool',[E(e['arg'],env)])
        if op in ('and','or'):
            need(len(e['args'])>=2,'bad Boolean args');return d.make(op,'bool',[E(x,env) for x in e['args']])
        raise Unknown('unsupported IR expression '+op)
    def B(code,env,top=False):
        nonlocal fresh,ret
        env=dict(env)
        for k,c in enumerate(code):
            op=c['op'];need('source'in c,'missing source span')
            if op=='fresh_list':
                need(top and fresh is None and c['name'] not in env and c['type']=='list_bool','not fresh local list')
                fresh=c['name'];env[fresh]=d.make('list','list_bool')
            elif op=='assign':
                n=c['name'];need(n!=fresh and c['type']=='bool' and (n not in env or d.ty(env[n])=='bool'),'not bool assign')
                env[n]=E(c['value'],env)
            elif op=='if':
                cond=E(c['test'],env);a=B(c['then'],env);b=B(c['else'],env)
                env={n:d.make('ite',d.ty(a[n]),[cond,a[n],b[n]]) for n in sorted(set(a)&set(b)) if d.ty(a[n])==d.ty(b[n])}
            elif op=='append_local':
                need(c['name']==fresh and fresh in env and c['effect']=='local-returned-data','unsupported effect')
                env[fresh]=d.make('append','list_bool',[env[fresh],E(c['value'],env)])
            elif op=='pass':pass
            elif op=='return':
                need(top and k==len(code)-1 and fresh in env and c['journal']==fresh and len(c['fields'])==len(names)
                     and c['type']==['atom',['tuple_bool',len(names)],'list_bool'] and type(c['tag']) is str,'unsupported return')
                ret={'post':{n:E(x,env) for n,x in zip(names,c['fields'])},'result':d.make('lit','atom',value=c['tag']),'returned_log':env[fresh]}
            else:raise Unknown('unsupported IR operation '+op)
        return env
    B(ir['code'],inp,True);need(ret is not None,'no total return')
    return d,inp,ret

def req_symbolic(d,inp,ret,r):
    env={'pre.'+n:i for n,i in inp.items()}|{'post.'+n:i for n,i in ret['post'].items()}|{'result':ret['result'],'returned_log':ret['returned_log']}
    def T(x,scope):
        op,*v=x
        if op=='var':need(v[0] in scope,'unsupported requirement variable '+v[0]);return scope[v[0]]
        if op=='lit':need(type(v[0])in (bool,str),'bad literal');return d.make('lit','bool' if type(v[0])is bool else 'atom',value=v[0])
        a=[T(z,scope) for z in v];t=[d.ty(i) for i in a]
        if op=='eq':need(len(t)==2 and t[0]==t[1],'bad eq');ty='bool'
        elif op=='not':need(t==['bool'],'bad not');ty='bool'
        elif op=='list':need(all(x=='bool' for x in t),'bad list');ty='list_bool'
        elif op=='ite':need(len(t)==3 and t[0]=='bool' and t[1]==t[2],'bad ite');ty=t[1]
        else:raise Unknown('unsupported requirement op '+op)
        return d.make(op,ty,a)
    enabled=T(r['requires'],{'pre.'+n:i for n,i in inp.items()});need(d.ty(enabled)=='bool','require bool premise')
    guarantees={x['id']:T(x['expr'],env) for x in r['ensures']};need(len(guarantees)==len(r['ensures']) and all(d.ty(i)=='bool' for i in guarantees.values()),'bad obligations')
    outputs=[T(x,env) for x in r['observe']['outputs']]
    seed=r['observe']['state'];need(len(seed)==len(set(seed)) and set(seed)<=set(inp),'unknown state projection')
    return {'enabled':enabled,'guarantees':guarantees,'outputs':outputs,'seed':seed}

def dep(nodes,ids):
    return set().union(*(nodes[i]['support'] for i in ids))
def required_support(nodes,ret,query):
    s=set(query['seed'])|dep(nodes,[query['enabled'],*query['guarantees'].values(),*query['outputs']])
    trace=[sorted(s)]
    while True:
        t=s|dep(nodes,[ret['post'][k] for k in s])
        if t==s:return sorted(s),trace
        s=t;trace.append(sorted(s))
def symbolic_row(nodes,ret,q,support,point):
    cache={};visits=0
    def E(i):
        nonlocal visits
        if i in cache:return cache[i]
        visits+=1;n=nodes[i];op=n['op'];a=n['args']
        if op=='input':v=point[n['value']]
        elif op=='lit':v=n['value']
        elif op=='ite':v=E(a[1] if E(a[0]) else a[2])
        elif op=='not':v=not E(a[0])
        elif op=='and':v=all(E(j) for j in a)
        elif op=='or':v=any(E(j) for j in a)
        elif op=='eq':v=E(a[0])==E(a[1])
        elif op=='list':v=[E(j) for j in a]
        elif op=='append':v=E(a[0])+[E(a[1])]
        else:raise AssertionError(op)
        cache[i]=v;return v
    enabled=E(q['enabled'])
    row={'pre':{k:point[k] for k in support},'enabled':enabled}
    if enabled:row|={'outputs':[E(i) for i in q['outputs']],'guarantees':{k:E(i) for k,i in q['guarantees'].items()},'successor':{k:E(ret['post'][k]) for k in support}}
    return row,visits
def reps(names,s):
    for vs in itertools.product((False,True),repeat=len(s)):
        p=dict.fromkeys(names,False);p.update(zip(s,vs));yield p
def produce(ir,r,provenance):
    try:d,inp,ret=source_symbolic(ir);q=req_symbolic(d,inp,ret,r)
    except Unknown as error:return {'verdict':'UNKNOWN','reason':str(error),'ir_sha256':digest(ir),'requirement_sha256':digest(r)}
    support,trace=required_support(d.nodes,ret,q)
    if len(support)>12:return {'verdict':'UNKNOWN','reason':'representative budget exceeded','ir_sha256':digest(ir),'requirement_sha256':digest(r)}
    rows=[];visits=0
    for p in reps(inp,support):
        row,n=symbolic_row(d.nodes,ret,q,support,p);rows.append(row);visits+=n
    bad=next(({'pre':row['pre'],'concrete_pre':dict.fromkeys(inp,False)|row['pre'],'failed':x}
              for row in rows if row['enabled'] for x,v in row['guarantees'].items() if not v),None)
    status='REFUTED' if bad else 'PROVED' if any(row['enabled'] for row in rows) else 'UNKNOWN'
    return {'verdict':status,'reason':'empty enabled domain' if status=='UNKNOWN' else None,'ir_sha256':digest(ir),'requirement_sha256':digest(r),'source_provenance':provenance,
            'nodes':d.nodes,'inputs':inp,'source_roots':ret,'query_roots':q,'support':support,'closure_trace':trace,
            'coverage':{'full_states':2**len(inp),'representatives':2**len(support),'each_represents':2**(len(inp)-len(support))},
            'rows':rows,'counterexample':bad,'symbolic_node_visits':visits}

# Independent direct interpreter for the finite source IR, not DAG evaluator.
def direct_row(ir,r,p,support,counter):
    st=dict(p);out=None
    def e(n):
        counter['expr']+=1;op=n['op']
        if op=='read':return st[n['name']]
        if op=='literal':return n['value']
        if op=='not':return not e(n['arg'])
        if op=='and':return all(e(x) for x in n['args'])
        if op=='or':return any(e(x) for x in n['args'])
        raise AssertionError(op)
    def b(code):
        nonlocal out
        for n in code:
            counter['stmt']+=1;op=n['op']
            if op=='fresh_list':st[n['name']]=[]
            elif op=='assign':st[n['name']]=e(n['value'])
            elif op=='if':b(n['then'] if e(n['test']) else n['else'])
            elif op=='append_local':st[n['name']].append(e(n['value']))
            elif op=='pass':pass
            elif op=='return':out=(n['tag'],[e(x) for x in n['fields']],list(st[n['journal']]))
            else:raise AssertionError(op)
    def q(x,env):
        counter['query']+=1;op,*a=x
        if op=='var':return env[a[0]]
        if op=='lit':return a[0]
        if op=='eq':return q(a[0],env)==q(a[1],env)
        if op=='not':return not q(a[0],env)
        if op=='list':return [q(x,env) for x in a]
        if op=='ite':return q(a[1],env) if q(a[0],env) else q(a[2],env)
        raise AssertionError(op)
    env={'pre.'+n:v for n,v in p.items()};enabled=q(r['requires'],env)
    row={'pre':{n:p[n] for n in support},'enabled':enabled}
    if enabled:
        b(ir['code']);tag,vals,log=out
        post=dict(zip([x['name'] for x in ir['params']],vals))
        env|={'post.'+n:v for n,v in post.items()}|{'result':tag,'returned_log':log}
        row|={'outputs':[q(x,env) for x in r['observe']['outputs']],
              'guarantees':{x['id']:q(x['expr'],env) for x in r['ensures']},
              'successor':{n:post[n] for n in support}}
    return row

# Separate structural certificate checker. Validates every DAG node's typed
# rule and support, then walks actual source IR to look up exact circuit
# equations; not invoking producer or constructing all concrete states.
def check(ir,r,provenance,cert):
    assert cert['ir_sha256']==digest(ir) and cert['requirement_sha256']==digest(r)
    assert cert['source_provenance']==provenance
    names=[p['name'] for p in ir['params']];assert len(names)==len(set(names)) and all(x['type']=='bool' for x in ir['params'])
    nodes=cert['nodes'];lookup={}
    for i,n in enumerate(nodes):
        assert set(n)=={'op','type','args','value','support'};op,t,a,v=n['op'],n['type'],n['args'],n['value']
        assert all(type(x)is int and 0<=x<i for x in a)
        types=[nodes[j]['type'] for j in a]
        if op=='input':assert not a and t=='bool' and v in names
        elif op=='lit':assert not a and (t=='bool' and type(v)is bool or t=='atom' and type(v)is str)
        elif op=='ite':assert v is None and len(types)==3 and types[0]=='bool' and types[1]==types[2]==t and a[1]!=a[2]
        elif op=='eq':assert v is None and len(types)==2 and types[0]==types[1] and t=='bool'
        elif op=='not':assert v is None and types==['bool'] and t=='bool'
        elif op in ('and','or'):assert v is None and len(types)>=2 and all(u=='bool' for u in types) and t=='bool'
        elif op=='list':assert v is None and t=='list_bool' and all(u=='bool' for u in types)
        elif op=='append':assert v is None and t=='list_bool' and types==['list_bool','bool']
        else:raise AssertionError(op)
        actual={v} if op=='input' else {x for j in a for x in nodes[j]['support']}
        assert set(n['support'])==actual and len(n['support'])==len(actual)
        k=key(op,t,a,v);assert k not in lookup;lookup[k]=i
    def node(op,t,a=(),v=None):
        if op=='ite' and a[1]==a[2]:return a[1]
        return lookup[key(op,t,a,v)]
    inp={n:node('input','bool',v=n) for n in names};assert cert['inputs']==inp
    fresh=None;returned=None
    def X(e,s):
        assert e['type']=='bool' and 'source'in e
        op=e['op']
        if op=='literal':assert type(e['value'])is bool;return node('lit','bool',v=e['value'])
        if op=='read':
            j=s[e['name']];assert nodes[j]['type']=='bool';return j
        if op=='not':return node('not','bool',[X(e['arg'],s)])
        if op in ('and','or'):return node(op,'bool',[X(a,s) for a in e['args']])
        raise AssertionError(op)
    def walk(code,store,top=False):
        nonlocal fresh,returned
        out=dict(store)
        for k,c in enumerate(code):
            assert 'source'in c;op=c['op']
            if op=='fresh_list':
                assert top and fresh is None and c['name'] not in out and c['type']=='list_bool';fresh=c['name'];out[fresh]=node('list','list_bool')
            elif op=='assign':
                assert c['name']!=fresh and c['type']=='bool' and (c['name'] not in out or nodes[out[c['name']]]['type']=='bool')
                out[c['name']]=X(c['value'],out)
            elif op=='if':
                g=X(c['test'],out);yes=walk(c['then'],out);no=walk(c['else'],out)
                joined={}
                for var,x in yes.items():
                    if var in no and nodes[x]['type']==nodes[no[var]]['type']:
                        joined[var]=node('ite',nodes[x]['type'],[g,x,no[var]])
                out=joined
            elif op=='append_local':
                assert c['name']==fresh and c['effect']=='local-returned-data' and nodes[out[fresh]]['type']=='list_bool'
                out[fresh]=node('append','list_bool',[out[fresh],X(c['value'],out)])
            elif op=='pass':pass
            elif op=='return':
                assert top and k==len(code)-1 and c['journal']==fresh and c['type']==['atom',['tuple_bool',len(names)],'list_bool']
                returned={'post':dict(zip(names,[X(x,out) for x in c['fields']],strict=True)),'result':node('lit','atom',v=c['tag']),'returned_log':out[fresh]}
            else:raise AssertionError(op)
        return out
    walk(ir['code'],inp,True);assert returned==cert['source_roots']
    scope={'pre.'+n:j for n,j in inp.items()}|{'post.'+n:j for n,j in returned['post'].items()}|{'result':returned['result'],'returned_log':returned['returned_log']}
    def T(x,env):
        op,*a=x
        if op=='var':return env[a[0]]
        if op=='lit':assert type(a[0])in (bool,str);return node('lit','bool' if type(a[0])is bool else 'atom',v=a[0])
        args=[T(y,env) for y in a];types=[nodes[j]['type'] for j in args]
        if op=='eq':assert len(types)==2 and types[0]==types[1];t='bool'
        elif op=='not':assert types==['bool'];t='bool'
        elif op=='list':assert all(x=='bool' for x in types);t='list_bool'
        elif op=='ite':assert len(types)==3 and types[0]=='bool' and types[1]==types[2];t=types[1]
        else:raise AssertionError(op)
        return node(op,t,args)
    q={'enabled':T(r['requires'],{'pre.'+n:j for n,j in inp.items()}),
       'guarantees':{x['id']:T(x['expr'],scope) for x in r['ensures']},
       'outputs':[T(x,scope) for x in r['observe']['outputs']],'seed':r['observe']['state']}
    assert q==cert['query_roots'] and nodes[q['enabled']]['type']=='bool' and all(nodes[j]['type']=='bool' for j in q['guarantees'].values())
    # Verify initial support, every fixed-point extension, final closure.
    trace=cert['closure_trace'];required=set(q['seed'])|{v for j in [q['enabled'],*q['guarantees'].values(),*q['outputs']] for v in nodes[j]['support']}
    assert trace and set(trace[0])==required
    for a,b in zip(trace,trace[1:]):
        prev=set(a);nxt=prev|{v for k in prev for v in nodes[returned['post'][k]]['support']}
        assert set(b)==nxt and len(nxt)>len(prev)
    final=set(trace[-1]);assert final<=set(names) and set(cert['support'])==final and len(cert['support'])==len(final)
    assert required<=final and all(set(nodes[returned['post'][k]]['support'])<=final for k in final)
    s=cert['support'];assert cert['coverage']=={'full_states':2**len(names),'representatives':2**len(s),'each_represents':2**(len(names)-len(s))}
    # Verify all representatives only, not 2^n concrete states. Symbolic
    # dependency proof covers any completion by inductive node-support lemma.
    rows=cert['rows'];assert len(rows)==2**len(s)
    by={tuple(x['pre'][k] for k in s):x for x in rows};assert len(by)==len(rows)
    count={'expr':0,'stmt':0,'query':0};bad=[]
    checked=0
    for p in reps(names,s):
        row=by[tuple(p[k] for k in s)]
        assert row==direct_row(ir,r,p,s,count)
        checked+=1
        if row['enabled']:bad.extend((row['pre'],k) for k,v in row['guarantees'].items() if not v)
    if bad:
        w=cert['counterexample']
        assert cert['verdict']=='REFUTED' and (w['pre'],w['failed']) in bad and w['concrete_pre']==(dict.fromkeys(names,False)|w['pre'])
    else:
        assert cert['counterexample'] is None and cert['verdict']==('PROVED' if any(x['enabled'] for x in rows) else 'UNKNOWN')
    return {'dag_nodes_checked':len(nodes),'representatives_checked':checked,'direct_rep_operations':count}

def direct_all(ir,r,cert):
    names=[x['name'] for x in ir['params']];s=cert['support']
    by={tuple(row['pre'][k] for k in s):row for row in cert['rows']}
    count={'expr':0,'stmt':0,'query':0};rows=0;bad=0
    for vs in itertools.product((False,True),repeat=len(names)):
        p=dict(zip(names,vs));row=direct_row(ir,r,p,s,count);assert row==by[tuple(p[k] for k in s)]
        rows+=1;bad+=int(row['enabled'] and any(not v for v in row['guarantees'].values()))
    return {'states_checked':rows,'operations':count,'violating_states':bad}

def synthetic_padding(original,n):
    ir=clone(original);add=[f'pad{i}' for i in range(n)]
    for x in add:ir['params'].append({'name':x,'type':'bool'})
    # S's parameter tuple grows; each hidden field independently toggles.
    # Mark own synthetic positions, not falsely attributed to original source.
    a={'synthetic':'independent Boolean toggle family','revision':'none'}
    ret=ir['code'].pop()
    for x in add:
        ir['code'].append({'op':'assign','name':x,'type':'bool','source':a,
                           'value':{'op':'not','arg':{'op':'read','name':x,'type':'bool','source':a},'type':'bool','source':a}})
        ret['fields'].append({'op':'read','name':x,'type':'bool','source':a})
    ret['type']=['atom',['tuple_bool',3+n],'list_bool'];ret['source']=a;ir['code'].append(ret)
    return ir
def closure_example(original):
    ir=synthetic_padding(original,2);a={'synthetic':'successor coupling'}
    # Replace final independent toggles with directed chain draft<-pad0,
    # pad0<-pad1, pad1 toggles. The new one-step query only observes draft
    # state and return tag, so hidden bits are needed *only* for future closure.
    ir['code'][-3:-1]=[
      {'op':'assign','source':a,'name':'draft','type':'bool','value':{'op':'read','source':a,'name':'pad0','type':'bool'}},
      {'op':'assign','source':a,'name':'pad0','type':'bool','value':{'op':'read','source':a,'name':'pad1','type':'bool'}},
      {'op':'assign','source':a,'name':'pad1','type':'bool','value':{'op':'not','source':a,'type':'bool','arg':{'op':'read','source':a,'name':'pad1','type':'bool'}}}]
    r={'requires':['lit',True],'ensures':[{'id':'status','expr':['eq',['var','result'],['lit','OK']]}],'observe':{'state':['draft'],'outputs':[['var','result']]}}
    return ir,r

def reject(fn):
    try:fn()
    except (AssertionError,Unknown,KeyError,TypeError,ValueError,IndexError):return True
    raise AssertionError('false support accepted')

def main():
    py=frozen(BASE/'python-auto-lower/results.json',PY_SHA);jc=frozen(BASE/'js-c-auto-lower/results.json',JC_SHA)
    doc=frozen(BASE/'integrated-obligation/requirements.json',REQ_SHA);old=frozen(BASE/'integrated-obligation/results.json',ROUND7_SHA)
    models={'python-original':(py['ordered_ir'],PY_SHA)}
    for l in ('js','c'):
        for variant in ('original','wrong-guard'):
            models[l+'-'+variant]=(jc[l+'_certificates'][variant],JC_SHA)
    results={};timing={}
    def run(name,ir,r,prov,direct=True):
        t=time.perf_counter();cert=produce(ir,r,prov);t1=time.perf_counter();assert cert['verdict'] in ('PROVED','REFUTED');checks=check(ir,r,prov,cert);t2=time.perf_counter()
        full=direct_all(ir,r,cert) if direct else None;t3=time.perf_counter()
        timing[name]={'symbolic_produce_ms':(t1-t)*1000,'symbolic_check_ms':(t2-t1)*1000,'direct_full_ms':(t3-t2)*1000 if direct else None}
        results[name]={'certificate':cert,'checked':checks,'direct':full}
        return cert
    for m,(ir,prov) in models.items():
        for q in ('R1-basic','R2-journal','R3-parity'):
            c=run(m+':'+q,ir,doc['requirements'][q],prov)
            prior=old['summary'][m+':'+q]
            assert c['verdict']==prior['verdict'] and c['coverage']['representatives']==prior['classes']
    ir,prov=models['python-original'];r=doc['requirements']['R2-journal']
    # Padding family: direct finite-domain comparison only at moderate sizes.
    for n in (3,7,11,15,23):
        f=synthetic_padding(ir,n-3)
        c=run('synthetic-n'+str(n),f,r,'synthetic extension of checked Python IR; no source translation',direct=n<=15)
        assert c['support']==['dirty','draft'] and c['coverage']['representatives']==4
    f,r2=closure_example(ir);c=run('successor-only',f,r2,'synthetic successor coupling')
    assert c['closure_trace']==[['draft'],['draft','pad0'],['draft','pad0','pad1']]
    # A padding coordinate selected by a guard is no longer irrelevant; its
    # dependency is retained even though no payload reads that coordinate.
    control=synthetic_padding(ir,1)
    control['code'][1]['test']={'op':'read','name':'pad0','type':'bool','source':{'synthetic':'guard-only dependency'}}
    c=run('guard-only',control,r,'synthetic guard mutation')
    assert c['support']==['dirty','draft','pad0'] and c['verdict']=='REFUTED'
    # False claimed support/coverage, false node dependency, incorrect mapping.
    good=results['python-original:R2-journal']['certificate']
    false=clone(good);false['support']=['draft'];false['closure_trace']=[['draft']]
    false['coverage']={'full_states':8,'representatives':2,'each_represents':4}
    assert reject(lambda:check(ir,r,prov,false))
    false=clone(good);j=false['source_roots']['returned_log'];false['nodes'][j]['support']=['draft']
    assert reject(lambda:check(ir,r,prov,false))
    false=clone(good);false['rows'].pop();assert reject(lambda:check(ir,r,prov,false))
    false=clone(good);false['source_roots']['returned_log']=false['source_roots']['post']['draft']
    assert reject(lambda:check(ir,r,prov,false))
    a={'draft':False,'dirty':False,'parity':False};b={'draft':False,'dirty':True,'parity':False}
    aa=direct_row(ir,r,a,['draft'],{'expr':0,'stmt':0,'query':0});bb=direct_row(ir,r,b,['draft'],{'expr':0,'stmt':0,'query':0})
    assert aa['pre']==bb['pre'] and aa['outputs']!=bb['outputs']
    # Unsupported effectful node and unavailable durable state must not
    # accidentally yield a proof. Explicit reason, no certificate claims.
    effect=clone(ir);effect['code'].insert(0,{'op':'call','source':{'synthetic':'unsupported external effect'}})
    large=synthetic_padding(ir,20);all_observed=clone(r);all_observed['observe']['state']=[x['name'] for x in large['params']]
    unknowns={'effectful-op':produce(effect,r,'synthetic unsupported'), 'durable':produce(ir,doc['requirements']['U-durable'],prov),
              'budget':produce(large,all_observed,'synthetic all fields observed')}
    assert all(v['verdict']=='UNKNOWN' for v in unknowns.values())
    report={'scope':'typed local admitted IR, source translation already separately checked; scaling and successor examples synthetic; no app/general SMT timing claim',
            'archived_artifacts':[PY_SHA,JC_SHA,REQ_SHA,ROUND7_SHA],'cases':results,'negative_support_certificates_rejected':4,
            'false_support_witness':{'claimed':['draft'],'left':{'state':a,'row':aa},'right':{'state':b,'row':bb}},'unsupported':unknowns}
    if len(sys.argv)==2:
        Path(sys.argv[1]).write_text(json.dumps(timing,indent=2)+'\n')
    return report
if __name__=='__main__':print(json.dumps(main(),ensure_ascii=False,indent=2))
