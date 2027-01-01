"""Fixed archive certificate for typed finite/cofinite preimages.
The old monitor is used strictly on old finite archive rows, never as a new
native bridge. No CLI registration or caller-supplied provider.
"""
import sys,json,hashlib,importlib.util
from .archive import Provider,providers,wire,pyint,codeunits,ascii_text,BOOL,TS,PY,TEXT,MAX,MIN,N,PINS,pinned,ROOT,load
from .core import assess,label,validate,union
if not __debug__ or sys.flags.optimize:
    raise ValueError("SYMBOLIC_PREIMAGE_OPTIMIZED_RUNTIME")
FORMAT="sbs.symbolic-preimage-archive-proof/1"
CONTRACT="TYPED_FINITE_CO_FINITE_ORDERED_PARTIAL_PREDICATE_V1"
REQ="experiments/symbolic-preimages/request.json"
PROOF="experiments/symbolic-preimages/receipts/proof.json"
# Existing *data-only* monitor; exact pin checked, no app imports or execution.
pinned('src/feedback/monitor.py')
spec=importlib.util.spec_from_file_location('frozen_sbs_monitor',ROOT/'src/feedback/monitor.py')
monitor=importlib.util.module_from_spec(spec);spec.loader.exec_module(monitor)

def lit(x):return ['lit',wire(x)]
def bol(x):return lit((BOOL,x))
def txt(x):return lit(ascii_text(x))
def rd(*x):return ['read',*x]
def eq(a,b):return ['eq',a,b]
def ne(a,b):return ['ne',a,b]
def And(*x):return ['and',*x]
def Not(x):return ['not',x]
def arr(*x):return ['array',*x]
def has(a,b):return ['contains',a,b]
def digest(x):return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()).hexdigest()
def canon(x):return json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=True)
def readset(p,r):return {'T':p.count(r.true),'F':p.count(r.false),'U':p.count(r.unknown)}
def classify_counts(p,e):
    r,by,st,v=assess(e,p);return {'counts':readset(p,r),'verdict':v,'support':len(r.true.support|r.false.support|r.unknown.support),'reachedAtomSupport':len(st['support']),'visited':st['visited'],'atoms':st['atoms']}

def generated(p,a):
    # All ordered pairs from a small independent atom basis plus diverse nested
    # formulas. This is grammar coverage evidence, not arbitrary DSL sampling.
    assert type(a) is list and len(a)==13 and len({canon(x) for x in a})==13
    for e in a:validate(e,p)
    n=len(a);xs=a+[Not(x) for x in a]+[And(x,y) for x in a for y in a]
    xs += [And(a[i],Not(a[(i+3)%n]),a[(2*i+1)%n]) for i in range(n)]
    xs += [Not(And(Not(a[i]),Not(a[(i+5)%n]))) for i in range(n)]
    seen={};
    for x in xs:seen.setdefault(canon(x),x)
    return list(seen.values())

def compare(p,basis):
    fs=generated(p,basis);oldrows=p.oldpoints;obs=[];visits=atoms=0;maxsupport=0;maxcells=0;labelCounts={'T':0,'F':0,'U':0};formulaResults=[]
    oldPointRefs=[r['pointRef'] for r in oldrows]
    for f in fs:
        # Formula is independently authored in the narrow typed fragment. Old
        # comparison is a projection ONLY onto old known source rows and valid
        # ASCII/JSON scalar observations. No bridge for enlarged arbitrary domain.
        legacy=p.legacy(f);monitor.validate(legacy)
        rr,by,stats,v=assess(f,p);visits+=stats['visited'];atoms+=stats['atoms']
        got=[];expected=[];keyset=set(p.keys)
        for row in oldrows:
            x=p.old_value(row['params'][p.param]);a=label(rr,x);got.append(a)
            value,reason=monitor.evaluate(legacy,{'params':row['params'],'outcome':row['outcome']})
            b='U' if value is None else 'T' if value else 'F';expected.append(b);labelCounts[b]+=1
            assert a==b,('OLD_POINT_DISAGREEMENT',p.language,f,row['pointRef'],a,b)
        support=rr.true.support|rr.false.support|rr.unknown.support
        maxsupport=max(maxsupport,len(support));maxcells=max(maxcells,len(keyset|stats['support'])+1)
        formulaResults.append({'formula':f,'formulaRef':digest(f),'oldLabels':got,'wideCounts':readset(p,rr),'verdict':v,'finalSupport':len(support),'reachedAtomSupport':len(stats['support']),'visits':stats['visited'],'atoms':stats['atoms']})
    return {'language':p.language,'sort':p.sort,'scopeRef':p.new['identity']['scopeRef'],'oldScopeRef':p.old['scopeRef'],'sourceRef':p.old['sourceRef'],
            'sourceCells':len(p.cells),'oldPoints':oldPointRefs,'formulaCount':len(fs),'finitePointComparisons':len(fs)*len(oldrows),'oldLabelCounts':labelCounts,
            'mismatches':0,'symbolicExpressionVisits':visits,'symbolicAtomicPreimages':atoms,'maxFinalSupport':maxsupport,'maxRefinementCellsIncludingSource':maxcells,
            'formulaResults':formulaResults,'authority':'EXPERIMENTAL_TYPED_IDEAL_PREDICATE_REFINEMENT_AND_OLD_FINITE_PROJECTION_ONLY'}

def controls(p):
    out={};a=rd('params',p.param);k=rd('outcome','kind');v=rd('outcome','value');m=rd('outcome','exception','message')
    def expect(name,e,counts,verdict):
        r=classify_counts(p,e);assert r['counts']==counts and r['verdict']==verdict,(name,r,counts,verdict);out[name]=r
    def rejects(name,e):
        try:assess(e,p)
        except (AssertionError,ValueError):out[name]={'rejected':True}
        else:raise AssertionError(('FALSE_ADMISSION',name))
    if p.sort==PY:
        P='unsupported LibRaw orientation: ';J=eq(k,txt('RAISE'));M=eq(m,txt(P+'7'));I=eq(m,txt(P+'07'))
        def c(t,f,u):return {'T':str(t),'F':str(f),'U':str(u)}
        expect('guard-then-message',And(J,M),c(1,N-1,0),'UNSAT_CONDITIONAL')
        expect('message-then-guard',And(M,J),c(1,N-5,4),'UNSAT_CONDITIONAL')
        expect('false-before-missing',And(bol(False),M),c(0,N,0),'SAT_CONDITIONAL')
        expect('missing-before-false',And(M,bol(False)),c(0,N-4,4),'UNKNOWN')
        expect('not-preserves-unknown',Not(M),c(N-5,1,4),'UNSAT_CONDITIONAL')
        expect('same-authorized-message-reads',eq(m,m),c(N-4,0,4),'UNSAT_CONDITIONAL')
        expect('eager-mismatch',eq(arr(lit(pyint(0)),m),arr(lit(pyint(1)),txt(P+'7'))),c(0,N-4,4),'UNKNOWN')
        expect('eager-different-shape',eq(arr(lit(pyint(0)),m),arr(lit(pyint(1)))),c(0,N-4,4),'UNKNOWN')
        expect('guarded-eager-shape',And(J,eq(arr(lit(pyint(0)),m),arr(lit(pyint(1))))),c(0,N,0),'SAT_CONDITIONAL')
        expect('eager-contains-known-first',has(arr(txt(P+'7'),m),txt(P+'7')),c(N-4,0,4),'UNSAT_CONDITIONAL')
        for s in ['07','-0','+7','９','9007199254740992','5']:
            x=eq(m,txt(P+s)) if s.isascii() else None
            if x is not None:
                expect('impossible-guarded-'+s,And(J,x),c(0,N,0),'SAT_CONDITIONAL')
                expect('impossible-unguarded-'+s,x,c(0,N-4,4),'UNKNOWN')
            else:rejects('non-ascii-text-fragment',eq(m,['lit',{'sort':TEXT,'value':P+s}]))
        for s in ['-0','+7','007','９','9007199254740992',False,7]:
            rejects('bad-decimal-'+repr(s),eq(a,['lit',{'sort':PY,'decimal':s}]))
        rejects('cross-wired-ts-literal',eq(a,lit((TS,(55,)))))
        expect('safe-int-min',eq(a,lit(pyint(MIN))),c(1,N-1,0),'UNSAT_CONDITIONAL')
        expect('safe-int-max',eq(a,lit(pyint(MAX))),c(1,N-1,0),'UNSAT_CONDITIONAL')
        # Mathematical atom rule with a single fixed argument, synthetic other
        # prefix only; not a new source template or source observation.
        from .core import ALL,EMPTY
        mp=('SYMBOLIC',('MSG',P));mq=('SYMBOLIC',('MSG',P+'x'))
        assert p.scalar_equality(mp,mq)==EMPTY and p.scalar_equality(mp,mp)==ALL
        out['same-argument-fixed-prefix-cancellation']={'passed':True,'syntheticTermRuleOnly':True}
    else:
        INF='COUNTABLY_INFINITE_ABSTRACT';z={'T':'0','F':INF,'U':'0'}
        lone=lit((TS,(0xd800,)));pair=lit((TS,(0xd83d,0xde00)))
        expect('surrogate-singleton',eq(a,lone),{'T':'1','F':INF,'U':'0'},'UNSAT_CONDITIONAL')
        expect('two-distinct-surrogates',Not(And(Not(eq(a,lone)),Not(eq(a,pair)))),{'T':'2','F':INF,'U':'0'},'UNSAT_CONDITIONAL')
        expect('return-true-excludes-surrogate',And(eq(v,bol(True)),eq(a,lone)),z,'SAT_CONDITIONAL')
        expect('arg-self-qualified',eq(a,a),{'T':INF,'F':'0','U':'0'},'UNSAT_CONDITIONAL')
        expect('absent-self-unknown',eq(m,m),{'T':'0','F':'0','U':INF},'UNKNOWN')
        expect('typed-scalar-not-array',has(a,lone),{'T':'0','F':'0','U':INF},'UNKNOWN')
        cross=eq(a,txt('move'))
        expect('type-comparator-gap',cross,{'T':'0','F':'0','U':INF},'UNKNOWN')
        expect('gap-behind-false',And(bol(False),cross),z,'SAT_CONDITIONAL')
        expect('gap-before-false',And(cross,bol(False)),{'T':'0','F':'0','U':INF},'UNKNOWN')
        try:p.legacy(cross)
        except AssertionError:out['no-legacy-cross-sort-comparator']={'rejected':True}
        else:raise AssertionError('FALSE_CROSS_SORT_BRIDGE')
        for i,u in enumerate([[True],[65536],[-1],[0.0],None]):rejects('bad-unit-'+str(i),eq(a,['lit',{'sort':TS,'units':u}]))
        rejects('cross-wired-py-literal',eq(a,lit(pyint(7))))
        rejects('raw-null-not-typed-literal',eq(a,['lit',None]))
        rejects('boxed-string-not-primitive-wire',eq(a,['lit',{'sort':TS,'units':[109,111,118,101],'boxed':True}]))
        try:p.legacy(eq(a,lone))
        except AssertionError:out['no-legacy-surrogate-bridge']={'rejected':True}
        else:raise AssertionError('FALSE_BRIDGE_AUTHORITY')
    # An invalid observation scope or unsupported term is checked independently
    # before symbolic evaluation (including beneath false).
    rejects('forged-read-scope',And(bol(False),eq(rd('afterPrefix','x'),bol(False))))
    rejects('unsupported-formula-op',And(bol(False),['magic',bol(True)]))
    return out

def open_controls():
    p=load('experiments/python-qualification/receipts/proof.json');ts=load('experiments/typescript-qualification/receipts/proof.json')
    out=[]
    for source,case in [(p,'shadow-matrix-unsupported'),(ts,'paint-mixed-carrier'),(ts,'paint-dom-unsupported')]:
        r=next(x['relation'] for x in source['relations'] if x['id']==case)
        unknown=[x for x in r['rows'] if x['status']=='UNKNOWN'];assert unknown and all(x['Rminus']==[] and x['Rplus']['kind']=='OPEN' and x['exit'] is None and x['outcome'] is None for x in unknown)
        assert r['actualRuntime']=='UNKNOWN' and r['scopeRef'] not in ("30d009e6df2aa8e786083421d3a27c5c8c2f7f79f05ab281337e2df06e082327","7f74d5ab12ada62d8d314fbd4d592b95a4ff9ef67e22277adc902863674c54ba")
        # A genuinely OPEN archived source case cannot be paired with the
        # unrelated closed widened source certificate, even though the source
        # file hash is shared. Prove rejection at the receipt/scope ingress.
        args=('Python','experiments/safe-int/receipts/proof.json','experiments/python-qualification/receipts/proof.json',case,'30d009e6df2aa8e786083421d3a27c5c8c2f7f79f05ab281337e2df06e082327',PY) if source is p else ('TypeScript','experiments/erased-string/receipts/proof.json','experiments/typescript-qualification/receipts/proof.json',case,'7f74d5ab12ada62d8d314fbd4d592b95a4ff9ef67e22277adc902863674c54ba',TS)
        try:Provider(*args)
        except AssertionError:pass
        else:raise AssertionError('OPEN_SCOPE_PROMOTED')
        out.append({'case':case,'scopeRef':r['scopeRef'],'openRows':len(unknown),'constantFalseUniversalByClosureRule':'UNKNOWN','promotedRows':0,'inheritedAbstractScope':False,'wrongScopeIngressRejected':True})
    return out

def bounded(path,limit):
    f=ROOT/path
    if not f.is_file() or f.stat().st_size>limit:raise ValueError('SYMBOLIC_PREIMAGE_FILE_LIMIT')
    with f.open('rb') as stream:b=stream.read(limit+1)
    if not 0<len(b)<=limit:raise ValueError('SYMBOLIC_PREIMAGE_FILE_LIMIT')
    return b

def tools():
    return {p:hashlib.sha256(bounded(p,131072)).hexdigest() for p in
            ('src/symbolic_preimages/__init__.py','src/symbolic_preimages/core.py',
             'src/symbolic_preimages/archive.py','src/symbolic_preimages/certificate.py')}

def parse(raw):
    def unique(pairs):
        out={}
        for k,v in pairs:
            if k in out:raise ValueError('SYMBOLIC_PREIMAGE_DUPLICATE_FIELD')
            out[k]=v
        return out
    def reject(_):raise ValueError('SYMBOLIC_PREIMAGE_NON_INTEGER_NUMBER')
    return json.loads(raw,object_pairs_hook=unique,parse_float=reject,parse_constant=reject)

def request(ps):
    b=bounded(REQ,131072);r=parse(b)
    if set(r)!={'format','monitorContract','goal','clock','observation','generation','cases'} or not (
        r['format']=='sbs.symbolic-preimage-archive-request/1' and r['monitorContract']==CONTRACT and
        r['goal']=='ALL_DECLARED_IDEAL_SINGLE_CALL_COMPLETIONS' and r['clock']=='SERIAL_FUNCTION_CALL_COMPLETION' and
        r['observation']=='MATHEMATICAL_QUALIFIED_PARAMS_AND_COMPLETE_EXIT' and
        r['generation']=='BASIS_AND_NOT_ORDERED_PAIRS_NESTED_V1' and type(r['cases']) is list and len(r['cases'])==len(ps)):
        raise ValueError('SYMBOLIC_PREIMAGE_REQUEST_SCOPE')
    for c,p in zip(r['cases'],ps):
        if set(c)!={'language','sourceRef','scopeRef','oldScopeRef','basis'} or not (
            c['language']==p.language and c['sourceRef']==p.old['sourceRef'] and c['scopeRef']==p.new['identity']['scopeRef'] and
            c['oldScopeRef']==p.old['scopeRef']):raise ValueError('SYMBOLIC_PREIMAGE_REQUEST_IDENTITY')
    return b,r

def issue():
    t=tools();ps=providers();raw,r=request(ps)
    out={'format':FORMAT,'requestRef':digest(r),'requestSHA':hashlib.sha256(raw).hexdigest(),
         'monitorContract':CONTRACT,'goal':r['goal'],'clock':r['clock'],'observation':r['observation'],
         'sourcePins':PINS,'tools':t,'sourceQualificationReplayedInThisCheck':False,'comparisons':[compare(p,c['basis']) for p,c in zip(ps,r['cases'])],
         'controls':{p.language:controls(p) for p in ps},'openScopeControls':open_controls(),
         'actualRuntime':'UNKNOWN','mayPromoteLive':False,'newActualSourceRows':0,'nativeMonitorBridge':'NOT_QUALIFIED',
         'unknownDiagnostics':'AGGREGATED_U_NO_FULL_PER_READ_OCCURRENCE_OR_REASON_LEDGER',
         'scopeAuthority':'FIXED_ARCHIVE_CONDITIONAL_MATHEMATICAL_EXPERIMENT_ONLY'}
    for path in PINS:pinned(path)
    if tools()!=t or bounded(REQ,131072)!=raw:raise ValueError('SYMBOLIC_PREIMAGE_TOOL_OR_REQUEST_DRIFT')
    return {**out,'seal':digest(out)}

def check(candidate):
    if type(candidate) is not dict or candidate.get('format')!=FORMAT or candidate.get('actualRuntime')!='UNKNOWN' or candidate.get('mayPromoteLive') is not False or candidate.get('sourcePins')!=PINS or candidate.get('tools')!=tools():
        raise ValueError('SYMBOLIC_PREIMAGE_SCOPE_OR_PINS')
    if candidate.get('seal')!=digest({k:v for k,v in candidate.items() if k!='seal'}):
        raise ValueError('SYMBOLIC_PREIMAGE_SEAL')
    expected=issue()
    if canon(candidate)!=canon(expected):raise ValueError('SYMBOLIC_PREIMAGE_REPLAY')
    return _summary(expected)

def _summary(p):
    keys=('language','sourceRef','scopeRef','oldScopeRef','formulaCount','finitePointComparisons','oldLabelCounts','mismatches','symbolicExpressionVisits','symbolicAtomicPreimages','maxRefinementCellsIncludingSource')
    return {'checked':True,'seal':p['seal'],'comparisons':[{k:c[k] for k in keys} for c in p['comparisons']],
            'controls':{k:len(v) for k,v in p['controls'].items()},'openScopeControls':len(p['openScopeControls']),
            'unknownDiagnostics':p['unknownDiagnostics'],'nativeMonitorBridge':p['nativeMonitorBridge'],
            'sourceQualificationReplayedInThisCheck':p['sourceQualificationReplayedInThisCheck'],
            'actualRuntime':'UNKNOWN','mayPromoteLive':False,'newActualSourceRows':0}

def check_archive():return check(parse(bounded(PROOF,1_048_576)))
