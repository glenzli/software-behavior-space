"""Explicit focused acceptance on private disposable fixtures only.

Not run merely by importing. Requires an independently authorized new /tmp
workspace. No application code executes; instruments actual static qualifier
invocations in the existing owner, while using the persistent CLI parser/route.
Two independently grantable modes avoid bundled broad checks.
"""
import argparse
import json
import sys
from pathlib import Path
from copy import deepcopy
from unittest.mock import patch

sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from scripts import sbs_current as cli
from src.feedback.runtime import canonical,digest,sha
from src.assessment import current_continuation as cc,continuation_maintenance as cm,raw_ts
from src.obligation.machine import need

HERE=Path(__file__).resolve().parent
F='ASSESSMENT_CURRENT_CONTINUATION_ACCEPTANCE'


def read(p):
    return json.loads(p.read_bytes())


def put(p,value):
    p.write_bytes((canonical(value)+'\n').encode())
    return p


def fixtures(base,spec):
    old=(ROOT/spec['sourceArchivePath']).read_bytes()
    need(sha(old)==spec['originalSHA256'] and len(old)==spec['originalBytes'],F+'_ARCHIVE')
    roots={}
    for name in ('original','changed','unsupported'):
        if name=='original':data=old
        else:
            x=spec[name];fragment=x['uniqueOldFragment'].encode()
            need(old.count(fragment)==x['replacementCount']==1,F+'_FIXTURE_FRAGMENT')
            data=old.replace(fragment,x['newFragment'].encode())
            need(sha(data)==x['sha256'] and len(data)==x['bytes'],F+'_FIXTURE_HASH')
        w=base/name;p=w/spec['sourceRelativePath'];p.parent.mkdir(parents=True)
        p.write_bytes(data);roots[name]=w
    need(len({str(w.resolve()) for w in roots.values()})==3,F+'_FIXTURE_ROOT')
    return roots


def oracle(proof,expected):
    r=proof['report'];s=proof['typedScope'];qual=proof['sourceQualification'];src=qual['relation']
    need(s['sourceSHA']==expected['sourceSHA'] and qual['seal']==expected['priorQualificationSeal']
         and all(s[k]==v for k,v in expected['priorScopeIdentity'].items()) and proof['qualifierCheck']['checked'] is True
         and r['primaryStatus']==expected['status'] and r['sourceRosterClosed']==expected['sourceRosterClosed']
         and r['counts']==expected['counts'] and r['dispositions']==expected['cutDispositions']
         and src['controlCoverage']['kind']==expected['sourceRosterKind']
         and len(r['members'])==expected['declaredPointCount']==len(expected['rows']),F+'_CASE')
    assert r['newActualRows']==0 and r['actualCompletionClock'] is None and proof['actualRuntime']=='UNKNOWN'
    g=r['result']['goals'][r['goal']]
    for m,o in zip(r['members'],expected['rows']):
        need(m['params']==o['typedPoint'] and m['labels'][r['goal']]['classification']==o['classification']
             and m['labels'][r['goal']]['evaluated']==o['targetPredicateEvaluated']
             and m['disposition']==o['disposition'] and m['targetStatus']==o['targetStatus']
             and m['context']['branch']==o['branch'] and m['outcome']==o['outcome']
             and m['actualCompletionClock'] is None and m['prefixClockKind']==o['prefixClockKind']
             and all(m[k]==o[k] for k in ('cutEventOrdinal','localReturnEventOrdinal','outerReturnEventOrdinal','knownPrefixEventOrdinal'))
             and m['knownCutClock']==o['cutEventOrdinal'] and m['knownPrefixClock']==o['knownPrefixEventOrdinal']
             and m['possibleTargetClock']==m['qualifiedLowerTargetClock']==o['knownOuterCompletionClock']
             and (m['lowerWitnessRef'] is not None)==o['conditionalLowerComplete']
             and (m['upperTarget']=='EXACT_CONDITIONAL_TARGET')==o['completeUpperTarget']
             and g['points'][m['pointRef']]['status']==o['conservativePointStatus']
             and (m['selectedCutRef'] is not None)==(o['disposition']=='CUT_REACHED'),F+'_MEMBER')
        prior=o['priorCalibrationIdentity']
        need(m['pointRef']==prior['pointRef'] and m['typedSourceRowRef']==prior['relationRef']
             and m['journalRef']==prior['journalRef'],F+'_CURRENT_IDENTITY_CALIBRATION')
        if o['disposition']=='OPEN_BEFORE_CUT':
            need(m['prefixRef'] is None and m['targetRef'] is None and m['lowerWitnessRef'] is None
                 and m['selectedCutRef'] is None and m['boundaryRef']==m['cutRef'],F+'_OPEN')
        elif o['disposition']=='QUALIFIED_NO_SELECTED_CUT':
            need(m['selectedCutRef'] is None and m['boundaryRef']==m['cutRef']==m['prefixRef'],F+'_DIRECT')
        else:need(m['selectedCutRef']==m['boundaryRef']==m['prefixRef']==m['cutRef'],F+'_CUT')
    return {'status':r['primaryStatus'],'counts':r['counts'],'dispositions':r['dispositions'],
            'proofSeal':proof['seal'],'scopeRef':digest(s),'qualificationSeal':qual['seal'],'checkedRows':len(r['members'])}


def run(mode,base):
    # Oracle is independent of the implementation and was sealed before code.
    spec=read(HERE/'FIXTURES.json');requests=read(HERE/'REQUESTS.json');expected=read(HERE/'EXPECTED.json')
    need(expected['seal']==digest({k:v for k,v in expected.items() if k!='seal'}),F+'_ORACLE_INTEGRITY')
    roots=fixtures(base,spec);commands=[];negative=[];results={}
    actual=raw_ts.native_call

    def tracked(q,raw,receipt_bytes=None):
        # Pure test instrumentation around actual existing qualifier call,
        # not its source semantics, and no mock substitution.
        calls.append({'mode':'ISSUE_STATIC_QUALIFICATION' if receipt_bytes is None else 'CHECK_STATIC_QUALIFICATION',
                      'sourceSHA':sha(raw),'requestRef':digest(q)})
        return actual(q,raw,receipt_bytes)

    def invoke(args,count):
        before=len(calls)
        with patch.object(sys,'argv',['sbs_current.py',*map(str,args)]):out=cli.main()
        need(len(calls)-before==count,F+'_QUALIFIER_CALL_COUNT')
        commands.append({'argv':list(map(str,args)),'actualQualifierCalls':calls[before:],'outputRef':digest(out),'exit':0})
        return out

    def refusal(name,args,expected_reason):
        # Only disallowed pre-check routes; no additional actual qualifier calls.
        before=len(calls)
        try:
            with patch.object(sys,'argv',['sbs_current.py',*map(str,args)]):cli.main()
        except ValueError as e:need(str(e)==expected_reason,F+'_NEGATIVE_REASON')
        else:raise ValueError(F+'_NEGATIVE_ACCEPTED')
        need(len(calls)==before,F+'_NEGATIVE_QUALIFIER_CALL')
        negative.append({'case':name,'rejected':True,'reason':expected_reason,'qualifierCalls':0})

    def assess_case(name,request,w):
        p=base/(name+'-request.json');q=base/(name+'-qualification.json');f=base/(name+'-proof.json')
        put(p,request);source_q=put(base/(name+'-source-request.json'),request['qualificationRequest'])
        put(q,invoke(['qualify','--provider',cc.PROVIDER,'--workspace',w,'--source-request',source_q],1))
        proof=invoke(['assess','--request',p,'--workspace',w,'--qualification',q,'--proof'],1);put(f,proof)
        results[name]=oracle(proof,expected['cases'][name])
        return p,q,f,proof

    calls=[]
    with patch.object(raw_ts,'native_call',side_effect=tracked):
        if mode=='lifecycle':
            w=roots['original'];n=roots['changed']
            r,q,f,proof=assess_case('original',requests['original'],w)
            args=['--workspace',w,'--request',r,'--qualification',q,'--proof',f]
            record=invoke(['maintain','intake','--continuation',*args],1);rec=put(base/'original-record.json',record)
            clean=invoke(['maintain','inspect','--continuation',*args,'--record',rec],0)
            need(clean['plans']==['EXPLICIT_OWNER_REPLAY_REQUIRED_NO_CURRENT_PROOF_CHECK'],F+'_CLEAN_INSPECTION')
            # Simulate one observed resolution change; actual first source
            # read remains the existing exact disposable original. No source
            # parser or extra qualification call, no filesystem race assumed.
            with patch.object(cc,'bound_root',side_effect=[str(w.resolve()),str(n.resolve())]):
                unstable=invoke(['maintain','inspect','--continuation',*args,'--record',rec],0)
            need(unstable['identity']['sourceSHA']==unstable['identity']['workspaceBinding']=='UNAVAILABLE'
                 and unstable['currentSourceSHA'] is None and unstable['currentWorkspaceBinding'] is None
                 and 'WITHDRAW_CURRENT_CONTINUATION_ELIGIBILITY_EXPLICIT_SOURCE_REQUALIFICATION_REQUIRED' in unstable['plans']
                 and not unstable['proofRechecked'],F+'_OBSERVED_ROOT_DRIFT')
            negative.append({'case':'observed_workspace_resolution_change','withdrawn':True,'qualifierCalls':0})
            changed_args=['--workspace',n,'--request',r,'--qualification',q,'--proof',f]
            drift=invoke(['maintain','inspect','--continuation',*changed_args,'--record',rec],0);put(base/'source-drift.json',drift)
            need(drift['identity']['sourceSHA']=='DIFFERENT' and drift['identity']['workspaceBinding']=='DIFFERENT'
                 and 'WITHDRAW_CURRENT_CONTINUATION_ELIGIBILITY_EXPLICIT_SOURCE_REQUALIFICATION_REQUIRED' in drift['plans']
                 and not drift['proofRechecked'],F+'_DRIFT_WITHDRAW')
            oldargs=['--old-workspace',w,'--old-request',r,'--old-qualification',q,'--old-proof',f]
            route=['maintain','reissue','--continuation','--record',rec,'--workspace',n,*oldargs]
            plan=invoke(route+['--plan'],1);approved=put(base/'approved-plan.json',plan)
            need(plan['newAssessmentRequest']==requests['expectedReissuedCurrent'] and not plan['newQualificationPerformed']
                 and plan['originalCarrier']==record['originalCarrier'],F+'_PRESERVED_ORIGINAL_SCOPE')
            bundle=invoke(route+['--execute','--approved-plan',approved],4);put(base/'reissue-bundle.json',bundle)
            results['changed']=oracle(bundle['newAssessmentProof'],expected['cases']['changed'])
            comparison=bundle['comparison'];e=expected['oldNewComparison']
            need(comparison['originalStatus']==e['oldVerdict'] and comparison['currentOriginalCarrierStatus']==e['currentOriginalCarrierVerdict']
                 and comparison['memberCounts']=={'original':8,'current':8,'common':e['common'],'added':e['added'],'removed':e['removed']}
                 and comparison['sameRawScopeRef'] is e['rawCallerScopeRefEqualAcrossOldNew']
                 and comparison['sameCurrentQualifiedScopeRef'] is False and not comparison['qualificationTransported']
                 and not comparison['oldDAGReused'] and len(comparison['matchedKnown'])==e['knownMatched']
                 and not comparison['unmatchedQualificationOrObservation'],F+'_COMPARISON')
            for x,y in zip(comparison['matchedKnown'],e['comparisons']):
                need(x['params']==y['typedPoint'] and x['oldDisposition']==y['oldCut'] and x['newDisposition']==y['newCut']
                     and x['oldLabel']==y['oldLabel'] and x['newLabel']==y['newLabel'] and x['sameOutcomeValue']==y['sameOutcomeValue']
                     and not x['sameEvidenceIdentity'] and x['oldPointRef']!=x['newPointRef']
                     and x['oldMemberRef']!=x['newMemberRef'] and x['oldWitnessRef']!=x['newWitnessRef'],F+'_VERSION_IDENTITIES')
            # Pure local seam/admission negative controls on the already
            # freshly checked original relation, never mutate source.
            rel=proof['sourceQualification']['relation'];cut_role=cc.role(rel);row=rel['rows'][0]
            source_branch=next(b for b in rel['controlCoverage']['sourceRoster']['branches'] if b['id']==row['branch'])
            for name,edit in (
                ('local_outer_completion_spoof',lambda x:x['journal'][-2].update(completedOuterBoundary=True)),
                ('wrong_helper_definition',lambda x:x['journal'][7].update(definition=cut_role['anchors']['outerReturn'])),
                ('wrong_outer_completion',lambda x:x['exit'].update(completedBoundary=False)),
                ('wrong_local_event_order',lambda x:x['journal'].__setitem__(slice(7,9),list(reversed(x['journal'][7:9]))))):
                bad=deepcopy(row);edit(bad)
                try:cc.ordered_occurrences(bad,cut_role,source_branch,rel['anchors'])
                except ValueError as ex:negative.append({'case':name,'rejected':True,'reason':str(ex),'qualifierCalls':0})
                else:raise ValueError(F+'_NEGATIVE_SEAM_ACCEPTED')
            need(len(calls)==8,F+'_TOTAL_CALLS')
            refusal('execute_without_approval',route+['--execute'],'CONTINUATION_REISSUE_APPROVED_PLAN_REQUIRED')
            link=base/'record-link.json';link.symlink_to(rec)
            refusal('symlink_record',['maintain','inspect','--continuation',*args,'--record',link],'MAINTENANCE_INPUT_FILE')
            refusal('stdin_record',['maintain','inspect','--continuation',*args,'--record','-'],'MAINTENANCE_INPUT_FILE')
            bad=deepcopy(requests['original']);bad['continuationContract']['H']=2
            refusal('changed_cut_scope',['assess','--workspace',w,'--request',put(base/'bad-scope.json',bad),'--qualification',q],
                    'CURRENT_CONTINUATION_REQUEST')
            # Old exact source receipt cannot be replayed when supplied source
            # bytes differ from the request; detects before native check.
            refusal('old_request_on_edited_source',['assess','--workspace',n,'--request',r,'--qualification',q],'ACTIVE_SOURCE_DRIFT')
        else:
            assess_case('mixed',requests['mixedControl'],roots['original'])
            assess_case('unsupported',requests['unsupportedReissueControl'],roots['unsupported'])
            need(len(calls)==4,F+'_TOTAL_CALLS')
    return {'format':'sbs.current-continuation-acceptance/1','mode':mode,'cases':results,
            'commands':commands,'negativeControls':negative,'totalActualStaticQualifierCalls':len(calls),
            'actualRuntime':'UNKNOWN','newActualRows':0,'applicationExecuted':False,'externalActionExecuted':False,
            'sourceWorkspaceAuthority':'EXPLICIT_DISPOSABLE_FIXTURES_ONLY_NOT_PRODUCTION'}


def main():
    p=argparse.ArgumentParser(allow_abbrev=False)
    p.add_argument('--mode',required=True,choices=('lifecycle','controls'));p.add_argument('--workspace-root',required=True)
    x=p.parse_args();base=Path(x.workspace_root)
    need(base.is_absolute() and base.parent.resolve().is_relative_to(Path('/private/tmp').resolve())
         and not base.exists() and not base.is_symlink(),F+'_NEW_DISPOSABLE_ROOT_REQUIRED')
    base.mkdir(exist_ok=False);out=run(x.mode,base);out['seal']=digest(out)
    put(base/'CHECK.json',out);print(canonical(out))


if __name__=='__main__':main()
