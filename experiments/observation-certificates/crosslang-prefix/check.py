"""Bounded language-neutral ordered transition/effect certificate replay.
No compiler, app or repository writes. Historical fixture projections are independent
evidence; source lowering is narrow whitelist + explicit capability premises."""
import hashlib,itertools,json,re,subprocess
from pathlib import Path
ROOT=Path.home()/'lab';SBS=ROOT/'code-formalization'
STORY=ROOT/'storybook-co-editor';SH=ROOT/'shadow'
sha=lambda b:hashlib.sha256(b).hexdigest()
def canon(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'))
def digest(x):return sha(canon(x).encode())
def git(repo,*args):return subprocess.check_output(['git','-C',str(repo),*args])
def seal(path):
    v=json.loads(path.read_text())
    assert digest({k:x for k,x in v.items() if k!='seal'})==v['seal']
    return v
def source(repo,revision,r):
    b=git(repo,'show',revision+':'+r['file'])
    assert sha(b)==r['sha256']
    assert git(repo,'rev-parse',revision+':'+r['file']).decode().strip()==r['blob']
    return b
def check_program(p):
    for f,h in p['program'].items():assert sha((SBS/f).read_bytes())==h
def span(b,a,z):return b''.join(b.splitlines(keepends=True)[a-1:z])
def compact(s):return re.sub(r'\s+','',s.decode() if isinstance(s,bytes) else s)
def need_once(raw,needle):assert raw.count(needle.encode())==1,needle

# Kernel: a tiny typed structured relation. Source annotations are immutable
# edge support identities (kind, file, span or fixture, SHA). Merely having an
# annotation does not prove semantics; each adapter must certify this mapping.
def valid(t,x):
    if t=='int':return type(x) is int
    if t=='bool':return type(x) is bool
    if t=='atom':return type(x) is str
    if t=='seq_atom':return type(x) is list and all(type(v) is str for v in x)
    if t=='opt_atom':return x is None or type(x) is str
    return False
def var(v):return ['var',v]
def lit(v):return ['lit',v]
def ev(e,env):
    op,*xs=e
    if op=='var':return env[xs[0]]
    if op=='lit':return xs[0]
    a=ev(xs[0],env)
    if op=='len':assert valid('seq_atom',a);return len(a)
    if op=='not':assert valid('bool',a);return not a
    b=ev(xs[1],env)
    if op in ('add','lt','gt'):
        assert valid('int',a) and valid('int',b)
        return {'add':lambda:a+b,'lt':lambda:a<b,'gt':lambda:a>b}[op]()
    if op=='eq':assert type(a)==type(b);return a==b
    if op=='at':assert valid('seq_atom',a) and valid('int',b) and 0<=b<len(a);return a[b]
    raise AssertionError('unsupported expression '+op)

def infer(e,types):
    op,*xs=e
    if op=='var':assert len(xs)==1;return types[xs[0]]
    if op=='lit':
        assert len(xs)==1
        x=xs[0]
        return next(t for t in ('bool','int','atom','seq_atom','opt_atom') if valid(t,x))
    a=infer(xs[0],types)
    if op in ('len','not'):
        assert len(xs)==1 and a==('seq_atom' if op=='len' else 'bool')
        return 'int' if op=='len' else 'bool'
    assert len(xs)==2;b=infer(xs[1],types)
    if op in ('add','lt','gt'):
        assert a==b=='int'
        return 'int' if op=='add' else 'bool'
    if op=='eq':assert a==b;return 'bool'
    if op=='at':assert a=='seq_atom' and b=='int';return 'atom'
    raise AssertionError(op)
def typecheck(program):
    state=program['state'];params=program['params']
    assert not set(state)&set(params)
    def walk(code,env):
        env=dict(env)
        for x in code:
            assert x['support'] in program['supports']
            op=x['op']
            if op=='let':
                assert x['name'] not in env and infer(x['expr'],env)==x['type'];env[x['name']]=x['type']
            elif op=='write':assert infer(x['expr'],env)==state[x['name']]
            elif op=='if':
                assert infer(x['test'],env)=='bool'
                walk(x['then'],env);walk(x['else'],env)
            elif op=='call':
                for arg in x['args']:infer(arg,env)
                for term in x.get('capture',{}).values():infer(term,env)
                assert x['failure'][0] in ('fail','throw')
                if 'emit' in x:
                    assert infer(x['emit']['when'],env)=='bool'
                    assert all(infer(t,env)=='atom' for t in x['emit']['values'])
            elif op=='atomic':
                assert all(infer(e,env)==state[k] for k,e in x['updates'].items())
                for e in x['emits']:assert all(infer(t,env)=='atom' for t in e['values'])
            elif op=='return':assert infer(x['expr'],env) in ('atom','opt_atom')
            elif op=='fail':assert x['kind'] in ('fail','throw')
            else:raise AssertionError(op)
    walk(program['code'],state|params)
    return True
def execute(program,start,params,script):
    assert typecheck(program)
    types=program['state'];p_types=program['params']
    assert set(start)==set(types) and set(params)==set(p_types) and not (set(start)&set(params))
    assert all(valid(types[k],x) for k,x in start.items()) and all(valid(p_types[k],x) for k,x in params.items())
    state=dict(start);local={};events=[];journal=[];exit_info=None
    def E(x):return ev(x,state|params|local)
    def stop(kind,value=None,reason=None):
        nonlocal exit_info
        assert valid('opt_atom',value)
        exit_info={'kind':kind,'value':value,**({'reason':reason} if reason else {})}
    def push_emit(name,args):
        assert all(valid('atom',a) for a in args);events.append({'event':name,'values':args})
    def run(code):
        for s in code:
            if exit_info is not None:break
            assert s['support'] in program['supports']
            op=s['op']
            if op=='let':
                assert s['name'] not in state|params|local
                value=E(s['expr']);assert valid(s['type'],value);local[s['name']]=value
            elif op=='write':
                value=E(s['expr']);k=s['name'];assert valid(types[k],value)
                journal.append({'op':'write','target':k,'from':state[k],'to':value});state[k]=value
            elif op=='if':
                pred=E(s['test']);assert valid('bool',pred);run(s['then'] if pred else s['else'])
            elif op=='call':
                args=[E(x) for x in s['args']];probe={k:E(x) for k,x in s.get('capture',{}).items()}
                # Explicit outcome supplied by bounded environment, not inferred.
                outcome=script[s['name']];assert outcome in ('ok','fail')
                journal.append({'op':'call','name':s['name'],'args':args,'outcome':outcome,**probe})
                if 'emit' in s:
                    enabled=E(s['emit']['when']);assert valid('bool',enabled)
                    if enabled:push_emit(s['emit']['event'],[E(x) for x in s['emit']['values']])
                if outcome=='fail':stop(s['failure'][0],reason=s['failure'][1])
            elif op=='atomic':
                # Published batch evaluated against the same prestate.
                # A transactional source certificate must justify atomicity.
                updates={k:E(x) for k,x in s['updates'].items()}
                assert all(valid(types[k],v) for k,v in updates.items())
                journal.append({'op':'atomic','before':{k:state[k] for k in updates},'after':updates})
                state.update(updates)
                for evt in s['emits']:push_emit(evt['event'],[E(x) for x in evt['values']])
            elif op=='return':stop('return',E(s['expr']))
            elif op=='fail':stop(s['kind'],reason=s['reason'])
            else:raise AssertionError('unsupported instruction '+op)
    run(program['code']);assert exit_info is not None
    return {'state':state,'events':events,'exit':exit_info,'journal':journal}
def check_edge_certificate(program,start,params,script,claimed):
    # Verifies each claimed ordered effect and exact typed successor against
    # the declared IR. Separate frozen source mapping and native projection.
    assert claimed==execute(program,start,params,script)
    return True

def reject(f):
    try:f()
    except (AssertionError,KeyError,TypeError,ValueError,IndexError):return True
    raise AssertionError('forged certificate accepted')

def ins(op,support,**kwargs):return {'op':op,'support':support,**kwargs}
def bind(support,name,t,e):return ins('let',support,name=name,type=t,expr=e)
def ret(support,e):return ins('return',support,expr=e)
def branch(support,p,yes,no):return ins('if',support,test=p,then=yes,**{'else':no})
def call(support,name,args,reason,kind='fail',**kwargs):return ins('call',support,name=name,args=args,failure=[kind,reason],**kwargs)
def write(support,k,e):return ins('write',support,name=k,expr=e)
def atomic(support,updates,emits):return ins('atomic',support,updates=updates,emits=emits)
def fail(support,reason):return ins('fail',support,kind='fail',reason=reason)

def check_story_source(plan):
    ext=plan['extraction'];rev=ext['revision'];assert rev=='9e3353d39418f1577248dfe74d986099ebd4e16f'
    files={r['file']:source(STORY,rev,r) for r in ext['sources']}
    b=files['app/src/project/history.ts']
    u=span(b,55,59);r=span(b,61,65);g=span(b,67,73)
    assert compact(u)==compact('undo(): T | null { if (!this.canUndo) return null; this.index -= 1; return this.clone(this.entries[this.index]); }')
    assert compact(r)==compact('redo(): T | null { if (!this.canRedo) return null; this.index += 1; return this.clone(this.entries[this.index]); }')
    assert compact(g)==compact('get canUndo(): boolean { return this.index > 0; } get canRedo(): boolean { return this.index >= 0 && this.index < this.entries.length - 1; }')
    # Reproduce archived synthetic source exactly (not product code/fix).
    moved=b
    for operator in ('-','+'):
        before=f'this.index {operator}= 1;\n    return this.clone(this.entries[this.index]);'.encode()
        after=f'const targetIndex = this.index {operator} 1;\n    const nextSnapshot = this.clone(this.entries[targetIndex]);\n    this.index = targetIndex;\n    return nextSnapshot;'.encode()
        assert moved.count(before)==1;moved=moved.replace(before,after,1)
    assert sha(moved)==ext['control']['source']['sha256']
    head=git(STORY,'rev-parse','HEAD').decode().strip()
    path='app/src/project/history.ts';assert b==git(STORY,'show','HEAD:'+path)==(STORY/path).read_bytes()
    return {'revision':rev,'head':head,'source_count':len(files),'history_sha256':sha(b),'control_sha256':sha(moved),
            'undo_span_sha256':sha(u),'redo_span_sha256':sha(r),'getter_span_sha256':sha(g)}

def story_program(kind,action,provenance):
    assert kind in ('original','control') and action in ('undo','redo')
    delta=-1 if action=='undo' else 1
    supports={'guard':provenance['getter_span_sha256'],'method':provenance[action+'_span_sha256'],
              'clone-contract':'archive:clone normal identity, injected fault/noise; no reentrancy/shared writes',
              'control':provenance['control_sha256']}
    place='control' if kind=='control' else 'method'
    enabled=['gt',var('index'),lit(0)] if action=='undo' else ['lt',var('index'),['add',['len',var('entries')],lit(-1)]]
    target=bind(place,'target','int',['add',var('index'),lit(delta)])
    move=write(place,'index',var('target'))
    get=bind(place,'selected','atom',['at',var('entries'),var('target')])
    # actual original reads array after move, while control reads target
    # before move; fixed no-reentrancy/stable array is the bridge premise.
    clone=call('clone-contract','clone',[var('selected')],'clone-rejected','throw',
              capture={'cursorAtCall':var('index')},emit={'when':var('noisy'),'event':'clone-observed','values':[var('selected')]})
    path=[target,move,get,clone] if kind=='original' else [target,get,clone,move]
    return {'state':{'entries':'seq_atom','index':'int'},'params':{'noisy':'bool'},'supports':supports,
            'code':[branch('guard',enabled,path+[ret(place,var('selected'))],[ret(place,lit(None))])]}
def story_frame(prog,s,profile):
    assert len(s['entries'])>=1 and 0<=s['index']<len(s['entries'])
    params={'noisy':profile.startswith('noisy')};script={'clone':'fail' if profile.endswith('throw') else 'ok'}
    result=execute(prog,s,params,script);assert check_edge_certificate(prog,s,params,script,result)
    frame=lambda x:x|{'canUndo':x['index']>0,'canRedo':x['index']>=0 and x['index']<len(x['entries'])-1}
    ex=result['exit'];record={'before':frame(s),'after':frame(result['state']),'status':'returned' if ex['kind']=='return' else ex['kind'],'value':ex['value'],
      'calls':[{k:r[k] for k in ('name','args','cursorAtCall')} for r in result['journal'] if r['op']=='call'],'events':result['events']}
    if 'reason'in ex:record['reason']=ex['reason']
    return record,result
def story_test(plan,evidence,src):
    expected={r['id']:r for r in evidence['native']['rows']};assert len(expected)==len(plan['cases'])==230
    count=0;certs={};witness={}
    for row in plan['cases']:
        prog=story_program(row['kind'],row['action'],src);certs[row['kind']+':'+row['action']]=prog
        for axis in ('retry','baseline'):
            state={'entries':row['entries'],'index':row['index']};frames=[]
            for profile in row[axis]:
                if frames and frames[-1]['status']!='throw':break
                f,tr=story_frame(prog,state,profile);frames.append(f);state=tr['state'];count+=1
            assert frames==expected[row['id']][axis],(row['id'],axis)
            if row['id'] in ('original.distinct.3.2.undo.before','control.distinct.3.2.undo.before','original.distinct.3.2.undo.afterEvent','control.distinct.3.2.undo.afterEvent'):
                witness[row['id']+'#'+axis]=frames
    return {'rows':len(expected),'frames':count,'program_digests':{k:digest(v) for k,v in certs.items()},'witnesses':witness},certs

def check_rust_source(plan):
    x=plan['extraction'];v=x['versions'];data={}
    for kind,row in v.items():
        rev=row['source']['revision'];data[kind]={'bridge':source(SH,rev,row['source']),'catalog':source(SH,rev,row['catalog'])}
    schema=source(SH,x['schema']['revision'],x['schema'])
    strict=data['strict']['bridge'];prepare=data['prepare']['bridge'];cat=data['prepare']['catalog']
    old=span(strict,519,527);new=span(prepare,452,466)
    # Narrow recognized bridge suffix and exact current body.
    assert 'self.catalog.commit_recipe_for_variant(&request,expected_variant_id)?;self.photo_edit_state_for(photo_id,&source.location.display_path)' in compact(old)
    assert compact(new)==compact('''
      let (request, _, variant_id) = self.prepare_grade_stack_working_for_variant_at(
            photo_id, source_path, base_commit_id, expected_working_commit_id, grade_stack, created_at_ms, expected_variant_id, None,
        )?;
        let acknowledged = self.photo_edit_state_for_prepared_working(&request, variant_id, source_path)?;
        self.catalog.commit_recipe_for_variant(&request, variant_id)?;
        Ok(acknowledged)''')
    transaction=span(cat,128,144)
    for needle in ['.transaction_with_behavior(TransactionBehavior::Immediate)?;','let record = commit_recipe_in_transaction(&transaction, request)?;','transaction.commit()?;']:
        need_once(transaction,needle)
    assert transaction.index(b'transaction_with_behavior') < transaction.index(b'commit_recipe_in_transaction') < transaction.index(b'transaction.commit')
    checks=span(cat,350,394);assert checks.index(b'ensure_ref_expectation')<checks.index(b'INSERT INTO recipe_commits')<checks.index(b'INSERT INTO recipe_commit_parents')<checks.index(b'upsert_ref')
    expectation=span(cat,535,564);need_once(expectation,'RecipeRefExpectation::At(commit_id) => actual == Some(commit_id),')
    return {'revision_strict':v['strict']['source']['revision'],'revision_prepare':v['prepare']['source']['revision'],
            'strict_suffix_sha256':sha(old),'prepare_body_sha256':sha(new),'transaction_sha256':sha(transaction),
            'atomic_checks_sha256':sha(checks),'expectation_sha256':sha(expectation),'schema_sha256':sha(schema),
            'frozen_source_count':7,'order':{'strict':['prepare','commit','ack'],'prepare':['prepare','ack','commit']}}

RS={'head':'atom','ownA':'bool','ownB':'bool','external':'bool','parentA':'atom','parentB':'atom'}
INIT={'head':'e','ownA':False,'ownB':False,'external':False,'parentA':'none','parentB':'none'}
def rust_program(kind,src):
    supports={'bridge':src['strict_suffix_sha256'] if kind=='strict' else src['prepare_body_sha256'],
              'txn':src['transaction_sha256'],'checks':src['atomic_checks_sha256'],'cas':src['expectation_sha256'],
              'transport':'archive modeled response loss; not source proof','prepare-contract':'fixture no pre-publication effect under named faults'}
    pub=lambda suff:[atomic('txn',{'own'+suff:lit(True),'parent'+suff:var('expected'),'head':var('candidate')},
            [{'event':'own-commit','values':[var('candidate'),var('expected')]}])]
    commit=[call('cas','cas',[var('expected')],'cas-query-fault'),
            branch('cas',['eq',var('head'),var('expected')],
             [call('txn','transaction',[var('expected'),var('candidate')],'precommit-abort'),
              branch('checks',['eq',var('candidate'),lit('a')],pub('A'),pub('B'))],
             [fail('cas','cas-conflict')])]
    stages={'prepare':[call('prepare-contract','prepare',[var('expected')],'prepare-rejected')],
            'ack':[call('bridge','ack',[var('candidate')],'receipt-rejected')],'commit':commit}
    code=[x for stage in src['order'][kind] for x in stages[stage]]+[call('transport','transport',[],'response-lost'),ret('bridge',var('candidate'))]
    return {'state':RS,'params':{'candidate':'atom','expected':'atom'},'supports':supports,'code':code}
def rust_between(kind,s):
    p={'state':RS,'params':{},'supports':{'fixture':'archived SQL helper + synthetic interleaving'},'code':[]}
    if kind=='concurrent':p['code']=[atomic('fixture',{'head':lit('x'),'external':lit(True)},[{'event':'external-commit','values':[lit('x')]}]),ret('fixture',lit('x'))]
    else:p['code']=[atomic('fixture',{'head':lit('e')},[{'event':'working-ref-reset','values':[lit('e')]}]),ret('fixture',lit('e'))]
    return execute(p,s,{},{}),p
def rust_frame(prog,s,candidate,fault):
    params={'candidate':candidate,'expected':'e'}
    script={'prepare':'ok','cas':'ok','transaction':'fail' if fault in ('precommit','concurrent') else 'ok',
            'ack':'fail' if fault=='receipt' else 'ok','transport':'fail' if fault in ('loss','aba') else 'ok'}
    tr=execute(prog,s,params,script);assert check_edge_certificate(prog,s,params,script,tr);return tr
def rust_view(tr):
    return {'status':tr['exit']['kind'],'value':tr['exit']['value'],**({'reason':tr['exit']['reason']} if 'reason'in tr['exit'] else {}),
            'state':tr['state'],'attempted':[r['args'][0] for r in tr['journal'] if r['op']=='call' and r['name']=='cas'],'events':tr['events']}
def rust_test(evidence,src):
    certs={kind:rust_program(kind,src) for kind in ('strict','prepare')};count=0;rows=0;witness={}
    for r in evidence['rows']:
        kind=r['version'];fault=r['scenario']
        if kind not in certs:continue # intentionally do not claim rebase coverage
        p=certs[kind];first=rust_frame(p,INIT,'a',fault);assert rust_view(first)==r['first'];count+=1;rows+=1
        s=first['state']
        if fault in ('concurrent','aba'):
            between,prog=rust_between(fault,s);assert check_edge_certificate(prog,s,{}, {},between)
            assert rust_view(between)==r['between'];count+=1;s=between['state']
        else:assert r['between'] is None
        if fault!='normal':
            retry=rust_frame(p,s,'b','');assert rust_view(retry)==r['retry'];count+=1
        else:assert r['retry'] is None
        if fault in ('receipt','loss','aba'):
            witness[kind+':'+fault]={'first':r['first'],'between':r['between'],'retry':r['retry']}
    return {'rows':rows,'frames':count,'program_digests':{k:digest(v) for k,v in certs.items()},'witnesses':witness},certs

def main():
    base=SBS/'experiments/retry'
    sp=seal(base/'storybook/plan.json');se=seal(base/'storybook/evidence.json')
    rp=seal(base/'catalog/plan.json');re_=seal(base/'catalog/evidence.json')
    assert se['plan']==sp['seal'] and re_['plan']==rp['seal']
    check_program(sp);check_program(rp)
    st=check_story_source(sp);ru=check_rust_source(rp)
    a,ap=story_test(sp,se,st);b,bp=rust_test(re_,ru)
    # Neutral interface adequacy: same exit/state but event trace differs for
    # quiet vs noisy clone; same fail tag but durable publication differs for
    # Rust pre-receipt vs post-publication response loss.
    s={'entries':['A','B','C'],'index':2};p=ap['original:undo']
    quiet=execute(p,s,{'noisy':False},{'clone':'fail'})
    noisy=execute(p,s,{'noisy':True},{'clone':'fail'})
    assert quiet['exit']==noisy['exit'] and quiet['state']==noisy['state'] and quiet['events']!=noisy['events']
    before=rust_frame(bp['prepare'],INIT,'a','receipt');after=rust_frame(bp['prepare'],INIT,'a','loss')
    assert before['exit']['kind']==after['exit']['kind']=='fail' and before['state']!=after['state']
    # Reject altered edge claims and changed source mapping on known original.
    f=json.loads(json.dumps(quiet));f['state']['index']=2
    assert reject(lambda:check_edge_certificate(p,s,{'noisy':False},{'clone':'fail'},f))
    f=json.loads(json.dumps(noisy));f['events']=[]
    assert reject(lambda:check_edge_certificate(p,s,{'noisy':True},{'clone':'fail'},f))
    p_bad=json.loads(json.dumps(p));p_bad['code'][0]['then'][1]['expr']=lit('bad-type')
    assert reject(lambda:execute(p_bad,s,{'noisy':False},{'clone':'fail'}))
    assert reject(lambda:execute(p_bad,{'entries':['A'],'index':0},{'noisy':False},{'clone':'ok'}))
    f=json.loads(json.dumps(after));f['state']['ownA']=False
    params={'candidate':'a','expected':'e'};script={'prepare':'ok','cas':'ok','transaction':'ok','ack':'ok','transport':'fail'}
    assert reject(lambda:check_edge_certificate(bp['prepare'],INIT,params,script,f))
    # Distinguish source-specific stage order: stale precommit-ack model
    # cannot certify strict source's already-published failure, nor original
    # TS cursor movement using synthetic after-copy control.
    assert reject(lambda:check_edge_certificate(ap['control:undo'],s,{'noisy':False},{'clone':'fail'},quiet))
    assert reject(lambda:check_edge_certificate(bp['strict'],INIT,params,{'prepare':'ok','cas':'ok','transaction':'ok','ack':'fail','transport':'ok'},before))
    return {'source':{'storybook':st,'rust':ru},'archive':{'source_plan_seals':[sp['seal'],rp['seal']],'evidence_seals':[se['seal'],re_['seal']],'program_hashes_verified':len(sp['program'])+len(rp['program'])},
            'storybook':a,'rust':b,'negative_tests':7,
            'projection_conflict':{'TS_same_exit_and_state_preserves_different_events':True,'Rust_same_fail_tag_different_durable_state':True},
            'scope':'bounded declared source slice; exact archived independent fixture projections; no production reachability/general frontend/native rebuild/timing claim'}
if __name__=='__main__':print(json.dumps(main(),ensure_ascii=False,indent=2))
