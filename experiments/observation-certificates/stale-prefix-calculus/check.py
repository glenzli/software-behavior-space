#!/usr/bin/env python3
"""Replay a narrow cross-source cut/guard certificate over independently accepted archives.
No Git/source re-extraction, app invocation, native effects, or production reachability claim."""
from pathlib import Path
from itertools import product
from hashlib import sha256
import json,copy

HERE=Path(__file__).resolve().parent
ARCH=Path.home()/'lab/code-formalization/experiments/observation-certificates'
PAINT='6f740969ae0c6188e6845a9d62995f7890981669'
STORY='9e3353d39418f1577248dfe74d986099ebd4e16f'
PINS={
'paint-composition/check.mjs':'01cc8c56ba96f3ec57e09388c924c4d7a612c0faa87cb8b15aeea0c17dd19342',
'paint-composition/results.json':'34099ed0a4c1bffd1a894eb4d52804bb76b1e8c00cae1c92054bd8c360b92c37',
'obligation-closure/check.mjs':'35469fe02941f8dda767094d34bc7b8405038b72d11635d0fe2da43501ad3026',
'obligation-closure/results.json':'4e3caaf2dc596f6fcea54504330e49890d669ef3aedf100bb2406fb5792c4001',
'storybook-effect-contract/check.py':'f9a7b4ba6304323a289ba23b309d28ba7b3718641719bad57da514a89ce28972',
'storybook-effect-contract/manifest.json':'6e88e5c6bf3847f68ea269a6289832735fab6d0091a2ce04d3f04599877d2cec',
'storybook-effect-contract/results.json':'c40d71575e8a272c0c7a39054c3e4ff16acba272a8f30c8620cb0ccf7d0213bf',
'storybook-causal/audit_native_sync.mjs':'b0f7e2890abda2081a9762200bd9c51d7c73b648317ca2347d249c23e4c5719c',
'storybook-causal/evidence.json':'63a061563e7af7ba73a1211d55dc977e4121bea4e666505c0473e946944e6d68',
}
def need(x,msg):
    if not x: raise ValueError(msg)
def sha(b):return sha256(b).hexdigest()
def seal(x):return sha(json.dumps(x,sort_keys=True,separators=(',',':')).encode())
def keys(x,*names):need(set(x)==set(names),'schema mismatch')

def archives(m):
    need(m['artifacts']==PINS,'unaccepted archive binding')
    data={}
    for file,h in PINS.items():
        b=(ARCH/file).read_bytes();need(sha(b)==h,'archive mismatch: '+file);data[file]=b
    p=json.loads(data['paint-composition/results.json'])
    s=json.loads(data['obligation-closure/results.json'])
    e=json.loads(data['storybook-effect-contract/results.json'])
    c=json.loads(data['storybook-causal/evidence.json'])
    sm=json.loads(data['storybook-effect-contract/manifest.json'])
    need(p['revision']==PAINT and s['revision']==c['revision']==sm['source_revision']==STORY,'source scope mismatch')
    need(p['ast']['sourceFunctions']['finish']['sha256']=='4c0fc0e1950ac595a105b111af34db85e43f52c7b1373d88c500bcef2d1ad0f5','Paint finish binding')
    need(p['ast']['sourceFunctions']['edit']['sha256']=='8cf1c7b8ce1fadb37bf1c9ae84ae76bbd3293a04405eea92e0e60c107f89d088','Paint edit binding')
    need(p['ast']['sourceFunctions']['commitPreview']['sha256']=='e7a09a56cfcb5e1c79d388728f178235b10f506cab136f155b6dd4ac74e7acd6','Paint preview binding')
    need(s['ast']['directReturn']['sliceSha']=='54ffce05081ce9610113e1a5abb132fa48034ba2ccd7e7738e2576a00c19ae31','Storybook continuation binding')
    need(s['ast']['directReturn']['exactImmediateReturnCondition']=='N===expected || N===captured_state','Storybook identity relation mismatch')
    need(s['graphResults']['T-all-await-interleavings']['status']=='UNKNOWN','unexpected closed owner proof')
    return p,s,e,c

def evidence_facts(p,s,e,c):
    b=p['boundaryWitnesses']; re=b['reentryAfterFreshnessCheck'];states=re['publishedStates']
    need(re['preRootReferencePassed'] and re['subscribedCallbackReentered'] and re['interveningLayerCAbsentAfterCapturedMove'],'Paint reentry evidence incomplete')
    need([x['ids'] for x in states]==[['a','b'],['a','b','c'],['b','a']],'Paint intermediate witness mismatch')
    need([x['version'] for x in states]==[2,3,4] and all(not x['previewing'] for x in states),'Paint cut mismatch')
    fs=b['failedEditPrefix']; lf=b['listenerThrowsAfterCommit'];ok=b['successfulStoreCommit']
    need(ok['published']==1 and ok['newVersion']==2 and ok['selectedId']=='a','Paint normal witness mismatch')
    need(fs['noPreview']['before']['version']==fs['noPreview']['after']['version'] and fs['noPreview']['publishedDuringFailedEdit']==[],'Paint precommit rejection mismatch')
    need(fs['withPreview']['after']['version']==fs['withPreview']['before']['version']+1 and
         fs['withPreview']['after']['undoLabel']=='preview-edit' and len(fs['withPreview']['publishedDuringFailedEdit'])==1,'Paint preview-prefix mismatch')
    need(lf['terminal']=='FIXTURE_LISTENER_FAILURE' and lf['versionAfter']==lf['versionBefore']+1 and lf['committedOrder']==['b','a'],'Paint postcommit error mismatch')
    direct=s['dynamicGuardOriginalFixture']
    need([(q['nEqE'],q['nEqS'],q['exit'],q['versionKind']) for q in direct]==[
        (True,False,'return_submitted',None),(False,True,'return_submitted','raw'),(False,False,'continued_to_next_external_call','raw')],'Storybook identity fixtures mismatch')
    cases={(q['outcome'],q['band']):q for q in c['actual_first_attempt_cases']}
    above=cases[('success','above')]
    need(above['received']==[{'token':'above','accepted':True}] and not above['baseIsSubmitted'] and above['exit']=='STOP_AFTER_FIRST_ATTEMPT','Storybook changed cut fixture mismatch')
    switched=e['verdicts']['Q4'];native=e['verdicts']['Q5']
    need(switched['scope']=='controlled_ts_fixture' and switched['verdict']=='REFUTED_FIXTURE' and switched['durable_effect']=='UNKNOWN','Storybook request witness scope mismatch')
    need(switched['observed']==c['switched_after_mock_transport_resolve'] and switched['witness_projection']['native_effect_identity'] is None,'Storybook effect id mismatch')
    need(native['scope']=='native_production' and native['verdict']=='UNKNOWN','unexpected native promotion')
    return {'paint_reentry':re,'paint_failures':fs,'paint_listener_failure':lf,'paint_success':ok,
            'storybook_identity':direct,'storybook_above':above,'storybook_switched':switched}

# Typed relation/requirement decoding. These rows are exactly the stated small cut
# models, not an assertion that all product traces are these rows.
PAINT_PRE=['immutable-logical-root','authentic-drag','old-result-only','terminal-abort-no-requested-commit']
PAINT_POST=PAINT_PRE+['no-further-relevant-interference-through-requested-commit']
STORY_PRE=['await-and-verify-normal','finally-deferred-falsy','ordinary-sync-data','no-unmodeled-reentry']
def paint_rows(req,facts):
    need(req in ('serve-fresh-abort-stale','serve-fresh-abort-stale-and-no-own-prefix-effect-on-abort'),'unsupported Paint contract')
    # Finite DECLARED decision model including same-root and stale-with-preview
    # witnesses; fresh and reentry examples have distinct contexts. It is not
    # an assertion that these are the only reachable production states.
    rows=[]
    for early,late,preview in [(True,True,False),(True,False,True)]:
        allowed={'apply-old'} if late else {'abort'}
        if preview and req.endswith('no-own-prefix-effect-on-abort'):
            allowed.discard('abort')
        rows.append({'row':'fresh' if late else 'stale-after-reentry','earlyFresh':early,'lateFresh':late,
          'previewCommitted':preview,'allowed':sorted(allowed),
          'evidence':'accepted independent controlled normal fixture' if late else 'accepted controlled reentry witness v2→v3→v4',
          'semantics':'declared policy requirement; actual old-apply observed only, hypothetical abort suffix contract conditional'})
    return rows
def story_rows(req):
    need(req in ('immediate-return-classification','return-and-clear-assignment-classification'),'unsupported Storybook requirement')
    rows=[]
    # E and S may be same ref; enumerate all consistent equality types of N,E,S.
    # localEq is comparison of project.state with S inside guard branch.
    for eEqS in (False,True):
        for nEqE,nEqS in ((False,False),(True,False),(False,True),(True,True)):
            if eEqS and nEqE!=nEqS:continue
            if not eEqS and nEqE and nEqS:continue
            for localEq in (False,True):
                returns=nEqE or nEqS
                clear=nEqE and localEq
                action=('return' if returns else 'continue')
                if req.startswith('return-and-clear'):action+='-clear' if clear else '-keep'
                rows.append({'row':f'{int(eEqS)}{int(nEqE)}{int(nEqS)}{int(localEq)}',
                     'eEqS':eEqS,'nEqE':nEqE,'nEqS':nEqS,'localEqS':localEq,
                     'eitherIdentity':returns,'clearGuard':clear,'allowed':[action]})
    need(len(rows)==10,'equality partition incomplete')
    return rows
def descriptor(q):
    return {k:q[k] for k in ('model','scope','cut','requirement','observation','premises')}
def model(q,facts):
    keys(q,'id','model','scope','cut','requirement','observation','policy','premises')
    if q['model']=='paint-capture-policy':
        need(q['scope']=='declared-cut-model-plus-controlled-fixture','Paint scope promotion')
        pre=q['cut']=='before-commitPreview'
        need(pre or q['cut']=='after-preview-and-callbacks-before-requested-apply','Paint observation cut unsupported')
        need(q['premises']==(PAINT_PRE if pre else PAINT_POST),'missing or altered Paint cut premises')
        need(set(q['observation'])<=({'earlyFresh'} if pre else {'earlyFresh','lateFresh','previewCommitted'}),'look-ahead / unsupported observation')
        return paint_rows(q['requirement'],facts)
    if q['model']=='storybook-normal-no-deferred-continuation':
        need(q['scope']=='conditional-frozen-source','Storybook scope promotion')
        need(q['cut']=='guard-before-finally-with-falsy-deferred','changed effect cut')
        need(q['premises']==STORY_PRE,'missing Storybook cut premise')
        need(set(q['observation'])<={'eitherIdentity','clearGuard','nEqE','nEqS','eEqS','localEqS'},'unsupported observation')
        return story_rows(q['requirement'])
    raise ValueError('unknown model')
def fibers(rows,obs):
    need(len(obs)==len(set(obs)),'duplicate observation')
    f={}
    for r in rows:
        k=','.join(str(int(r[x])) for x in obs)
        if k not in f:f[k]={'rows':[],'common':set(r['allowed'])}
        f[k]['rows'].append(r['row']);f[k]['common']&=set(r['allowed'])
    return {k:{'rows':g['rows'],'common':sorted(g['common'])} for k,g in sorted(f.items())}
def derive(q,facts):
    rows=model(q,facts);f=fibers(rows,q['observation'])
    need(set(q['policy'])==set(f),'policy must cover exactly the admitted fibers')
    failed=[k for k in f if q['policy'][k] not in f[k]['common']]
    impossible=[k for k in f if not f[k]['common']]
    singleton=[r['row'] for r in rows if not r['allowed']]
    if singleton:status='NO_SAFE_BRANCH_IN_DECLARED_ACTION_SET'
    elif impossible:status='OBSERVATION_INSUFFICIENT_IN_DECLARED_MODEL'
    elif failed:status='PROPOSED_POLICY_INVALID'
    elif q['model']=='paint-capture-policy':status='CONDITIONAL_DECLARED_POLICY'
    else:status='PROVED_CONDITIONAL_SOURCE_CLASSIFIER'
    return {'context_sha256':seal({'descriptor':descriptor(q),'artifact_pins':PINS}),
            'rows_sha256':seal(rows),'fiber_table':f,'policy':q['policy'],'failed_policy_fibers':failed,
            'empty_intersection_fibers':impossible,'singleton_impossible_rows':singleton,'status':status,
            'scope':q['scope']}
def verify_certificate(q,cert,facts):
    need(cert==derive(q,facts),'stale/resealed residual certificate or wrong policy')
    return True

# Prefix occurrence monitor: append tags by union. Empty observation is not
# native absence; no production projection from controlled mock.
def prefix_check(f):
    p=f['paint_failures'];l=f['paint_listener_failure']
    rows=[{'row':'precommit-validation-error-no-preview','terminal':'error','published':0,'preview':False,'requested':False},
          {'row':'precommit-validation-error-with-preview','terminal':'error','published':1,'preview':True,'requested':False},
          {'row':'listener-error-after-requested-commit','terminal':'error','published':1,'preview':False,'requested':True}]
    # The source order and fixture selectors were checked above. These classifications
    # concern local version/commit/publish events, not durable filesystem effects.
    masks=[]
    for row in rows:
        m=set()
        if row['preview']:m.add('preview_commit')
        if row['requested']:m.add('requested_commit')
        masks.append({'row':row['row'],'published':row['published'],'terminal_error':True,'monitor':sorted(m),
                      'no_any_local_commit':not m,'no_requested_commit':'requested_commit' not in m})
    need(masks[1]['published']==masks[2]['published']==1 and masks[1]['no_requested_commit']!=masks[2]['no_requested_commit'],'prefix type discriminator failed')
    sw=f['storybook_switched'];ns=sw['witness_projection']['occurrence_nodes']
    reqs=[n for n in ns if n['kind']=='invoke_request'];errs=[n for n in ns if n['kind']=='terminal_error']
    need(len(reqs)==len(errs)==1 and sw['witness_projection']['native_effect_identity'] is None,'same-attempt prefix invalid')
    # Reachability of request ≺ error in the existing concrete fixture witness.
    edges={tuple(x) for x in sw['witness_projection']['happens_before']}
    reachable={reqs[0]['node']}
    while True:
        nxt=reachable|{b for a,b in edges if a in reachable}
        if nxt==reachable:break
        reachable=nxt
    need(errs[0]['node'] in reachable,'request not before terminal error')
    return {'paint_local_error_prefixes':masks,
            'paint_no_requested_commit_observation':'terminal error and publication count alone insufficient; preview vs requested commit tag separates',
            'storybook_request_no_effect_on_error':{'scope':'controlled_ts_fixture','verdict':'REFUTED_FIXTURE','prefix_tag':'write_request','terminal':sw['observed']['exit']},
            'storybook_durable_no_effect_on_error':{'scope':'native_production','verdict':'UNKNOWN','reason':'no genuine native durable receipt and fixture is not production lower'},
            'prefix_monoid':'set union for ever-occurred typed local event predicates; not counts, order or rollback equivalence'}

def sanity():
    # Positive/negative polarity: 2 states, 2 actions, 4 membership levels
    # for safe sets and 4 levels for reachable states; both partitions.
    acts={0,1};states={0,1}; pos=neg=0;checked=0
    def feasible(R,S,part):
        for k in set(part.values()):
            B=[x for x in R if part[x]==k]
            if B and not set.intersection(*(S[x] for x in B)):return False
        return True
    for bits in product(range(4),repeat=4):
        Slo={x:{a for a in acts if bits[2*x+a]==3} for x in states}
        S={x:{a for a in acts if bits[2*x+a]>=2} for x in states}
        Shi={x:{a for a in acts if bits[2*x+a]>=1} for x in states}
        for rb in product(range(4),repeat=2):
            Rlo={x for x in states if rb[x]==3};R={x for x in states if rb[x]>=2};Rhi={x for x in states if rb[x]>=1}
            for part in ({0:0,1:0},{0:0,1:1}):
                actual=feasible(R,S,part);checked+=1
                if feasible(Rhi,Slo,part):need(actual,'unsound positive fiber bound');pos+=1
                if not feasible(Rlo,Shi,part):need(not actual,'unsound negative fiber bound');neg+=1
            if feasible(R,S,{0:0,1:0}):need(feasible(R,S,{0:0,1:1}),'refinement unsound')
    # Before-effect universal residual: compare local residual inclusion with
    # direct same-witness edge enumeration for all tiny relations.
    pre=0
    def subset(mask):return {x for x in states if mask&(1<<x)}
    for em in range(16):
      rel={(x,y) for x in states for y in states if em&(1<<(2*x+y))}
      for am,bm in product(range(4),repeat=2):
       A,B=subset(am),subset(bm)
       preA={x for x in states if all(y in A for z,y in rel if z==x)}
       preB={x for x in states if all(y in B for z,y in rel if z==x)}
       for gm in range(4):
        g=subset(gm)
        left=g<=preA and states-g<=preB
        right=all(y in (A if x in g else B) for x,y in rel)
        need(left==right,'pre-effect residual mismatch');pre+=1
    # Monotone occurrence bits: any suffix preserves every occurred tag.
    folds=0
    for a,b,c in product(range(4),repeat=3):
        A,B,C=subset(a),subset(b),subset(c)
        need(A<=A|B and (A|B)|C==A|(B|C),'prefix union invalid');folds+=1
    return {'one_sided_fiber_cases':checked,'positive_safe_certificates':pos,'negative_no_policy_certificates':neg,
            'pre_effect_residual_cases':pre,'prefix_union_cases':folds}

def main():
    m=json.loads((HERE/'manifest.json').read_text());keys(m,'schema','artifacts','queries')
    need(m['schema']=='sbs-cut-residual-certificate-v1','schema')
    p,s,e,c=archives(m);facts=evidence_facts(p,s,e,c)
    qs={q['id']:q for q in m['queries']};need(len(qs)==len(m['queries'])==6,'query ids')
    certs={id:derive(q,facts) for id,q in qs.items()}
    for id,q in qs.items():verify_certificate(q,certs[id],facts)
    expected={'P-early':'OBSERVATION_INSUFFICIENT_IN_DECLARED_MODEL','P-late':'CONDITIONAL_DECLARED_POLICY',
              'P-late-atomic-error':'NO_SAFE_BRANCH_IN_DECLARED_ACTION_SET','S-return':'PROVED_CONDITIONAL_SOURCE_CLASSIFIER',
              'S-return-plus-clear-coarse':'OBSERVATION_INSUFFICIENT_IN_DECLARED_MODEL',
              'S-return-plus-clear-fine':'PROVED_CONDITIONAL_SOURCE_CLASSIFIER'}
    need({id:q['status'] for id,q in certs.items()}==expected,'expected rule selection mismatch')
    # Independent fixture cross-check for three identity classes, localEq true.
    for row in facts['storybook_identity']:
        nE,nS=row['nEqE'],row['nEqS'];want='return' if nE or nS else 'continue'
        key=str(int(nE or nS));need(qs['S-return']['policy'][key]==want,'return classifier mismatch')
        need((row['exit']=='return_submitted')==(want=='return') and (row['versionKind'] is None)==nE,'actual fixture disagreement')
    negative={}
    def reject(name,fn):
        try:fn()
        except ValueError as ex:negative[name]=str(ex)
        else:raise AssertionError('accepted negative '+name)
    # Policy absent: a constant apply-old cannot satisfy both declared contexts.
    q=copy.deepcopy(qs['P-late']);q['observation']=[];q['policy']={'':'apply-old'}
    need(derive(q,facts)['status']=='OBSERVATION_INSUFFICIENT_IN_DECLARED_MODEL','absent guard accepted')
    negative['absent_guard']='insufficient: early/fresh and stale both map into same fiber'
    # Claiming late freshness while checking earlier is look-ahead.
    q=copy.deepcopy(qs['P-late']);q['cut']='before-commitPreview';q['premises']=PAINT_PRE
    reject('late_guard_at_early_cut',lambda:model(q,facts))
    # Claiming assumed no-reentry is evidence is prohibited: actual pre-guard stale witness.
    q=copy.deepcopy(qs['P-early']);q['premises']+=['no-reentry-claimed-proved']
    reject('unproved_no_reentry_claim',lambda:model(q,facts))
    need(facts['paint_reentry']['preRootReferencePassed'] and facts['paint_reentry']['interveningLayerCAbsentAfterCapturedMove'],'missing concrete early-cut counterexample')
    # Remove final-frame contract from positive late cut.
    q=copy.deepcopy(qs['P-late']);q['premises'].remove('no-further-relevant-interference-through-requested-commit')
    reject('missing_final_frame_premise',lambda:derive(q,facts))
    # stale proof reused under stronger observation/requirement even with recomputed descriptor hash
    q=qs['S-return-plus-clear-fine'];bad=copy.deepcopy(certs['S-return'])
    bad['context_sha256']=seal({'descriptor':descriptor(q),'artifact_pins':PINS})
    reject('resealed_stale_proof',lambda:verify_certificate(q,bad,facts))
    # Changed observation cut or absent deferral premise is disallowed; actual success+above cuts differ.
    q=copy.deepcopy(qs['S-return']);q['cut']='guard-before-finally-with-deferred-recovery'
    reject('changed_effect_cut',lambda:model(q,facts))
    q=copy.deepcopy(qs['S-return']);q['premises'].remove('finally-deferred-falsy')
    reject('missing_deferred_guard',lambda:model(q,facts))
    above=facts['storybook_above']
    need(above['received'][0]['accepted'] and above['exit']=='STOP_AFTER_FIRST_ATTEMPT','changed-cut concrete trace missing')
    q=copy.deepcopy(qs['S-return']);q['scope']='native_production'
    reject('promote_condition_to_production',lambda:model(q,facts))
    # Prefix type/scope cannot infer native write from a request or mock resolve.
    pref=prefix_check(facts)
    print(json.dumps({'manifest_sha256':sha((HERE/'manifest.json').read_bytes()),'source_bindings':{'Paint':PAINT,'Storybook':STORY},
        'query_certificates':certs,'prefix_checks':pref,'negative_controls':negative,
        'changed_cut_witness':above,'finite_algebra_sanity':sanity(),
        'proof_scope':'conditional cut models and already accepted actual controlled lower evidence. No source/Git re-extraction, native/app runtime or generic solver. Full callback/owner closure and true native effects remain unproved.'},
        sort_keys=True,indent=2))
if __name__=='__main__':main()
