"""Archive-only goal readout from mechanically derived Stage80 generated effects.
No current source verifier, caller/app/runtime or legacy Wave value formulas.
"""
from collections import Counter,defaultdict
from dataclasses import dataclass
from pathlib import Path
import subprocess,json
from ...feedback.runtime import ROOT,canonical,digest,sha
from ...feedback.monitor import evaluate
from ...obligation.machine import need
from .. import raw_wave_pair as source,wave_chain_roster as native
from . import core,certificate as old,joint_atoms as atoms,generated_terms as gt

FORMAT='sbs.wave-generated-archived-goal-request/1'
PROOF='sbs.wave-generated-archived-goal-proof/1'
AUTHORITY='FIXED_ARCHIVED_PARENT_AND_REPLAYED_GENERATED_THEOREM_NOT_CURRENT_SOURCE'
same=gt.same
BASE='GENERATED_SCALAR'
JOINT=atoms.JOINT
MEMBER=atoms.MEMBER
PARENT='experiments/raii-release/receipts/proof.json'
G='experiments/wave-primitive-effect/receipts/proof.json'
CHECK='experiments/wave-primitive-effect/receipts/check.json'
CLI='scripts/wave_primitive_effect.mjs'
PARENT_SHA='707f67fb2e8bacb1cbfa82e57168480ee7609754f2fb84ec92500cb8690fc2c1'
G_SHA='2b5c4d2efacce7ba17bce762a45f5af946d5b07f1becd0b788faa407ef012d3e'
G_SEAL='2162464375706c5d7e144f850e90c944e2a17874df0afaaaf39c6373b208f727'
CHECK_SHA='bbb17684c7eac55f7c4da452364a55b18c645350124ddc8ce19930d28c140000'
LIMIT=16_777_216
REQUEST_LIMIT=262_144
# Old reviewed owner/checker dependencies remain immutable. Filled with
# exact byte values from existing verified Stage76/79/80 owners.
FIXED={
 PARENT:PARENT_SHA,G:G_SHA,CHECK:CHECK_SHA,
 'experiments/raii-release/request.json':'56ecc15a7744d712919336635f9df2146626cba5a189ea63cd0a04918b8f8d79',
 'experiments/state-erasure/archive/original.hpp':source.SOURCE_SHA,
 'experiments/raii-release/archive/playback_session_handoff_test.cpp.txt':source.TEST_SHA,
 'src/assessment/__init__.py':'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
 'src/assessment/raw_wave_pair.py':'165d2cae4e304d9a11a377223818c912b0e8216ef4815b857f71235abed90ecb',
 'src/assessment/wave_chain_roster.py':'6466e42178b14d2baaee5f7dcb19f11ced73dd6c7dc207783cffd5376582a638',
 'src/assessment/wave_goal_projection/__init__.py':'ea94bbe8e4f4d1815049ad313072cf5130ff133ccbddb17f1fdcbc9919879a5c',
 'src/assessment/wave_goal_projection/core.py':'1aa1e08adc68aa5bd1dc68252c35cca809a6220c3ab49ea8da6788b8a76f94cc',
 'src/assessment/wave_goal_projection/certificate.py':'7409b774dab12b8ccc27eb5164bde6d6263fbd673ec54524aeab49bd0b3e8d8d',
 'src/assessment/wave_goal_projection/refinement.py':'161929cda1ea1d8e5f12d329d9384bebdaf8bf696e50b8066519cf080dd56a8d',
 'src/assessment/wave_goal_projection/joint_atoms.py':'f77320d4a8aa14268aa9726d86a2634c6e34a0926f0e40148c640c3ed90576c0',
 'src/feedback/__init__.py':'059215aa1c61d232425e9ccd4b34b5640a523320d45d04cccf49a6d67b1db5f1',
 'src/feedback/runtime.py':'6ebf85f70c3b16df2cd40b2a7059ba7c05a412b85ea19e7a4a03efc00a9a4d27',
 'src/feedback/monitor.py':'ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4',
 'src/obligation/__init__.py':'b036ab0626eb719c1fcf3da342bfe59a5ef1aca7779c399f103d74f7f95ca1d8',
 'src/obligation/machine.py':'509cb547ca5281ca3bda3315533ccd0f3929f9365d9c0ca85541ab1092a855e8',
 'scripts/evaluate.py':'aae729bb933b4723fb1a361092d8c99d68798624869c17a640fe7d630cbd0727',
 'experiments/observation-certificates/python-vertical-slice/theory/pins.py':'2e077edcbf8d9f2302e3fd37b42ab627edd121bad3a90d115836135722be3372',
 'experiments/observation-certificates/python-vertical-slice/theory/registry.py':'a01f0362c9982648b9cdef99b13090606eab0af6f7d42c87f8ebb2404cdde741',
 'src/assessment/providers/CPP_CURRENT_WAVE_SERIAL_PAIR.json':'2e3cea48398a12cee889157df73349b946e70835a4f1662396626930c413b56e',
 'scripts/wave_primitive_effect.mjs':'8f4e484a9c81332cd40957ba429709786e4cf0972b341dfaa339ba215ecd9a59',
 'src/primitive_effect/tape.mjs':'2bb23451f9549bd8fd75f70f068c9448f6eb2eb33c1e2b74608306d3559bfec7',
 'src/primitive_effect/wave.mjs':'1278cfb93e9e80734900a2e3e0b661f782aa3859c0f3627e4871b00bdb6abbd9',
}
OWN=('src/assessment/wave_goal_projection/generated.py','src/assessment/wave_goal_projection/generated_terms.py',
     'scripts/wave_generated_readout.py')

def bounded(p,limit,allow_empty=False):
    p=Path(p);need(p.is_file() and not p.is_symlink() and (0 if allow_empty else 1)<=p.stat().st_size<=limit,'GENERATED_INPUT_BOUND')
    with p.open('rb') as f:b=f.read(limit+1)
    need((0 if allow_empty else 1)<=len(b)<=limit,'GENERATED_INPUT_BOUND');return b

def fixed(p):
    f=ROOT/p
    need(not any(x.is_symlink() for x in (f,*f.parents) if x.is_relative_to(ROOT)),'GENERATED_FIXED_PATH')
    b=bounded(f,LIMIT,allow_empty=True);need(sha(b)==FIXED[p],'GENERATED_FIXED_DRIFT');return b

def tools():
    for p in FIXED:fixed(p)
    return {**FIXED,**{p:sha(bounded(ROOT/p,131072)) for p in OWN}}

def load_doc(path,limit):
    need(path!='-','GENERATED_INPUT_FILE_REQUIRED');raw=bounded(path,limit)
    doc=source._decode(raw)
    need(bounded(path,limit)==raw,'GENERATED_INPUT_DRIFT');return raw,doc

def request_shape(req):
    need(type(req)is dict and set(req)=={'format','sourceAuthority','parentReceiptSHA','generatedReceiptSHA',
         'qualificationRequest','evidenceMode','requirements'} and req['format']==FORMAT
         and req['sourceAuthority']==AUTHORITY and req['parentReceiptSHA']==PARENT_SHA and req['generatedReceiptSHA']==G_SHA
         and type(req['qualificationRequest'])is dict and req['evidenceMode'] in ('FULL','WEIGHTED')
         and type(req['requirements'])is list and 1<=len(req['requirements'])<=16,'GENERATED_REQUEST')
    ids=set();refs=set()
    for goal in req['requirements']:
        need(type(goal)is dict and set(goal)=={'id','projection','requirement'}
             and type(goal['id'])is str and 0<len(goal['id'])<=128 and goal['id'] not in ids
             and goal['projection'] in (BASE,JOINT,MEMBER),'GENERATED_GOAL')
        r=native.requirement(goal['requirement']);ref=digest({'projection':goal['projection'],'requirement':r})
        need(ref not in refs,'GENERATED_DUPLICATE_GOAL');ids.add(goal['id']);refs.add(ref)
    return req

@dataclass
class Archive:
    parent:dict
    relation:dict
    G:dict
    check:dict
    pins:dict
    q:dict

def replay_archive():
    pins=tools();raw=fixed(PARENT);genraw=fixed(G)
    p=source._decode(raw);g=source._decode(genraw);q=source._decode(fixed('experiments/raii-release/request.json'))
    # Existing source pure binding of previously qualified frozen parent and
    # archived exact source bytes; never source.check_qualification/native_call
    # or current workspace access.
    r=source.bind(q,p);source.source_request(q,(fixed('experiments/state-erasure/archive/original.hpp'),
                                               fixed('experiments/raii-release/archive/playback_session_handoff_test.cpp.txt')))
    need(g['seal']==G_SEAL==digest({k:v for k,v in g.items() if k!='seal'}) and g['actualRuntime']=='UNKNOWN'
         and g['mayPromoteLive'] is False and g['qualifications']['newSourceQualificationIssued'] is False
         and g['qualifications']['actualRminus']==[] and g['qualifications']['actualRplus']=={'kind':'OPEN','carrierClosed':False},
         'GENERATED_THEOREM_SCOPE')
    # A fresh exact replay of the existing Stage80 offline mathematical proof,
    # independent of the new goal and never an existing current source check.
    run=subprocess.run(['node','--max-old-space-size=128',str(ROOT/CLI),'--check',str(ROOT/G)],
                       cwd=ROOT,capture_output=True,check=False,timeout=20)
    expected=fixed(CHECK)
    need(run.returncode==0 and 0<len(run.stdout)<=65536 and run.stdout==expected,'GENERATED_ARCHIVE_REPLAY')
    c=source._decode(run.stdout)
    need(c['checked'] is True and c['seal']==g['seal'] and c['conditionalSourceScope']==r['scopeRef']
         and c['scalarProjectionEqual'] is True and c['qualifiedPairs']==352 and c['sourceEvents']==2216
         and c['unofferedOpen']==152 and c['newSourceQualificationIssued'] is False and c['currentSourceVerifierInvocations']==0
         and c['actualRuntime']=='UNKNOWN' and c['mayPromoteLive'] is False,'GENERATED_ARCHIVE_CHECK')
    need(pins==tools() and fixed(PARENT)==raw and fixed(G)==genraw,'GENERATED_ARCHIVE_DRIFT')
    return Archive(p,r,g,c,pins,q)

@dataclass
class Basis:
    cert:core.Certified
    paths:list
    env:dict
    role_terms:dict
    chosen:dict
    G:dict
    identity:dict

def basis(arc):
    r,g=arc.relation,arc.G;der=g['derivation'];ctx=der['context'];gp=g['parent'];p=arc.parent
    need(r is p['relation'] and p['seal']==source.QUALIFICATION_SEAL==digest({k:v for k,v in p.items() if k!='seal'})
         and g['seal']==G_SEAL==digest({k:v for k,v in g.items() if k!='seal'})
         and arc.check['checked'] is True and arc.check['seal']==G_SEAL,'GENERATED_INTERNAL_REPLAY_BINDING')
    identity={k:r[k] for k in ('sourceRef','scopeRef','semanticRef','qualificationRef','ownerRef','epochRef','joinRef')}
    need(gp['receiptSHA']==PARENT_SHA and gp['seal']==p['seal'] and all(gp[k]==r[k] for k in ('scopeRef','qualificationRef','semanticRef'))
         and ctx['parentScopeRef']==r['scopeRef'] and ctx['parentQualificationRef']==r['qualificationRef']
         and ctx['sourceRef']==r['sourceRef'] and ctx['ownerRef']==r['ownerRef'] and ctx['epochRef']==r['epochRef']
         and ctx['framePremises']==r['scope']['assumptions']
         and ctx['authority']=='CONDITIONAL_COMPLETE_NORMAL_RESPONSE_AND_FULL_PROJECTED_FRAME'
         and ctx['serialNoInterference'] is True and ctx['completeProjectedFrame'] is True and ctx['standardResponses'] is True
         and ctx['lifetimeAliasRetained'] is True and gp['fixtureCallerAST']=='ABSENT' and gp['typedFrontendRef']==digest(p['frontend'])
         and gp['callerTextContractRef']==digest(p['caller']) and der['catalogueRef']==digest(der['catalogue'])
         and der['termVersion']=='WAVE_ORDERED_SYMBOLIC_TERMS_V1'
         and der['roleMapVersion']=='WAVE_CONDITIONAL_PAIR_SYMBOLIC_ROLE_MAP_V1'
         and ctx['locations']['readerCount']['locationRef']==r['locations']['readers']
         and ctx['locations']['retiredVector']['locationRef']==r['locations']['retired']
         and ctx['locations']['slots']['perSelectedSlotRefs']==r['locations']['slots'],'GENERATED_SAME_SOURCE_SCOPE')
    paths=der['composed'];tapes={x['branch']:x['tape'] for x in der['collectPaths']}
    need(len(paths)==2 and len(tapes)==2 and set(tapes)=={x['branch'] for x in paths},'GENERATED_PATH_COVER')
    for path in paths:
        support=path['proofSupport'];need(support['parentScopeRef']==r['scopeRef'] and support['parentQualificationRef']==r['qualificationRef']
             and support['primitiveCatalogueRef']==der['catalogueRef'] and support['contextRef']==digest(ctx)
             and support['guardTapeRef']==digest(tapes[path['branch']]) and support['resetTapeRef']==digest(der['resetTape'])
             and support['responseCoverage']=='EXACT_SYMBOLIC_IN_EXISTING_CONDITIONAL_PARENT_SCOPE_NOT_NEW_SOURCE_QUALIFICATION'
             and path['roleMap']['VBefore']==['orderedInput','retired']
             and path['roleMap']['VMiddle']==path['roleMap']['VBefore']
             and path['roleMap']['VFinal'] in (['orderedInput','retired'],['orderedEmpty'])
             and path['roleMap']['methodClock']==['lit',path['methodClock']],'GENERATED_ROLE_PROVENANCE')
    states,points=native._ports(r)
    # Independent carrier facts; this is complete source admission/roster
    # validation, *not* the selective goal monitor or a hidden array oracle.
    sf={}
    for s,row in states.items():
        x=row['state'];n=x['readers'];slots=x['slots'];V=x['retired']
        need(type(n)is int and n in (0,1,2) and type(slots)is list and len(slots)==2
             and all(type(z)is str and z in ('X','N','A','B') for z in slots)
             and type(V)is list and all(type(z)is str and z in ('A','B') for z in V)
             and n==sum(z!='X' for z in slots),'GENERATED_CARRIER_FACTS')
        sf[s]=(n,bool(V),tuple(z!='X' for z in slots))
    keys={};cells=defaultdict(list);env={};rt={};chosen={}
    matches={x['parentPointRef']:x for x in g['comparison']['matchedRowRefs']}
    need(len(matches)==len(g['comparison']['matchedRowRefs'])==352 and
         g['comparison']['completeOriginalPointCatalogue']==504 and g['comparison']['unofferedOriginalOpen']==152,
         'GENERATED_SOURCE_POINT_MAP')
    used=set()
    typed=None
    for key,(a,chain) in points.items():
        s,i=key;n,b,slots=sf[s];e=slots[i];o=n==1;k=(o,b,e,i);f=gt.facts(k)
        need(f['n']==n and a['offer']['offered'] is e and (chain is not None)==e and
             a['oldStateIndex']==states[s]['oldStateIndex'],'GENERATED_OFFER')
        if chain is not None:
            ar,co,j=(chain[x] for x in ('release','collect','bridge'))
            t={'kind':co['outcome']['kind'],'type':co['outcome']['type'],
               'releaseKind':ar['outcome']['kind'],'releaseType':ar['outcome']['type'],'releaseMarker':ar['outcome']['oldFixtureMarker']}
            need(t=={'kind':'RETURN','type':'bool','releaseKind':'VOID_COMPLETION','releaseType':'void','releaseMarker':None}
                 and type(co['outcome']['value'])is bool and j['completedClock']==2,'GENERATED_TYPED_OUTCOME')
            if typed is None:typed=t
            need(same(t,typed),'GENERATED_TYPED_ROLES')
        if k not in env:
            pth=gt.choose(paths,f);terms=gt.role_terms(paths,pth,typed if pth else None)
            chosen[k]=pth;rt[k]=terms;env[k]={n:gt.read(t,f) for n,t in terms.items()}
        v=env[k]
        need(v['n']==n and v['b'] is b and v['i']==i,'GENERATED_BEFORE_ROLE')
        if chain is not None:
            ar,co,j=(chain[x] for x in ('release','collect','bridge'));m=matches.pop(a['pointRef'],None)
            need(m is not None and chosen[k]['branch']==m['symbolicBranch'] and m['beforeStateRef']==s
                 and m['middleStateRef']==ar['afterStateRef'] and m['finalStateRef']==co['afterStateRef']
                 and m['parentJointRelationRef']==chain['jointRelationRef']
                 and m['sourceJournalRef']==digest([*ar['journal'],*co['journal']])
                 and ar['afterStateRef']==co['stateRef']==j['intermediateStateRef']
                 and ar['ownerRef']==co['ownerRef']==j['ownerRef']==r['ownerRef']
                 and ar['epochRef']==co['epochRef']==j['epochRef']==r['epochRef'],'GENERATED_SAME_WORLD_POINT')
            # Cross-check scalar roles against old proved source rows in
            # authority layer, no requirement evaluated on a concrete array.
            mid=states[ar['afterStateRef']]['state'];fin=states[co['afterStateRef']]['state']
            need(v['m']==mid['readers']==fin['readers'] and v['b'] is bool(mid['retired'])
                 and v['finalB'] is bool(fin['retired']) and type(v['ret']) is bool and v['ret'] is co['outcome']['value']
                 and type(v['clear']) is int and v['clear']==sum(x.get('operation')=='vector clear' for x in co['journal'])
                 and type(v['clock']) is int and v['clock']==m['completedClock']==j['completedClock'],'GENERATED_ROLE_COMPARISON')
            used.add(a['pointRef'])
        else:
            need(chosen[k] is None and set(v)=={'n','b','i'} and a['pointRef'] not in used and
                 a['completedClock'] is None and a['Rminus']==[] and a['Rplus']=={'kind':'OPEN','carrierClosed':False},
                 'GENERATED_OPEN_NO_TARGET_ROLES')
        keys[key]=k;cells[k].append(key)
    need(not matches and len(used)==352 and len(cells)==16 and sum(map(len,cells.values()))==504
         and len({k[:3] for k in cells})==8,'GENERATED_BASE_CARRIER')
    member_rows=[{'key':list(k),'weight':len(ks),'pointRefs':[points[x][0]['pointRef'] for x in ks],
                  'sourceBranch':None if chosen[k] is None else chosen[k]['branch']} for k,ks in sorted(cells.items())]
    need(len({r for m in member_rows for r in m['pointRefs']})==504,'GENERATED_DISJOINT_CARRIER')
    body={'format':'sbs.generated-archive-carrier/1',**identity,'relationRef':digest(r),
          'generatedProofSHA':G_SHA,'generatedSeal':g['seal'],'roleMapVersion':der['roleMapVersion'],
          'primitiveCatalogueRef':der['catalogueRef'],'sourceAuthority':AUTHORITY,'keys':['o','b','e','slot'],
          'memberRows':member_rows,'points':504,'states':252,'offered':352,'open':152,
          'sourceCarrierAlphabetValidatedPerState':True,'sourceCarrierTypedFrameChecked':True,'currentSourceRechecked':False,
          'generatedRoleCells':[{'key':list(k),'terms':v,'typedValues':env[k]} for k,v in sorted(rt.items())],
          'actualRuntime':'UNKNOWN','newActualRows':0,'repeatedSeam':'OPEN'}
    cert=core.Certified(states,points,keys,dict(cells),{**body,'seal':digest(body)})
    return Basis(cert,paths,env,rt,chosen,g,identity)


def groups(keys,compiled,env,phase):
    trans,deps,reads=compiled;classes=defaultdict(list)
    for k in keys:
        need(all(d in env[k] for d in deps),'GENERATED_PHASE_READ')
        classes[canonical([env[k][d] for d in deps])].append(k)
    values={};audit=[]
    for ks in classes.values():
        arg={d:env[ks[0]][d] for d in deps};ret=evaluate(trans,{'params':arg})
        for k in ks:values[k]=ret
        audit.append({'arguments':arg,'cellKeys':[list(k) for k in ks],'value':ret[0],'reason':ret[1]})
    return values,{'phase':phase,'qualifiedReads':reads,'projectedScalars':list(deps),'rewrittenMonitor':trans,
                   'inputCells':len(keys),'argumentClasses':audit,'monitorCalls':len(audit),
                   'monitorAuthority':'REUSE_EXISTING_NATIVE_ORDERED_THREE_VALUED_MONITOR'}

def residuals(base,keys,compiled,values,phase):
    trans,deps,_=compiled;paths=defaultdict(list)
    for k in keys:
        branch='BEFORE' if phase=='where' else base.chosen[k]['branch']
        paths[branch].append(k)
    rows=[]
    for branch,ks in paths.items():
        common=gt.common_facts(ks);terms=base.role_terms[ks[0]]
        need(all(all(same(base.role_terms[k][d],terms[d]) for d in deps) for k in ks),'GENERATED_BRANCH_ROLE_AGREEMENT')
        constants={};remaining=[]
        for d in deps:
            t=terms[d];ok,v=gt.partial_read(t,common)
            if ok:
                need(all(type(v) is type(base.env[k][d]) and same(v,base.env[k][d]) for k in ks),
                     'GENERATED_RESIDUAL_CONSTANT');constants[d]=v
            else:remaining.append(d)
        def rewrite(e):
            if e[0]=='read':return ['lit',constants[e[2]]] if e[1]=='params' and e[2] in constants else e
            if e[0]=='lit':return e
            return [e[0],*(rewrite(x) for x in e[1:])]
        expr=rewrite(trans);value_reason=None
        if not remaining:
            v=evaluate(expr,{'params':{}})
            need(all(values[k]==v for k in ks),'GENERATED_RESIDUAL_DIAGNOSTIC_AGREEMENT')
            value_reason={'value':v[0],'reason':v[1]}
        supp=set().union(*(gt.read_support(terms[d]) for d in remaining))-set(common)
        rows.append({'branch':branch,'enteredCells':[list(k) for k in ks],'commonCertifiedCellFacts':common,
                     'roleTermBindings':{d:terms[d] for d in deps},'qualifiedConstantSubstitutions':constants,
                     'residualNativeMonitor':expr,'residualRoles':remaining,'remainingSufficientValueFacts':sorted(supp),
                     'constantValueAndDiagnostic':value_reason})
    all_constant=bool(rows) and all(x['constantValueAndDiagnostic'] is not None and
                      same(x['constantValueAndDiagnostic'],rows[0]['constantValueAndDiagnostic']) for x in rows)
    return {'phase':phase,'scope':'ENTERED_PHASE_BRANCH_LOCAL_SUFFICIENT_READ_SUPPORT_NOT_GLOBAL_MINIMUM',
            'rows':rows,'allEnteredBranchesSameConstant':rows[0]['constantValueAndDiagnostic'] if all_constant else None,
            'sourceGuardResponseFrameEvidenceStillRequired':True,'syntacticOperandAdmission':'EXISTING_CONSERVATIVE_MONITOR_SYNTAX'}

def classify(req,cert,env,where,wa,forbidden,fa):
    labels={};counts=Counter();goal=req['goal']
    for k,ks in cert.cells.items():
        if k not in where or where[k][0] is False:label=('NOT_SELECTED',None,None,None)
        elif where[k][0] is None:label=('UNKNOWN_SELECTION',where[k][1],None,None)
        elif not k[2]:
            c={native.ADMITTED:'OUTSIDE_ENTERED_DOMAIN',native.CONTINUE:'OUTSIDE_ENTERED_DOMAIN',
               native.REQUIRED:'MISSING_REQUIRED_OFFER',native.ATTEMPTS:'OPEN_SOURCE'}[goal]
            label=(c,'verified declared fixture guard is false; underlying reset/throw behavior remains OPEN',None,None)
        elif goal==native.CONTINUE:
            # Parent completion and successful-return filter derived solely
            # from G roles; no new source seam, no terminal predicate.
            ret=env[k]['ret'];clock=env[k]['clock'];need(type(ret)is bool and type(clock)is int,'GENERATED_PREFIX_ROLE')
            label=('OPEN_CONTINUATION','collect-exit to fresh collect-entry seam not qualified',None,clock) if ret else ('OUTSIDE_SUCCESS_FILTER',None,None,clock)
        else:
            val,reason=forbidden[k];clock=env[k]['clock'];need(type(clock)is int,'GENERATED_TARGET_CLOCK')
            label=('UNKNOWN_OBSERVATION' if val is None else 'BAD' if val else 'PASS',reason,clock,None)
        labels[k]=label;counts[label[0]]+=len(ks)
    need(sum(counts.values())==504,'GENERATED_WEIGHT_COVER')
    return labels,{'format':'sbs.generated-archive-readout/1','carrierCertificateRef':cert.certificate['seal'],
                   'requirementRef':digest(req),'selector':wa,'forbidden':fa,'weightedCounts':dict(counts),
                   'classifications':[{'key':list(k),'result':list(v),'weight':len(cert.cells[k])} for k,v in sorted(labels.items())],
                   'route':'STAGE80_GENERATED_ARCHIVE_ROLE_TERMS','actualRuntime':'UNKNOWN','newActualRows':0,'repeatedSeam':'OPEN'}

def calculate(req,base,mode):
    native.requirement(req);cert=base.cert;keys=[k for k in cert.cells if k[3] in req['slots']]
    wc=core.compile_monitor(req['where'],'where');where,wa=groups(keys,wc,base.env,'where')
    wa['generatedResiduals']=residuals(base,keys,wc,where,'where')
    entered=[k for k in keys if where[k][0] is True and k[2] and req['goal']!=native.CONTINUE]
    if not entered:
        fa={'phase':'forbidden','notEvaluated':'NO_ENTERED_TARGET_COMPLETION','inputCells':0,'monitorCalls':0}
        if req['goal']==native.CONTINUE:
            fa['parentPrefixFilter']=[{'cellKey':list(k),'generatedReturn':base.env[k]['ret'],
                'knownPrefixMethodClock':base.env[k]['clock'],'requestedTargetCompletedClock':None,'seam':'OPEN'}
                for k in keys if where[k][0] is True and k[2]]
        labels,audit=classify(req,cert,base.env,where,wa,{},fa);return cert,labels,audit,None
    if mode==BASE:
        fc=core.compile_monitor(req['forbidden'],'forbidden');forbidden,fa=groups(entered,fc,base.env,'forbidden')
        fa['generatedResiduals']=residuals(base,entered,fc,forbidden,'forbidden')
        labels,audit=classify(req,cert,base.env,where,wa,forbidden,fa);return cert,labels,audit,None
    return ordered_atom(req,base,mode,where,wa,entered)


def ordered_atom(req,base,mode,where,wa,entered):
    atom=atoms.recognize(req['forbidden'],mode);lit=atom['literal'];cert=base.cert
    members=defaultdict(list);newkeys={};newwhere={};env={};observations={};obligations=[]
    relevant=0;constant=0
    for k,ks in cert.cells.items():
        if k not in entered:
            members[k].extend(ks);env[k]=base.env[k]
            for q in ks:newkeys[q]=k
            if k in where:newwhere[k]=where[k]
            continue
        p=base.chosen[k];r=p['roleMap'];f=gt.facts(k);term=r['jointVectorEquality'] if mode==JOINT else r['finalMembership']
        try:
            value=gt.read(term,f,lit,mode==MEMBER);need(type(value)is bool,'GENERATED_ATOM_BOOL');needs=False
        except gt.NeedsMember:
            need(mode==MEMBER and same(r['VFinal'],r['VBefore']) and r['VBefore']==['orderedInput','retired']
                 and r['VMiddle']==r['VBefore'] and r['jointVectorEquality']==['lit',True],
                 'GENERATED_BOUND_MEMBER_DIAGONAL')
            value=None;needs=True
        block=defaultdict(list)
        for q in ks:
            s,slot=q;a,chain=cert.points[q];need(chain is not None and k[2] and s==a['stateRef'],'GENERATED_ATOM_CONTEXT')
            if needs:
                relevant+=1
                loc=base.G['derivation']['context']['locations']['retiredVector']['locationRef']
                bind={'scopeRef':base.identity['scopeRef'],'qualificationRef':base.identity['qualificationRef'],'ownerRef':base.identity['ownerRef'],
                      'epochRef':base.identity['epochRef'],'locationRef':loc,'beforeStateRef':s,'literal':lit}
                cache=canonical(bind)
                if cache not in observations:
                    # The only concrete array goal read: exact qualified
                    # selected before stateRef and typed literal on bound V.
                    V=cert.states[s]['state']['retired'];need(type(V)is list and bool(V) and all(type(x)is str and x in ('A','B') for x in V),
                                                              'GENERATED_MEMBER_TYPED_BEFORE')
                    observations[cache]={'binding':bind,'beforeVectorRef':digest(V),'value':any(same(x,lit) for x in V),'consumingPoints':[]}
                obs=observations[cache];obs['consumingPoints'].append({'slot':slot,'pointRef':a['pointRef'],'jointRelationRef':chain['jointRelationRef']})
                result=gt.read(term,f,lit,True,obs['value'])
            else:result=value;constant+=1
            need(type(result)is bool,'GENERATED_ATOM_BOOL')
            k2=(*k,result);members[k2].append(q);newkeys[q]=k2;newwhere[k2]=where[k]
            env[k2]={**base.env[k],'refinedMatch':result};block[result].append(a['pointRef'])
        obligations.append({'baseCell':list(k),'sourceBranch':p['branch'],'generatedTerm':term,
                            'termConstantOnCell':not needs,'members':[{'atomValue':v,'pointRefs':refs,'weight':len(refs)} for v,refs in sorted(block.items())]})
    need(set(newkeys)==set(cert.keys) and sum(map(len,members.values()))==504 and
         relevant+constant==sum(len(cert.cells[k]) for k in entered) and relevant==sum(len(x['consumingPoints']) for x in observations.values()),
         'GENERATED_ATOM_MEMBER_COVER')
    body={'format':'sbs.generated-archive-ordered-atom/1','baseCarrierCertificateRef':cert.certificate['seal'],
          'generatedSeal':base.G['seal'],'roleMapVersion':base.G['derivation']['roleMapVersion'],
          **base.identity,'requirementRef':digest(req),'atom':atom,'phase':'QUALIFIED_COMPLETE_PAIR_TERMINAL_ONLY',
          'members':[{'key':list(k),'weight':len(ks),'pointRefs':[cert.points[q][0]['pointRef'] for q in ks]} for k,ks in sorted(members.items())],
          'additionalIdentityStateReads':len(observations),'transferredMemberPointCount':relevant,'constantAtomPoints':constant,
          'stateMembership':[observations[k] for k in sorted(observations)],'selectedCompletedObligations':obligations,
          'actualRuntime':'UNKNOWN','newActualRows':0,'repeatedSeam':'OPEN'}
    cert2=core.Certified(cert.states,cert.points,newkeys,dict(members),{**body,'seal':digest(body)})
    expr=['ne' if atom['operation']=='ne' else 'eq',['read','params','refinedMatch'],['lit',True]]
    active=[k for k in members if len(k)==5];forbidden,fa=groups(active,(expr,('refinedMatch',),
            [{'path':atom['roles'],'scalar':'refinedMatch','proof':'EXACT_GENERATED_ORDERED_ROLE','certificateRef':cert2.certificate['seal']}]),env,'forbidden')
    labels,audit=classify(req,cert2,env,newwhere,wa,forbidden,fa);return cert2,labels,audit,cert2.certificate

def derive(request,arc):
    """Internal deterministic composition from the independently replayed G.
    Never admit an arbitrary passed Archive as a public wire object.
    """
    request_shape(request);need(same(request['qualificationRequest'],arc.q),'GENERATED_ORIGINAL_SOURCE_REQUEST')
    b=basis(arc);entries=[]
    for goal in request['requirements']:
        req=goal['requirement'];mode=goal['projection'];ident={'id':goal['id'],'projection':mode,'requirementRef':digest(req)}
        try:cert,labels,audit,atomcert=calculate(req,b,mode)
        except core.RefinementRequired as error:
            entries.append({**ident,'status':'REFINEMENT_REQUIRED','phase':error.phase,
                            'unqualifiedRead':list(error.path) if type(error.path)is tuple else error.path,
                            'noMonitorDecision':True,'actualRuntime':'UNKNOWN'});continue
        entry={**ident,'status':'CONDITIONAL_ARCHIVED_READOUT','carrierCertificateRef':cert.certificate['seal'],
               'readout':audit,'result':core.expand(req,cert,labels) if request['evidenceMode']=='FULL'
                         else old.weighted(req,cert,labels,audit)}
        if atomcert is not None:entry['orderedAtomCertificate']=atomcert
        entries.append(entry)
    need(digest(arc.relation)==b.cert.certificate['relationRef'],'GENERATED_RELATION_MUTATION')
    body={'format':PROOF,'request':request,'requestRef':digest(request),'tools':arc.pins,
          'typedScope':{**b.identity,'sourceAuthority':AUTHORITY,'sourceFile':source.SOURCE,'sourceSHA':source.SOURCE_SHA,
             'diagnosticTestFile':source.TEST,'diagnosticTestSHA':source.TEST_SHA,'parentReceiptSHA':PARENT_SHA,
             'parentReceiptSeal':arc.parent['seal'],'generatedReceiptSHA':G_SHA,'generatedSeal':arc.G['seal'],
             'sourceRequestRef':digest(arc.q),'clock':native.CLOCK,'observation':native.OBS,
             'scopeKind':'FIXED_CONDITIONAL_ARCHIVED_GENERATED_READOUT','currentSourceRechecked':False,'actualRuntime':'UNKNOWN'},
          'generatedArchiveCheck':arc.check,'generatedArchiveReplaysInThisIssue':1,'currentSourceVerifierInvocations':0,
          'baseCarrierCertificate':b.cert.certificate,'requirements':entries,'actualRuntime':'UNKNOWN','newActualRows':0,
          'actualProbeExecuted':False,'mayPromoteLive':False,'repeatedSeam':'OPEN'}
    out={**body,'seal':digest(body)}
    need(len(canonical(out).encode('utf-8'))+1<=LIMIT,'GENERATED_PROOF_LIMIT')
    return out

def issue(request):
    request_shape(request);ref=digest(request)
    arc=replay_archive();out=derive(request,arc)
    need(ref==digest(request) and tools()==arc.pins,'GENERATED_INPUT_DRIFT')
    return out

def summary(p):
    goals=[]
    for x in p['requirements']:
        ident={k:x[k] for k in ('id','projection','requirementRef','status')}
        if x['status']=='REFINEMENT_REQUIRED':
            ident.update({k:x[k] for k in ('phase','unqualifiedRead','noMonitorDecision')})
        else:
            r=x['result'];ident.update(primaryStatus=r['primaryStatus'],counts=r['counts'],selectedPoints=r['selectedPoints'],
                                       notSelectedPoints=r['notSelectedPoints'],resultRef=digest(r),
                                       additionalIdentityStateReads=x.get('orderedAtomCertificate',{}).get('additionalIdentityStateReads',0))
        goals.append(ident)
    return {'format':'sbs.wave-generated-archived-goal-report/1','checked':True,'seal':p['seal'],'requestRef':p['requestRef'],
            'typedScope':p['typedScope'],'evidenceMode':p['request']['evidenceMode'],
            'generatedArchiveReplayCheck':p['generatedArchiveCheck'],
            'baseCarrierCertificateRef':p['baseCarrierCertificate']['seal'],'requirements':goals,
            'currentSourceVerifierInvocations':0,'currentSourceRechecked':False,'actualRuntime':'UNKNOWN',
            'newActualRows':0,'actualProbeExecuted':False,'mayPromoteLive':False}

def check(request,candidate):
    need(type(candidate)is dict and candidate.get('format')==PROOF and same(candidate.get('request'),request)
         and candidate.get('seal')==digest({k:v for k,v in candidate.items() if k!='seal'}),'GENERATED_PROOF_SCOPE')
    expect=issue(request)
    need(same(expect,candidate),'GENERATED_PROOF_REPLAY')
    return summary(expect)
