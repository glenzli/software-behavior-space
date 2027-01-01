"""Source-bound controlled uncertainty families, not alleged real production faults."""
import hashlib,itertools,json,sys
from pathlib import Path
from planner import atom,dig,need
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
INTERVAL=ARCH/'interval-policy'
if not (INTERVAL/'certificates.json').is_file():INTERVAL=Path('/tmp/sbs-interval-policy.3kfgmUsp')
PINS={'certificates.json':'53c0d05493e2e7402905df5ae0d5118b2ef012b8ddddf0c8cc3b42331df3e29e',
      'results.json':'fbd837be99074b8a2e136297218431f0c164289c35a616dd36f4c118c3a95300'}
WP='53f1625a8dc9ab3c245f76681619321556e1d9392529c802cefebbf3576f7585'
CODE_PINS={'interval.py':'4b229f8e214d96796ce44f0c6b959f3d16d256ead878e2e3b7ee83d64f33eca5',
           'source_models.py':'307b33c16bdca629f793b5dceac1f661bb38db1f75fe63cac4cbc4471c8f7ffb'}
for file,h in CODE_PINS.items():
    need(hashlib.sha256((INTERVAL/file).read_bytes()).hexdigest()==h,'upstream checker code pin mismatch')
def read(p,h):
    b=p.read_bytes();need(hashlib.sha256(b).hexdigest()==h,'changed archive pin '+p.name);return json.loads(b)

def data():
    q=read(INTERVAL/'certificates.json',PINS['certificates.json']);r=read(INTERVAL/'results.json',PINS['results.json'])
    for k,v in q.items():need(dig(v['interval'])==r['cases'][k]['model_digest'],'interval identity mismatch')
    return q

def base(case,source,hypotheses):
    return {'scope':{'case':case,'source_binding':source,'hypothesis_scope':'explicit controlled alternatives only; not exhaustive real implementation faults','candidate_family_coverage_claim':'only this declared family; original source is baseline'},
            'stable':True,'worlds':hypotheses,'probes':[]}
def world(id,ok,description):return {'id':id,'goal':'matches-declared-contract' if ok else 'differs','description':description}
def probe(id,kind,cost,input,contract,resp):
    return {'id':id,'kind':kind,'cost':cost,'input':input,'evidence_contract':contract,'responses':{h:[r] for h,r in resp.items()}}
def one_unknown(p):
    p['responses']={k:[*v,'UNQUALIFIED_RESPONSE'] for k,v in p['responses'].items()};return p

def paint_story(I,name):
    isstory=name.startswith('storybook')
    U=I['upper']
    if isstory:
        mutations=[(b['id'],f) for b in U for f in ['return','clear']]
    else:mutations=[(b['id'],'joint-verdict') for b in U]
    H=[world('base',True,'frozen declared source table')]+[world(f'{b}:{f}',False,f'controlled whole-block output discrepancy {b}/{f}') for b,f in mutations]
    m=base(name+':whole-block-alternatives',I['scope'],H)
    # Exact source table from pinned upstream. Only select concrete observed row
    # and its verified block membership; no arbitrary generated live app state.
    sys.path.insert(0,str(INTERVAL))
    import source_models as mod
    source=mod.finite_originals()[name]
    mod.qualify(source,I)
    def result(b,q,h):
        real=b['sure'][0]
        if isstory:
            ret=real.startswith('return-');clear=real.endswith('-clear')
            if h==b['id']+':return':ret=not ret
            if h==b['id']+':clear':clear=not clear
            return ret if q=='return' else clear if q=='clear' else [ret,clear]
        else:return h!=b['id']+':joint-verdict'
    for i,row in enumerate(source['original_rows']):
        matches=[b for b in U if mod.contains(b,row['obs'])]
        need(len(matches)==1,'not a disjoint source fixture cover');b=matches[0]
        if isstory:
            for channel,c in [('return',1),('clear',1),('both',2)]:
                ps=probe(f'row-{i:03d}:{channel}','effect-observation' if channel!='return' else 'lower-counterexample',c,
                         {'row':row['id'],'observations':row['obs'],'box':b['id'],'channel':channel},
                         'exact frozen continuation model return/assignment fields only; no native/durable assertion',
                         {h['id']:result(b,channel,h['id']) for h in H})
                m['probes'].append(ps)
        else:
            m['probes'].append(probe(f'row-{i:03d}','lower-counterexample',1,
                       {'row':row['id'],'observations':row['obs'],'box':b['id'],'action':b['sure'][0]},
                       'examine accepted complete finite suffixes for single point; failure can reject proposed action; pass does not certify arbitrary family',
                       {h['id']:result(b,'joint-verdict',h['id']) for h in H}))
    m['scope']['whole_block_mutation_only']=True
    return m

def rust(I):
    H=[world('base',True,'frozen pure recurrence')]+[world(k,False,d) for k,d in [
        ('amount-reset','virtual output amount reset to 0'),
        ('preserve-enabled','virtual keep enabled when all false'),
        ('preserve-bypass','virtual keep bypassed when all false'),
        ('invert-present','virtual flip returned present')]]
    m=base('rust-64:controlled-postcondition-forms',I['scope'],H)
    N=64
    sys.path.insert(0,str(INTERVAL));import source_models as mod
    mod.audit_rust(I)
    model='RawNindPublicBayerRelease5_6_0'
    for n,(last,all1,b,e,amount) in enumerate(itertools.product((False,True),repeat=5)):
        if all1 and not last:continue
        amt=100 if amount else 0
        hist=[True]*N if all1 else [False]+[True]*(N-1) if last else [False]*N
        need(all(hist)==all1 and hist[-1]==last,'invalid witness sequence')
        # Independently evaluate the frozen symbolic recurrence on this concrete history,
        # not a fictitious new compiled source.
        src=I['evidence']['source'];r={'present':False,'enabled':e,'bypassed':b,'model':model,'amount_percent':amt};pre=r
        for a in hist:
            tr=src['paths'][atom(a)]
            r={k:(r[v[1]] if v[0]=='old' else v[1]) for k,v in tr.items()}
        want={'present':last,'enabled':e and all1,'bypassed':b and all1,'model':model,'amount_percent':amt}
        need(r==want,'source path replay')
        def value(h,channel):
            q=dict(r)
            if h=='amount-reset':q['amount_percent']=0
            if h=='preserve-enabled':q['enabled']=e
            if h=='preserve-bypass':q['bypassed']=b
            if h=='invert-present':q['present']=not q['present']
            if channel=='booleans':return [q['present'],q['bypassed'],q['enabled']]
            return q
        for ch,c in [('booleans',1),('whole-record',2)]:
            m['probes'].append(probe(f'{n:02d}-{ch}','effect-observation',c,{'pre':pre,'history':hist,'channel':ch},
                  'returned owned record only; no claim about external persistence. Whole record needs frame measurement.',
                  {h['id']:value(h['id'],ch) for h in H}))
    return m

def wave():
    ev=read(ARCH/'wave-guard-factors/evidence.json',WP)
    ver=next(h for h in ev['supported'] if h['revision']=='cf34e65de3b8ca73e1b163ba144320520d5403f5')
    fields=['threshold','attack','release'];domain=[(-32768,32767),(0,65535),(0,65535)]
    base_bounds=[tuple(ver['intervals'][f]) for f in fields]
    need(base_bounds==[(-6000,0),(1,200),(20,2000)] and ver['domain']==2**48,'Wave fixed typed source binding')
    H=[world('base',True,'frozen typed independent ranges')]
    variants={'base':base_bounds}
    for i,f in enumerate(fields):
        for end,e in enumerate(('lo','hi')):
            for delta in (-1,1):
                k=f'{f}:{e}:{delta:+d}';H.append(world(k,False,'controlled one endpoint +/-1'))
                alt=base_bounds.copy();t=list(alt[i]);t[end]+=delta;alt[i]=tuple(t)
                need(domain[i][0]<=t[0]<=t[1]<=domain[i][1],'out-of-typed-domain mutation')
                variants[k]=alt
    m=base('wave-single-endpoint-family',{'archive_sha256':WP,'revision':ver['revision'],'function_sha256':ver['function_sha256'],'typed_domains':domain,'intervals':base_bounds},H)
    # Every candidate-family response function is constant between consecutive
    # combined integer cut points; endpoints are lower and upper+1. Thus this
    # enumeration is complete for selecting probe *response profiles* in the
    # declared product domain, independent of full 2^48 enumeration.
    cuts=[]
    for i,(lo,hi) in enumerate(domain):
        q={lo,hi+1}
        for h in variants.values():
            q|={h[i][0],h[i][1]+1}
        z=sorted(q);cuts.append([(a,b-1) for a,b in zip(z,z[1:]) if a<=b-1])
    for i,boxes in enumerate(itertools.product(*cuts)):
        x=[b[0] for b in boxes]
        def val(h):return all(a<=v<=b for v,(a,b) in zip(x,variants[h]))
        m['probes'].append(probe(f'cutcell-{i:03d}','lower-counterexample',1,{'typed_point':dict(zip(fields,x)),'constant_cell':boxes},
            'one exact guard Boolean in fixed pure typed input domain; one-point result only; coverage family is stated hypothesis',
            {h:val(h) for h in variants}))
    m['scope']['probe_grid_cells']=len(m['probes']);m['scope']['represented_typed_inputs']=2**48
    m['scope']['candidate_bounds']=variants
    return m

def controls():
    out={}
    # Stability channel: positive version equality cannot distinguish a tear if
    # ABA or absent atomic version binding permits a same-token response.
    H=[world('stable',True,'declared unchanged cut'),world('may-tear',False,'controlled possible intervening transition')]
    m=base('stable-cut:weak-version-observation',{'scope':'controlled two-state observation grammar'},H)
    p=probe('read-version-pair','stable-cut',1,{'kind':'read both tokens'},'token equality has no no-ABA/atomic binding proof',{'stable':'same','may-tear':'different'})
    p['responses']['may-tear'].append('same');m['probes']=[p];out['stable-weak']=m
    m2=json.loads(json.dumps(m));m2['scope']['case']='stable-cut:qualified receipt';m2['probes'].append(probe('checked-stable-cut-contract','upper-coverage',3,{'kind':'definitive cut proof'},
         'requires actual proof establishing one immutable snapshot; hypothetical qualified proof oracle',{'stable':'certificate','may-tear':'violating-history'}))
    out['stable-qualified']=m2
    H=[world('covered',True,'claimed relation includes all admitted points'),world('hidden-row',False,'one uncovered declared region')]
    m=base('coverage:passing sample',{'scope':'controlled finite unknown cover'},H);m['probes']=[probe('sample-known-point','lower-counterexample',1,{},'known point is allowed in both worlds',{'covered':'pass','hidden-row':'pass'})]
    out['coverage-weak']=m
    m2=json.loads(json.dumps(m));m2['scope']['case']='coverage:checked inclusion';m2['probes'].append(probe('check-source-inclusion','upper-coverage',3,{},'definitive finite source inclusion check or concrete omission witness; hypothetical primitive',{'covered':'certificate','hidden-row':'missing-member'}));out['coverage-qualified']=m2
    H=[world('yes',True,'modeled effect occurred'),world('no',False,'modeled effect absent')]
    m=base('effect:unreliable response',{'scope':'controlled observable effect contract'},H);m['probes']=[one_unknown(probe('read-transport','effect-observation',1,{},'possibly unqualified response, no effect claim if unknown',{'yes':'effect','no':'no-effect'}))]
    out['effect-unknown']=m
    return out

def all_cases():
    d=data()
    return {'paint':paint_story(d['paint-preserve-and-serve']['interval'],'paint-preserve-and-serve'),
            'storybook':paint_story(d['storybook-joint-raw']['interval'],'storybook-joint-raw'),
            'rust':rust(d['rust-repeat-64']['interval']),'wave':wave(),**controls()}
