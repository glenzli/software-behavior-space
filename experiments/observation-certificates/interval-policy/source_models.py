"""Construct evidence from accepted frozen source slices and explicit controlled cases."""
from interval import ARCH,need,digest,atom,contains,adaptive,ADAPT
from pathlib import Path
import hashlib,json,itertools,copy
import fixtures as previous
RUST_PINS={'rust-fresh/results.json':'a8814cec619f3228d22ff07b61e0b891049f04ca0a15112196e30488539c5915',
 'rust-fresh/check.py':'316849ff8a679d7e0cf316896d97bf7f7bb59474bc068194692234e9aa0199bf'}
def load_rust():
    for f,h in RUST_PINS.items():
        if h is not None:
            b=(ARCH/f).read_bytes();need(hashlib.sha256(b).hexdigest()==h,'Rust archive pin')
    v=json.loads((ARCH/'rust-fresh/results.json').read_text())['variants']['fixed'];src=v['source_identity'];ir=v['ir']
    need(src['revision']=='cbc18af56eeef1a584e92fabc4081fe6d8af2423' and src['facet']=='historical-fixed','Rust source facet')
    # Derive the two complete path transformers from the pinned typed CFG.
    fields={'amount_percent':'u8','bypassed':'bool','enabled':'bool','model':'RawFoundationDenoiseModel','present':'bool'}
    need(ir['record']==fields and ir['action']=={'present':'bool'} and ir['effects']==[]
         and ir['frame_fields']==['model','amount_percent'] and ir['enum']=={'RawFoundationDenoiseModel':['RawNindPublicBayerRelease5_6_0']},'unadmitted effect/type')
    def path(request):
        p={f:['old',f] for f in fields};k=ir['entry'];seen=set()
        while True:
            need(k not in seen and k in ir['blocks'],'open or cyclic CFG');seen.add(k);b=ir['blocks'][k];copied=False
            need(set(b)=={'steps','term'},'block fields')
            def value(e):
                if e==['action','present']:return request
                need(len(e)==2 and e[0]=='lit' and type(e[1]) is bool,'unsupported operand')
                return e[1]
            for i,s in enumerate(b['steps']):
                if s==['return-owned-copy']:
                    need(i==len(b['steps'])-1,'early copy');copied=True
                else:
                    need(s[0]=='set-owned-field' and len(s)==3 and s[1] in ['present','enabled','bypassed'],'unsupported write')
                    p[s[1]]=['const',value(s[2])]
            t=b['term']
            if t==['return']:need(copied,'return missing copy');return p,seen
            need(not copied,'branch after return copy')
            if t[0]=='branch' and len(t)==4:k=t[2] if value(t[1]) else t[3]
            elif t[0]=='jump' and len(t)==2:k=t[1]
            else:raise ValueError('unknown terminator')
    paths={q:path(q) for q in [False,True]}
    need(set.union(*(s for p,s in paths.values()))==set(ir['blocks']),'unclassified block')
    for t,(p,_) in paths.items():
        expect={f:['old',f] for f in fields};expect['present']=['const',t]
        if not t:expect['bypassed']=expect['enabled']=['const',False]
        need(p==expect,'path recurrence changed')
    return {'source':src,'runtime_mir_sha256':v['runtime_mir_sha256'],'ir_sha256':v['ir_sha256'],'archive_pins':{f:h for f,h in RUST_PINS.items() if h},
            'paths':{'false':paths[False][0],'true':paths[True][0]}}

def rust_input(n,changed=False,whole_policy=False,hide=False):
    need(type(n) is int and n>=1,'positive sequence length')
    src=load_rust()
    # Inductive closure: p(new)=q, b(new)=b(old) AND q, e similarly;
    # updating (last, all)= (q, all AND q) proves the finite prefix formula.
    # The monitor operates per input action. No claim the app already supplies it.
    C={'present':1,'bypassed':1,'enabled':1,'model':1,'amount_percent':8}
    C.update({'requestedPresent':1} if n==1 else {'last':1,'all':1})
    model='RawNindPublicBayerRelease5_6_0'
    domains={k:[False,True] for k in C};domains['model']=[model];domains['amount_percent']=list(range(256))
    reqs=[(False,False),(True,True)] if n==1 else [(False,False),(True,False),(True,True)]
    A=['validate'] if (changed or whole_policy) else ['predict-'+''.join(str(int(z)) for z in v) for v in itertools.product((False,True),repeat=3)]
    def allowed(v):
        l,s=(v['requestedPresent'],)*2 if n==1 else (v['last'],v['all'])
        if changed:return [] if v['enabled'] and not s else ['validate']
        if whole_policy:return ['validate']
        return ['predict-'+''.join(str(int(z)) for z in (l,v['bypassed'] and s,v['enabled'] and s))]
    upper=[]
    def box(r,safe):
        upper.append({'id':f'B{len(upper)}','restrict':{f:[v] for f,v in r.items()},'sure':safe})
    for last,all1 in reqs:
        r={'requestedPresent':last} if n==1 else {'last':last,'all':all1}
        if whole_policy:box(r,['validate'])
        elif changed:
            if all1:box(r,['validate'])
            else:
                for e in (False,True):box({**r,'enabled':e},[] if e else ['validate'])
        elif not all1:box(r,allowed({**r,'enabled':False,'bypassed':False}))
        else:
            for b,e in itertools.product((False,True),repeat=2):box({**r,'bypassed':b,'enabled':e},allowed({**r,'bypassed':b,'enabled':e}))
    def v(l,s,b=True,e=True):
        return {'present':False,'bypassed':b,'enabled':e,'model':model,'amount_percent':100,**({'requestedPresent':l} if n==1 else {'last':l,'all':s})}
    witnesses=[v(True,True),v(True,True,b=False),v(True,True,e=False),v(False,False) if n==1 else v(True,False)]
    if changed:witnesses=[v(False,False)]
    elif whole_policy:witnesses=[v(False,False)]
    lower=[{'id':f'L{i}','obs':a,'maybe':allowed(a)} for i,a in enumerate(witnesses)]
    histories=[]
    for w in lower:
        o=w['obs'];l,s=(o['requestedPresent'],)*2 if n==1 else (o['last'],o['all'])
        h=[True]*n if s else ([True]*(n-1)+[False] if not l else [False]+[True]*(n-1))
        need(len(h)==n and h[-1]==l and all(h)==s,'invalid concrete history')
        # Independent direct path evaluation for selected genuine prefixes.
        post={k:o[k] for k in ['present','bypassed','enabled','model','amount_percent']}
        for req in h:
            trans=src['paths'][atom(req)]
            post={k:(post[t[1]] if t[0]=='old' else t[1]) for k,t in trans.items()}
        want={'present':l,'bypassed':o['bypassed'] and s,'enabled':o['enabled'] and s,'model':o['model'],'amount_percent':o['amount_percent']}
        need(post==want,'induction concrete replay')
        histories.append({'id':w['id'],'history':h,'post':post})
    # A whole summary cell is a domain-family obligation. Prove the compiled
    # recurrence (already checked exactly on both source paths) and every box
    # safe using only semantic flag coordinates. No hidden frame field enumerated.
    tested=0
    for l,s in reqs:
        for b,e in itertools.product((False,True),repeat=2):
            o=v(l,s,b,e);matching=[box for box in upper if contains(box,o)]
            need(len(matching)==1 and matching[0]['sure']==allowed(o),'wrong cover or certified action')
            tested+=1
    if hide:
        # Deliberately withhold all action guarantees from non-singleton read
        # support; absence of a certificate is not a forbidden action.
        need(not changed and not whole_policy,'hide only classifier')
        upper[-1]['sure']=[]
        lower=[{**w,'maybe':A} for w in lower[:1]]
    D={'scope':{'source_family':'frozen isolated Rust with_present, repeated composition of same pure function',
                 'raw_request_length':n,'requirement':'preserve old enabled' if changed else 'validate full-record recurrence' if whole_policy else 'predict the actual returned Boolean triple',
                 'cut':'immutable pre-record and final summary of a fixed request sequence',
                 'no_live_ui_or_concurrent_claim':True,'summary_read_cost_note':'available monitor reads; O(n) sequential fold not included'},
       'stable':True,'cost':C,'domains':domains,'actions':A,'upper':upper,'lower':lower,
       'evidence':{'source':src,'support_formula':'2^3 * 256 * 2^n', 'represented_pre_record_and_history_points':2048*2**n,
                   'symbolic_flag_summary_types_checked':tested,'full_history_domain_enumerated':False,
                   'selected_history_witnesses':histories if not hide else histories[:1],
                   'relationship':'induction plus frozen CFG path transforms; cost applies only after a fixed history monitor is supplied'}}
    return D

def finite_originals():
    base=ARCH/'generic-query'
    if not (base/'manifest.json').exists():base=Path('/tmp/sbs-generic-query-jan01.wbw40Xro')
    core,ad,m,old=previous.load(base);out={}
    for j in m['queries']:
        if j['id'] not in ('paint-preserve-and-serve','paint-atomic-error','storybook-joint-raw'):continue
        name=j['relation'];r=ad.get_registered(name);q=j['query']
        core.replay(old['results'][q['id']],r,q)
        data=[]
        for row in r['rows']:
            a=[]
            for k in q['actions']:
                so=row['suffixes'][k]
                if (so or not q['require_nonempty']) and all(previous.eval_ref(q['requirement'],row['input'],o) for o in so):a.append(k)
            data.append({'id':row['id'],'obs':{f:row['input'][f] for f in q['costs']},'allowed':a})
        F={f:[json.loads(v) for v in sorted({atom(row['obs'][f]) for row in data})] for f in q['costs']}
        out[j['id']]={'scope':{'case':q['id'],'scope':r['meta']['scope'],'cut':r['meta']['cut'],
           'relation_digest':digest(r),'query_digest':digest(q),'source_provenance':r['meta']['provenance'],'costs_not_measured':True},
           'stable':True,'cost':q['costs'],'domains':F,'actions':q['actions'],'original_rows':data}
    return out

def restrict_box(i,x,p,all_ok=True):
    b={'id':f'B{i}','restrict':{f:[v] for f,v in p.items()},'sure':[]}
    members=[r for r in x['original_rows'] if contains(b,r['obs'])]
    need(members,'empty source block')
    if all_ok:b['sure']=sorted(set.intersection(*(set(r['allowed']) for r in members)))
    return b

def exact_cover(x):
    name=x['scope']['case'];o=x['original_rows'];bs=[]
    # Finite declared model only: adapter exhaustively provides rows. These
    # cover checks consume the original table; unlike Rust they are not symbolic
    # source reduction.
    if name=='storybook-joint-raw':
        A=[{'eqNE':True,'localEqS':e} for e in (False,True)]+[{'eqNE':False,'eqNS':e} for e in (False,True)]
    elif name=='paint-preserve-and-serve':
        A=[{'hasA':False},{'hasA':True,'hasB':False},{'hasA':True,'hasB':True,'layerCount':2},{'hasA':True,'hasB':True,'layerCount':3}]
    else:
        A=[{}]
    bs=[restrict_box(i,x,p) for i,p in enumerate(A)]
    need(all(any(contains(b,row['obs']) for b in bs) for row in o),'incomplete source model cover')
    return bs

def as_interval(x,U,L,e):
    return {k:x[k] for k in ['scope','stable','cost','domains','actions']}|{'upper':U,'lower':L,'evidence':e}

def witness(r,maybe=None):
    return {'id':r['id'],'obs':r['obs'],'maybe':r['allowed'] if maybe is None else maybe}

def qualify(x,I):
    # Replay on finite source table, not solver trust: real support ⊆ cover;
    # ∀matching state the box guarantee holds; every lower ID/observation exists,
    # and its optimistic action set contains all truly allowed actions.
    need(all(atom(x[f])==atom(I[f]) for f in ['scope','stable','cost','domains','actions']),'finite source domain/cut/cost changed')
    rows=x['original_rows'];by={r['id']:r for r in rows}
    for r in rows:
        matching=[b for b in I['upper'] if contains(b,r['obs'])]
        need(matching,'omitted true row')
        need(all(set(b['sure'])<=set(r['allowed']) for b in matching),'unsupported upper action promotion')
    for w in I['lower']:
        need(w['id'] in by and atom(w['obs'])==atom(by[w['id']]['obs']) and set(by[w['id']]['allowed'])<=set(w['maybe']),'invalid lower witness/exclusion')
    return {'declared_exact_rows_qualification_checks':len(rows),'no_claim_avoided_source_grounding_enumeration':True}

def small_witnesses(x,U,W):
    o=x['original_rows']
    # DD of the lower-support inequality; retain concrete witness IDs and their
    # actual action upper sets. Not a minimal-count witness guarantee.
    L=[witness(r) for r in o];calls=0
    def sufficient(s):
        nonlocal calls;calls+=1
        if not s:return W==0
        game={'qualification':'complete-stable-cut','binding':{'oracle':'witness selection'},'cost':x['cost'],'actions':x['actions'],
             'rows':[{'id':w['id'],'mass':1,'obs':w['obs'],'allowed':w['maybe']} for w in s]}
        p=adaptive.solve(game)
        if W is None:return p['status'] in ('NO_ACTION_IN_DECLARED_ROW','NO_SNAPSHOT_POLICY')
        return p['status']=='CERTIFIED_OPTIMUM' and p['worst']>=W
    need(sufficient(L),'wrong target')
    if W is None:return [next(w for w in L if not w['maybe'])],calls
    if W==0:return [],calls
    k=2
    while len(L)>1 and calls<120:
        stride=(len(L)+k-1)//k
        found=False
        for start in range(0,len(L),stride):
            trial=L[:start]+L[start+stride:]
            if sufficient(trial):
                L=trial;k=max(2,k-1);found=True;break
        if not found:
            if k>=len(L):break
            k=min(len(L),2*k)
    return L,calls

def audit_rust(x):
    """Replay source binding, induction, symbolic cover, and concrete witness eligibility.
    Does not use producer's box generator, nor enumerate hidden amounts/histories.
    """
    src=load_rust();need(x['evidence']['source']==src,'drifted Rust source proof')
    n=x['scope']['raw_request_length'];mode=x['scope']['requirement']
    need(type(n) is int and n>=1 and x['stable'],'Rust fixed pure cut only')
    need(x['scope']=={'source_family':'frozen isolated Rust with_present, repeated composition of same pure function','raw_request_length':n,'requirement':mode,'cut':'immutable pre-record and final summary of a fixed request sequence','no_live_ui_or_concurrent_claim':True,'summary_read_cost_note':'available monitor reads; O(n) sequential fold not included'},'Rust scope drift')
    fields=['present','bypassed','enabled','model','amount_percent']
    def execute(r,p):
        t=src['paths'][atom(p)]
        return {k:(r[v[1]] if v[0]=='old' else v[1]) for k,v in t.items()}
    # Induction certificate on Boolean variables: abstract b/e track the old
    # flags conjunction with the running all. Frame proof is certified by the
    # exact symbolic no-write path transform in load_rust.
    count=0
    for b0,e0,C,p,oldp in itertools.product((False,True),repeat=5):
        r=dict(zip(fields,[oldp,b0 and C,e0 and C,'arbitrary-model-sentinel','arbitrary-amount-sentinel']))
        z=execute(r,p)
        require=r['model']==z['model'] and r['amount_percent']==z['amount_percent'] and (z['present'],z['bypassed'],z['enabled'])==(p,b0 and (C and p),e0 and (C and p))
        need(require,'Boolean recurrence step / identity frame');count+=1
    D=x['domains'];W=x['cost'];A=x['actions'];bits={atom(False),atom(True)}
    need({f for f in D}==set(fields)|({'requestedPresent'} if n==1 else {'last','all'}),'obs grammar')
    for f in D:
        if f not in ('model','amount_percent'):need({atom(v) for v in D[f]}==bits,'Boolean domain omitted')
    need(D['amount_percent']==list(range(256)) and D['model']==['RawNindPublicBayerRelease5_6_0'],'hidden field domain')
    need(all(W[f]==(8 if f=='amount_percent' else 1) for f in W),'cost drift')
    def direct_obligation(o,h):
        r={f:o[f] for f in fields};R=r
        for p in h:R=execute(R,p)
        if mode=='preserve old enabled':return [] if R['enabled']!=r['enabled'] else ['validate']
        if mode=='validate full-record recurrence':
            expected={**r,'present':h[-1],'bypassed':r['bypassed'] and all(h),'enabled':r['enabled'] and all(h)}
            need(expected==R,'induction family mismatch');return ['validate']
        need(mode=='predict the actual returned Boolean triple','unknown requirement')
        return [a for a in A if a=='predict-'+''.join(str(int(R[k])) for k in fields[:3])]
    def hist(o):
        if n==1:return [o['requestedPresent']]
        if o['all']:need(o['last'],'all implies last');return [True]*n
        if not o['last']:return [False]*n
        need(n>=2,'no previous request');return [False]+[True]*(n-1)
    expect_actions=['validate'] if mode in ('preserve old enabled','validate full-record recurrence') else ['predict-'+''.join(map(str,v)) for v in itertools.product((0,1),repeat=3)]
    need(set(A)==set(expect_actions),'defined action alphabet')
    covered=0;rect_count=0;population=0;true_capable=0;certified_capable=0
    for last,all1 in [(False,False),(True,True)]+([(True,False)] if n>1 else []):
        for b,e in itertools.product((False,True),repeat=2):
            fixed={'bypassed':b,'enabled':e,**({'requestedPresent':last} if n==1 else {'last':last,'all':all1})}
            sig={f:({atom(fixed[f])} if f in fixed else {atom(v) for v in D[f]}) for f in D}
            o={f:json.loads(sorted(v)[0]) for f,v in sig.items()}
            true=set(direct_obligation(o,hist(o)))
            whole=False;whole_with_action=False
            for box in x['upper']:
                r={f:{atom(v) for v in box['restrict'].get(f,D[f])} for f in D}
                if all(sig[f]<=r[f] for f in D):
                    whole=True
                    if box['sure']:whole_with_action=True
                if all(sig[f]&r[f] for f in D):
                    need(set(box['sure'])<=true,'invalid guaranteed box action')
                rect_count+=1
            need(whole,'structural cell uncovered');covered+=1
            # Count actual histories with the same summary; irrelevant present
            # and u8 amount have multiplicity 2*256. These are exact structural
            # populations, not observed traffic distributions.
            hcount=1 if all1 else (2**(n-1)-1 if last else 2**(n-1))
            weight=512*hcount
            population+=weight
            if true:true_capable+=weight
            if whole_with_action:certified_capable+=weight

    # Lower rows physically represented by explicit sequence witnesses rather
    # than unverifiable projected Boolean assignments.
    ev={z['id']:z for z in x['evidence']['selected_history_witnesses']}
    for w in x['lower']:
        o=w['obs'];H=ev[w['id']]['history'];need(len(H)==n and all(type(p) is bool for p in H),'lower history length')
        need((H[-1]==o['requestedPresent']) if n==1 else (H[-1]==o['last'] and all(H)==o['all']),'lower history contradicts observations')
        rr={f:o[f] for f in fields}
        for p in H:rr=execute(rr,p)
        need(rr==ev[w['id']]['post'],'forged lower concrete post')
        need(set(direct_obligation(o,H))<=set(w['maybe']),'false lower rejection')
    need(x['evidence']['represented_pre_record_and_history_points']==2048*2**n,'falsified total domain multiplicity')
    need(population==2048*2**n and certified_capable<=true_capable,'population accounting')
    return {'induction_boolean_local_checks':count,'structural_cells_covered':covered,'cell_box_checks':rect_count,
            'explicit_selected_histories_checked':len(x['lower']),'full_history_domain_enumeration':0,
            'pointwise_scope_counts':{'full_declared_structural_population':population,
                'covered_by_whole_cell_guaranteed_action':certified_capable,
                'capable_exact_source_oracle':true_capable,'no_action_exact_source_oracle':population-true_capable,
                'note':'counts on pre-record x history; pointwise capability is not a uniform observation policy; in uncertain control exact source oracle is held back from optimization'}}
