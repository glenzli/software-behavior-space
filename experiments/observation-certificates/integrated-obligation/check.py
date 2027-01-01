"""Integrated tiny declarative requirement -> finite typed proof obligations ->
query-specific exact quotient + independently replayable certificate. No repo writes."""
import hashlib,itertools,json,runpy,sys
from pathlib import Path
sys.dont_write_bytecode=True
BASE=Path.home()/'lab/code-formalization/experiments/observation-certificates'
W=Path(__file__).parent
N=('draft','dirty','parity')
DOM={k:'bool' for k in N}
POINTS={''.join(str(int(x)) for x in p):dict(zip(N,p)) for p in itertools.product((False,True),repeat=3)}
TY={f'{side}.{n}':'bool' for side in ('pre','post') for n in N}|{'result':'atom','returned_log':'list_bool'}
def sha(b):return hashlib.sha256(b).hexdigest()
def canon(v):return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(',',':'))
def digest(v):return sha(canon(v).encode())
def clone(v):return json.loads(json.dumps(v))
class Unknown(ValueError):pass
def need(ok,why):
    if not ok:raise Unknown(why)
def read_frozen(p,h):
    b=p.read_bytes();assert sha(b)==h;return json.loads(b)
PY_SHA='c6d91cdec09f884984e79ece04a49b456f645a0f0b08fae9397ef1e67ad2566d'
JC_SHA='f4134aa8d4d8b0675c9e4616aba6b40d00f8c733c27651de86e71339206b584d'
EXE_SHA='9710793af1325c0b77833b87437b2132925e0270728eddd35952fc94b402a325'
PREFIX_SHA='4c5e156dfece780074558339c6f146bd1f7af2b2cc5bddd5dab5087b201b4ccc'

def get_artifacts():
    py=read_frozen(BASE/'python-auto-lower/results.json',PY_SHA)
    jc=read_frozen(BASE/'js-c-auto-lower/results.json',JC_SHA)
    assert jc['prior_automatic_python_ir_same_executor'] is True and jc['prior_python_artifact_sha256']==PY_SHA
    variants={'python-original':(py['ordered_ir'],PY_SHA)}
    for l in ('js','c'):
        for k in ('original','wrong-guard'):
            variants[l+'-'+k]=(jc[l+'_certificates'][k],JC_SHA)
    p=BASE/'js-c-auto-lower/check.py'
    assert sha(p.read_bytes())==EXE_SHA
    # Prior independent archived neutral executor, not this producer's evaluator.
    oracle=runpy.run_path(str(p),run_name='frozen_neutral_executor')['execute']
    return variants,oracle,py,jc

def validate_ir(ir):
    """Admit only the checked common local subset. Source attestation is separate:
    the original language-specific checkers are accepted archived prerequisites."""
    need(ir['params']==[{'name':n,'type':'bool'} for n in N],'parameter domain mismatch')
    fresh=None
    def E(e,env):
        need(e['type']=='bool' and 'source' in e,'missing bool type or source')
        op=e['op']
        if op=='read':need(env.get(e['name'])=='bool','unknown read')
        elif op=='literal':need(type(e['value']) is bool,'non-bool literal')
        elif op=='not':E(e['arg'],env)
        elif op in ('and','or'):
            need(len(e['args'])>=2,'invalid bool args')
            for a in e['args']:E(a,env)
        else:raise Unknown('unsupported IR expression '+op)
    def B(code,env,top=False):
        nonlocal fresh
        env=dict(env)
        for i,c in enumerate(code):
            op=c['op'];need('source' in c,'missing source span')
            if op=='fresh_list':
                need(top and fresh is None and c['name'] not in env and c['type']=='list_bool','not a fresh local list')
                fresh=c['name'];env[fresh]='list_bool'
            elif op=='assign':
                need(c['name']!=fresh and env.get(c['name'],'bool')=='bool' and c['type']=='bool','not bool local assign')
                E(c['value'],env);env[c['name']]='bool'
            elif op=='if':
                E(c['test'],env)
                a=B(c['then'],env);b=B(c['else'],env);env={k:v for k,v in a.items() if b.get(k)==v}
            elif op=='append_local':
                need(c['name']==fresh and env.get(fresh)=='list_bool' and c['effect']=='local-returned-data','not local returned data')
                E(c['value'],env)
            elif op=='pass':pass
            elif op=='return':
                need(top and i==len(code)-1 and c['journal']==fresh and env.get(fresh)=='list_bool'
                     and c['type']==['atom',['tuple_bool',3],'list_bool'] and type(c['tag']) is str and len(c['fields'])==3,'unsupported product return')
                for e in c['fields']:E(e,env)
            else:raise Unknown('unsupported IR operation '+op)
        return env
    B(ir['code'],DOM,True)
    need(ir['code'][-1]['op']=='return','non-total source fragment')
    return True

def machine(ir,point):
    # Generator evaluator; ordered local state and local list data.
    env=dict(point);out=None
    def E(e):
        op=e['op']
        if op=='read':return env[e['name']]
        if op=='literal':return e['value']
        if op=='not':return not E(e['arg'])
        if op=='and':return all(E(a) for a in e['args'])
        if op=='or':return any(E(a) for a in e['args'])
        raise Unknown('IR expression '+op)
    def B(code):
        nonlocal out
        for c in code:
            assert out is None
            op=c['op']
            if op=='fresh_list':env[c['name']]=[]
            elif op=='assign':env[c['name']]=E(c['value'])
            elif op=='if':B(c['then'] if E(c['test']) else c['else'])
            elif op=='append_local':env[c['name']].append(E(c['value']))
            elif op=='pass':pass
            elif op=='return':out=[c['tag'],[E(x) for x in c['fields']],list(env[c['journal']])]
            else:raise Unknown('IR op '+op)
    B(ir['code']);need(out is not None,'no return')
    return out

# Independent user/spec syntax. No constraint generated from implementation.
def compile_term(raw,env):
    need(isinstance(raw,list) and raw,'bad requirement expression')
    op,*a=raw
    if op=='lit':
        need(len(a)==1 and type(a[0]) in (bool,str),'bad literal')
        return {'op':op,'type':'bool' if type(a[0]) is bool else 'atom','value':a[0]}
    if op=='var':
        need(len(a)==1 and isinstance(a[0],str) and a[0] in env,'unsupported variable '+str(a[0] if a else None))
        return {'op':op,'type':env[a[0]],'name':a[0]}
    args=[compile_term(x,env) for x in a];types=[x['type'] for x in args]
    if op=='eq':need(len(types)==2 and types[0]==types[1],'eq type');t='bool'
    elif op=='not':need(types==['bool'],'not type');t='bool'
    elif op=='list':need(all(x=='bool' for x in types),'list bool type');t='list_bool'
    elif op=='ite':need(len(types)==3 and types[0]=='bool' and types[1]==types[2],'ite type');t=types[1]
    else:raise Unknown('unsupported requirement operator '+op)
    return {'op':op,'type':t,'args':args}

def compile_requirement(r):
    need(set(r)=={'requires','ensures','observe'},'unknown requirement field')
    pre=compile_term(r['requires'],{f'pre.{n}':'bool' for n in N});need(pre['type']=='bool','precondition not bool')
    ens=[];ids=set()
    for x in r['ensures']:
        need(set(x)=={'id','expr'} and isinstance(x['id'],str) and x['id'] not in ids,'duplicate obligation')
        c=compile_term(x['expr'],TY);need(c['type']=='bool','guarantee not bool')
        ids.add(x['id']);ens.append({'id':x['id'],'term':c})
    need(ens,'empty guarantee')
    q=r['observe']['state'];need(len(q)==len(set(q)) and set(q)<=set(N),'unsupported state observation')
    outs=[compile_term(x,TY) for x in r['observe']['outputs']]
    return {'requires':pre,'ensures':ens,'state_observation':q,'outputs':outs}

def evaluate(t,env):
    op=t['op']
    if op=='lit':return t['value']
    if op=='var':return env[t['name']]
    a=t['args']
    if op=='ite':return evaluate(a[1] if evaluate(a[0],env) else a[2],env)
    values=[evaluate(x,env) for x in a]
    if op=='list':return values
    if op=='eq':return values[0]==values[1]
    if op=='not':return not values[0]
    raise Unknown('compiled operator '+op)

def make_row(id,point,ir,c):
    env={'pre.'+k:v for k,v in point.items()}
    if not evaluate(c['requires'],env):
        return {'id':id,'pre':point,'enabled':False,'exit':'disabled'}
    tag,vals,journal=machine(ir,point);post=dict(zip(N,vals))
    need(all(type(v) is bool for v in post.values()) and type(tag)is str and all(type(v)is bool for v in journal),'output type mismatch')
    env|={'post.'+k:v for k,v in post.items()}|{'result':tag,'returned_log':journal}
    succ=''.join(str(int(post[k])) for k in N)
    return {'id':id,'pre':point,'enabled':True,'exit':'return','post':post,'successor':succ,'result':tag,'returned_log':journal,
            'external_events':[], # proven local-only subset, not a property of arbitrary source
            'outputs':[evaluate(x,env) for x in c['outputs']],
            'guarantees':{x['id']:evaluate(x['term'],env) for x in c['ensures']}}

def partition(groups):
    return sorted([sorted(x) for x in groups],key=lambda x:tuple(x))
def initial_partition(rows,q):
    d={}
    for r in rows:d.setdefault(tuple(r['pre'][k] for k in q),[]).append(r['id'])
    return partition(d.values())
def signature(r,index):
    if not r['enabled']:return canon([False,r['exit']])
    return canon([True,r['exit'],r['outputs'],r['guarantees'],index[r['successor']]])
def refine(rows,p):
    by={r['id']:r for r in rows};index={id:j for j,b in enumerate(p) for id in b};out=[];w=[]
    for b in p:
        d={}
        for id in b:d.setdefault(signature(by[id],index),[]).append(id)
        groups=partition(d.values());out+=groups
        if len(groups)>1:w.append({'parent':b,'children':groups,'witness':[groups[0][0],groups[1][0]]})
    return partition(out),w
def make_proof(ir,source_hash,r,req_id):
    root={'requirement':req_id,'requirement_sha256':digest(r),'ir_sha256':digest(ir),'accepted_source_artifact_sha256':source_hash}
    try:
        validate_ir(ir);c=compile_requirement(r)
        rows=[make_row(id,p,ir,c) for id,p in POINTS.items()]
        if not any(x['enabled'] for x in rows):raise Unknown('empty declared precondition domain')
    except Unknown as error:return root|{'verdict':'UNKNOWN','reason':str(error)}
    p=initial_partition(rows,c['state_observation']);trace=[p];w=[]
    while True:
        nxt,split=refine(rows,p)
        if nxt==p:break
        trace.append(nxt);w.append(split);p=nxt
    by={r['id']:r for r in rows}
    obligations=[]
    for b in p:
        x=by[b[0]]
        obligations.append({'class':b,'representative':x['id'],'enabled':x['enabled'],
                            'guarantees':x.get('guarantees',{}),'successor_class':next((z for z in p if x.get('successor') in z),None)})
    witness=next(({'state':x['id'],'failed':k} for x in rows if x['enabled'] for k,v in x['guarantees'].items() if not v),None)
    return root|{'verdict':'REFUTED' if witness else 'PROVED','compiled':c,'relation':rows,'partition_trace':trace,
                 'refinement_witnesses':w,'quotient_obligations':obligations,'counterexample':witness}

# Independent certificate checker. Requirement terms are checked structurally
# against raw DSL; source outputs replay via previous frozen independent IR
# executor, not make_row()/machine(); quotient checked by explicit pair/set
# obligations, not calling producer refine().
def verify_term(raw,t,env):
    op,*a=raw;assert t['op']==op
    if op=='lit':
        assert len(a)==1 and type(a[0]) in (bool,str) and t['value']==a[0]
        ty='bool' if type(a[0]) is bool else 'atom'
    elif op=='var':
        assert len(a)==1 and a[0] in env and t['name']==a[0];ty=env[a[0]]
    else:
        assert len(a)==len(t['args'])
        types=[verify_term(x,y,env) for x,y in zip(a,t['args'])]
        if op=='eq':assert len(types)==2 and types[0]==types[1];ty='bool'
        elif op=='not':assert types==['bool'];ty='bool'
        elif op=='list':assert all(x=='bool' for x in types);ty='list_bool'
        elif op=='ite':assert len(types)==3 and types[0]=='bool' and types[1]==types[2];ty=types[1]
        else:raise AssertionError(op)
    assert t['type']==ty
    return ty

def direct(raw,env):
    op,*a=raw
    if op=='lit':return a[0]
    if op=='var':return env[a[0]]
    if op=='eq':return direct(a[0],env)==direct(a[1],env)
    if op=='not':return not direct(a[0],env)
    if op=='list':return [direct(x,env) for x in a]
    if op=='ite':return direct(a[1],env) if direct(a[0],env) else direct(a[2],env)
    raise AssertionError(op)
def check_proof(ir,source_hash,r,req_id,cert,oracle):
    assert cert['requirement']==req_id and cert['ir_sha256']==digest(ir) and cert['requirement_sha256']==digest(r) and cert['accepted_source_artifact_sha256']==source_hash
    if cert['verdict']=='UNKNOWN':
        # Independent check for the supported explicit UNKNOWN certificates:
        # one references a field not in the typed interface; one is vacuous.
        # Other unsupported reasons are not silently accepted by this checker.
        reason=cert['reason']
        if reason.startswith('unsupported variable '):
            name=reason[len('unsupported variable '):]
            def refs(t):
                if not isinstance(t,list) or not t:return set()
                if t[0]=='lit':return set()
                if t[0]=='var':return {t[1]}
                return set().union(*(refs(x) for x in t[1:]))
            pre=refs(r['requires'])-{'pre.'+n for n in N}
            rest=set().union(*(refs(x['expr']) for x in r['ensures']),*(refs(x) for x in r['observe']['outputs']))-set(TY)
            assert name in pre|rest
        else:
            assert reason=='empty declared precondition domain' and not any(direct(r['requires'],{'pre.'+k:v for k,v in p.items()}) for p in POINTS.values())
        assert set(cert)=={'requirement','requirement_sha256','ir_sha256','accepted_source_artifact_sha256','verdict','reason'}
        return True
    assert cert['verdict'] in ('PROVED','REFUTED');assert validate_ir(ir)
    c=cert['compiled'];assert verify_term(r['requires'],c['requires'],{f'pre.{n}':'bool' for n in N})=='bool'
    assert len(r['ensures'])==len(c['ensures']) and r['observe']['state']==c['state_observation'] and len(r['observe']['outputs'])==len(c['outputs'])
    for x,y in zip(r['ensures'],c['ensures']):assert x['id']==y['id'] and verify_term(x['expr'],y['term'],TY)=='bool'
    for x,y in zip(r['observe']['outputs'],c['outputs']):verify_term(x,y,TY)
    rows=cert['relation'];by={x['id']:x for x in rows};assert len(rows)==len(by)==len(POINTS) and set(by)==set(POINTS)
    bad=[]
    for id,p in POINTS.items():
        x=by[id];assert x['pre']==p
        env={'pre.'+k:v for k,v in p.items()}
        enabled=direct(r['requires'],env);assert x['enabled'] is enabled
        if not enabled:assert x=={'id':id,'pre':p,'enabled':False,'exit':'disabled'};continue
        tag,vals,log=oracle(ir,tuple(p[k] for k in N))
        post=dict(zip(N,vals));succ=''.join(str(int(post[k])) for k in N);assert succ in POINTS
        env|={'post.'+k:v for k,v in post.items()}|{'result':tag,'returned_log':log}
        expected={'id':id,'pre':p,'enabled':True,'exit':'return','post':post,'successor':succ,'result':tag,
                  'returned_log':log,'external_events':[],'outputs':[direct(t,env) for t in r['observe']['outputs']],
                  'guarantees':{t['id']:direct(t['expr'],env) for t in r['ensures']}}
        assert x==expected
        bad.extend((id,k) for k,v in expected['guarantees'].items() if not v)
    assert any(x['enabled'] for x in rows)
    trace=cert['partition_trace'];w=cert['refinement_witnesses'];assert trace and len(w)==len(trace)-1
    def same(p,i,j):return any(i in b and j in b for b in p)
    def cover(p):
        flat=[i for b in p for i in b];assert all(b for b in p) and len(flat)==len(set(flat)) and set(flat)==set(POINTS)
    for p in trace:cover(p)
    for i,j in itertools.product(POINTS,repeat=2):
        assert same(trace[0],i,j)==all(POINTS[i][n]==POINTS[j][n] for n in r['observe']['state'])
    # Check each pass exactly keeps same-class pairs with same observable
    # output/contract label and same successor equivalence. No over-splitting.
    def equivalent(prev,i,j):
        x,y=by[i],by[j]
        if not same(prev,i,j) or x['enabled']!=y['enabled'] or x['exit']!=y['exit']:return False
        if not x['enabled']:return True
        return x['outputs']==y['outputs'] and x['guarantees']==y['guarantees'] and same(prev,x['successor'],y['successor'])
    for k,(p,q) in enumerate(zip(trace,trace[1:])):
        for i,j in itertools.product(POINTS,repeat=2):assert same(q,i,j)==equivalent(p,i,j)
        assert len(q)>len(p)
        expected_parents={tuple(b) for b in p if sum(set(g)<=set(b) for g in q)>1}
        assert {tuple(a['parent']) for a in w[k]}==expected_parents
        for s in w[k]:
            assert s['children']==[g for g in q if set(g)<=set(s['parent'])]
            i,j=s['witness'];assert i in s['parent'] and j in s['parent'] and not equivalent(p,i,j)
    final=trace[-1]
    for i,j in itertools.product(POINTS,repeat=2):assert same(final,i,j)==equivalent(final,i,j)
    obs=cert['quotient_obligations'];assert [o['class'] for o in obs]==final
    for o in obs:
        x=by[o['representative']];assert o['representative'] in o['class'] and o['enabled']==x['enabled'] and o['guarantees']==x.get('guarantees',{})
        assert o['successor_class']==next((z for z in final if x.get('successor') in z),None)
    if bad:
        assert cert['verdict']=='REFUTED' and (cert['counterexample']['state'],cert['counterexample']['failed']) in bad
    else:assert cert['verdict']=='PROVED' and cert['counterexample'] is None
    return True

def reject(fn):
    try:fn()
    except (AssertionError,Unknown,KeyError,TypeError,ValueError,IndexError):return True
    raise AssertionError('forged certificate accepted')

def main():
    req_doc=json.loads((W/'requirements.json').read_text());assert req_doc['domain']==DOM and req_doc['format']=='finite-sbs-requirement-set/1'
    reqs=req_doc['requirements'];models,oracle,py,jc=get_artifacts()
    proofs={}
    for model,(ir,h) in models.items():
        for id in ('R1-basic','R2-journal','R3-parity'):
            cert=make_proof(ir,h,reqs[id],id);assert check_proof(ir,h,reqs[id],id,cert,oracle)
            proofs[model+':'+id]=cert
            # Existing native Python/JS and C source-AST oracle observations
            # independently corroborate the relation outputs, not the queries.
            if model=='python-original':
                recorded=[['OK',[row['state'][n] for n in N],row['journal']] for row in py['rows']]
            else:
                variant=model.split('-',1)[1]
                recorded=jc['results'][variant]['rows']
            assert [[row['result'],[row['post'][n] for n in N],row['returned_log']] for row in cert['relation']]==recorded
    ir,h=models['python-original']
    for id in ('U-durable','U-empty'):
        cert=make_proof(ir,h,reqs[id],id);assert cert['verdict']=='UNKNOWN' and check_proof(ir,h,reqs[id],id,cert,oracle)
        proofs['python-original:'+id]=cert
    for model in models:
        assert proofs[model+':R1-basic']['verdict']=='PROVED'
        assert len(proofs[model+':R1-basic']['partition_trace'][-1])==2
        assert proofs[model+':R2-journal']['verdict']==('REFUTED' if model.endswith('wrong-guard') else 'PROVED')
        # wrong guard log depends only draft, but requirement truth depends dirty;
        # exact property/monitor label still forces dirty refinement.
        assert len(proofs[model+':R2-journal']['partition_trace'][-1])==4
        assert len(proofs[model+':R3-parity']['partition_trace'][-1])==8
    # Negative evidence: reject missing row, fake proof, wrong witness, forged
    # coarsening, swapped compiled variable, source hash and false unknown.
    orig=proofs['python-original:R2-journal'];mid=models['python-original']
    def T(c):return check_proof(mid[0],mid[1],reqs['R2-journal'],'R2-journal',c,oracle)
    f=clone(orig);f['relation'].pop();assert reject(lambda:T(f))
    f=clone(orig);f['partition_trace']=f['partition_trace'][:1];f['refinement_witnesses']=[];assert reject(lambda:T(f))
    f=clone(orig);f['compiled']['ensures'][3]['term']['args'][1]['args'][0]['name']='pre.draft';assert reject(lambda:T(f))
    f=clone(orig);f['accepted_source_artifact_sha256']='0'*64;assert reject(lambda:T(f))
    f=clone(orig);f['verdict']='UNKNOWN';f['reason']='empty declared precondition domain';assert reject(lambda:T(f))
    model='js-wrong-guard';ir,h=models[model];bad=proofs[model+':R2-journal']
    def U(c):return check_proof(ir,h,reqs['R2-journal'],'R2-journal',c,oracle)
    f=clone(bad);f['verdict']='PROVED';f['counterexample']=None;assert reject(lambda:U(f))
    f=clone(bad);f['counterexample']={'state':'000','failed':'exact-local-journal'};assert reject(lambda:U(f))
    f=clone(proofs['python-original:U-durable']);f['verdict']='PROVED'
    ir,h=models['python-original']
    assert reject(lambda:check_proof(ir,h,reqs['U-durable'],'U-durable',f,oracle))
    # Link observed source evidence through prior immutable artifacts, not
    # translating TS/Rust effectful ops into this pure local fragment.
    prefix=read_frozen(BASE/'crosslang-prefix/results.json',PREFIX_SHA)
    scope={'TS':{'fixture_rows':prefix['storybook']['rows'],'frames':prefix['storybook']['frames'],
                 'extra_ops':['call with external environment choice','throw','external emit','persistent cursor write']},
           'Rust':{'fixture_rows':prefix['rust']['rows'],'frames':prefix['rust']['frames'],
                   'extra_ops':['call with explicit outcome','atomic durable publication','fail','external event']},
           'common_relation_envelope':['typed prestate','action/inputs plus environment for effectful ops','exit sum','poststate','ordered effects','returned data'],
           'not_admitted_by_pure_kernel':['durable state/receipt','external call/atomic commit semantics','unbounded process or schedule','unknown source behavior'],
           'scope':'effectful envelope is common; adapters and source capability proofs remain distinct. No universal proof over archived fixture-only relation.'}
    summary={k:{'verdict':c['verdict'],'classes':len(c['partition_trace'][-1]) if 'partition_trace' in c else None,
                'refinement_rounds':len(c.get('refinement_witnesses',[])),'counterexample':c.get('counterexample'),'reason':c.get('reason')} for k,c in proofs.items()}
    return {'requirements_sha256':sha((W/'requirements.json').read_bytes()),'artifacts':{'python':PY_SHA,'js-c':JC_SHA,'prior_executor':EXE_SHA,'effectful_prefix':PREFIX_SHA},
            'summary':summary,'certificates':proofs,'negative_certificates_rejected':8,'all_proof_rows_crosschecked_archived_source_observations':True,'effectful_interface_scope':scope,
            'scope':'complete declared 8-state local synthetic fragment, prior source translation accepted independently; requirement/quotient checker does not reprove frontend semantics or production behavior; no timing claim'}
if __name__=='__main__':print(json.dumps(main(),ensure_ascii=False,indent=2))
