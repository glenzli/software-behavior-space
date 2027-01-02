"""Persistent route-only SBS CLI. Semantic receipts remain owned by providers."""
from pathlib import Path
import sys,json,re
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.evaluate import Parser,documents
from src.feedback.runtime import canonical
from src.assessment import current_registry as registry


def need(ok,reason):
    if not ok:raise ValueError(reason)


class _MarkdownOutput:
    def __init__(self,text):self.text=text


def main():
    if not __debug__ or sys.flags.optimize:raise ValueError('OPTIMIZED_RUNTIME')
    p=Parser(description=__doc__,allow_abbrev=False)
    s=p.add_subparsers(dest='command',required=True)
    provider_options=s.add_parser('providers',allow_abbrev=False);provider_options.add_argument('--actions',action='store_true')
    sc=s.add_parser('scalar',allow_abbrev=False);sm=sc.add_subparsers(dest='scalar_operation',required=True)
    for op in ('qualify','assess','verify'):
        u=sm.add_parser(op,allow_abbrev=False);u.add_argument('--workspace',required=True);u.add_argument('--typescript-parser');u.add_argument('--source-compiler')
        if op=='qualify':u.add_argument('--source-request',required=True)
        else:
            u.add_argument('--request',required=True);u.add_argument('--qualification',required=True)
            if op=='assess':u.add_argument('--proof',action='store_true')
            else:u.add_argument('--proof',required=True)
    q=s.add_parser('qualify',allow_abbrev=False);q.add_argument('--provider',required=True)
    q.add_argument('--workspace',required=True);q.add_argument('--source-request',required=True)
    a=s.add_parser('assess',allow_abbrev=False);a.add_argument('--request',required=True)
    a.add_argument('--workspace');a.add_argument('--qualification');out=a.add_mutually_exclusive_group()
    out.add_argument('--proof',action='store_true');out.add_argument('--actionable',action='store_true')
    v=s.add_parser('verify',allow_abbrev=False);v.add_argument('--request',required=True);v.add_argument('--proof',required=True)
    v.add_argument('--workspace');v.add_argument('--qualification')
    v.add_argument('--actionable',action='store_true')
    v.add_argument('--format',choices=('json','markdown'),default='json',dest='output_format')
    i=s.add_parser('impact',allow_abbrev=False);g=i.add_mutually_exclusive_group(required=True)
    g.add_argument('--scan',action='store_true');g.add_argument('--scenario');m=i.add_mutually_exclusive_group()
    m.add_argument('--proof',action='store_true');m.add_argument('--check')
    z=s.add_parser('maintain',allow_abbrev=False);m=z.add_subparsers(dest='operation',required=True)
    for operation in ('intake','inspect','compare'):
        u=m.add_parser(operation,allow_abbrev=False)
        for name in ('workspace','request','qualification','proof'):u.add_argument('--'+name,required=True)
        if operation!='intake':u.add_argument('--record',required=True)
        if operation=='compare':
            for name in ('workspace','request','qualification','proof'):u.add_argument('--old-'+name,required=True)
        if operation!='inspect':u.add_argument('--check')
        u.add_argument('--continuation',action='store_true')
    scan=m.add_parser('scan',allow_abbrev=False);scan.add_argument('--manifest',required=True)
    u=m.add_parser('reissue',allow_abbrev=False)
    u.add_argument('--record',required=True);u.add_argument('--workspace',required=True)
    for name in ('workspace','request','qualification','proof'):u.add_argument('--old-'+name,required=True)
    g=u.add_mutually_exclusive_group(required=True);g.add_argument('--plan',action='store_true')
    g.add_argument('--execute',action='store_true');g.add_argument('--check')
    u.add_argument('--approved-plan')
    u.add_argument('--continuation',action='store_true')
    x=p.parse_args()
    if x.command=='scalar':
        from src.assessment import scalar_calls
        return scalar_calls.dispatch(x)
    if x.command=='maintain':
        from src.assessment import current_maintenance as cm
        if getattr(x,'continuation',False):
            # Explicit mode permits bounded non-symlink reads *before* format
            # discovery, without changing legacy record/stdin behavior.
            from src.assessment import continuation_maintenance as m
            def load(path,limit=cm.LIMIT):return cm.load(path,limit)[1]
            if x.operation=='reissue':
                need(x.approved_plan is None or x.execute,'REISSUE_MODE')
                record=load(x.record);args=(record,x.old_workspace,x.old_request,x.old_qualification,x.old_proof,x.workspace)
                if x.plan:return m.plan(*args)
                if x.check:return m.check(*args,load(x.check))
                need(x.approved_plan is not None,'CONTINUATION_REISSUE_APPROVED_PLAN_REQUIRED')
                return m.execute(*args,approved_plan=load(x.approved_plan))
            args=(x.workspace,x.request,x.qualification,x.proof)
            if x.operation=='intake':
                return m.check_record(*args,load(x.check)) if x.check else m.intake(*args)
            record=load(x.record)
            if x.operation=='inspect':return m.inspect(*args,record)
            result=m.compare(record,x.old_workspace,x.old_request,x.old_qualification,x.old_proof,*args)
            if x.check:need(canonical(result)==canonical(load(x.check)),'MAINTENANCE_COMPARISON_REPLAY')
            return result
        if x.operation=='scan':
            from src.assessment import current_impact_scan as ci
            return ci.scan(x.manifest)
        if x.operation=='reissue':
            from src.assessment import current_reissue as cr
            need(x.approved_plan is None or x.execute,'REISSUE_MODE')
            record=documents(x.record,cm.LIMIT)
            need(record.get('provider')!='CPP_CURRENT_WAVE_SERIAL_PAIR','CURRENT_WAVE_MAINTENANCE_REISSUE_UNAVAILABLE')
            a=(record,x.old_workspace,x.old_request,x.old_qualification,x.old_proof,x.workspace)
            if x.plan:return cr.plan(*a)
            if x.check:return cr.check(*a,documents(x.check,cm.LIMIT))
            return cr.execute(*a,approved_plan=None if x.approved_plan is None else documents(x.approved_plan,cm.LIMIT))
        if x.operation=='intake':
            _,request=cm.load(x.request,32768)
            record_owner=cm
            if type(request) is dict and request.get('provider')=='CPP_CURRENT_WAVE_SERIAL_PAIR':
                from src.assessment import wave_pair_maintenance as record_owner
            if x.check:return record_owner.check_record(x.workspace,x.request,x.qualification,x.proof,documents(x.check,cm.LIMIT))
            return record_owner.intake(x.workspace,x.request,x.qualification,x.proof)
        record=documents(x.record,cm.LIMIT)
        if type(record) is dict and record.get('provider')=='CPP_CURRENT_WAVE_SERIAL_PAIR':
            need(x.operation=='inspect','CURRENT_WAVE_MAINTENANCE_COMPARE_UNAVAILABLE')
            from src.assessment import wave_pair_maintenance as wave_maintenance
            return wave_maintenance.inspect(x.workspace,x.request,x.qualification,x.proof,record)
        if x.operation=='inspect':return cm.inspect(x.workspace,x.request,x.qualification,x.proof,record)
        result=cm.compare(record,x.old_workspace,x.old_request,x.old_qualification,x.old_proof,
                          x.workspace,x.request,x.qualification,x.proof)
        if x.check:need(canonical(result)==canonical(documents(x.check,cm.LIMIT)),'MAINTENANCE_COMPARISON_REPLAY')
        return result
    if x.command=='providers':
        inventory=registry.inventory()
        if not x.actions:return inventory
        for item in inventory['providers']:
            if item['id'] in ('TYPESCRIPT_CURRENT_RAW_CALL','PYTHON_CURRENT_RAW_CALL'):
                mode='DYNAMIC_RAW_STATIC'
                actions=['qualify','assess','verify','batch','maintain-intake','maintain-inspect','maintain-compare','maintain-reissue']
                limits=['no actual application or probe authority']
            elif item['id']=='CPP_CURRENT_WAVE_SERIAL_PAIR':
                mode='PINNED_CURRENT_BYTES_STATIC'
                actions=['qualify','assess','verify','maintain-intake','maintain-inspect']
                limits=['changed-source comparison and reissue unavailable; fixed existing header/test bytes only',
                        'no batch, actionable or actual application/probe authority']
            elif item['id']=='CPP_CURRENT_WAVE_ARCHIVE_REPEAT_SUFFIX':
                mode='PINNED_CURRENT_BYTES_ARCHIVED_CONDITIONAL_CALLER'
                actions=['qualify','assess','verify']
                limits=['archived text and declared conditional premises only; no current typed caller or initialized reachability',
                        'no batch, maintenance, actionable, actual application or probe authority']
            else:mode='UNREGISTERED';actions=[];limits=['no supported actions']
            item['qualificationMode']=mode
            item['supportedActions']=actions if item['status']=='REGISTERED_DESCRIPTOR_IDENTITY_ONLY' else []
            item['actionLimits']=limits
            if item['status']=='REGISTERED_DESCRIPTOR_IDENTITY_ONLY':
                d=registry.descriptor(item['id'])
                item['qualificationInputs']=[{'role':'SOURCE','file':d['sourceFile']}]
                if item['id'] in ('CPP_CURRENT_WAVE_SERIAL_PAIR','CPP_CURRENT_WAVE_ARCHIVE_REPEAT_SUFFIX'):
                    item['qualificationInputs']=[{'role':'HEADER','file':d['sourceFile']},
                                                 {'role':'DIAGNOSTIC_TEST_OPEN','file':d['diagnosticTestFile']}]
                    item['externalQualificationReceiptRequired']=True
        inventory['actionView']='STATIC_ROUTE_METADATA_NOT_SOURCE_QUALIFICATION'
        return inventory
    if x.command=='qualify':return registry.select(x.provider).qualify(x.workspace,documents(x.source_request))
    if x.command=='impact':
        from src.assessment import impact_catalog
        need(x.scenario!=x.check or x.scenario!='-','CURRENT_AMBIGUOUS_INPUT')
        req=None if x.scan else documents(x.scenario)
        if x.check:return impact_catalog.check(req,documents(x.check,4_194_304))
        result=impact_catalog.issue(req)
        return result if x.proof else impact_catalog.summary(result)
    need(x.request!='-' or x.command!='verify' or x.proof!='-','CURRENT_AMBIGUOUS_INPUT')
    req=documents(x.request)
    markdown=getattr(x,'output_format','json')=='markdown'
    if markdown:
        need(not x.actionable and type(req) is dict
             and req.get('format')=='sbs.assessment-current-batch/1'
             and req.get('provider') in ('PYTHON_CURRENT_RAW_CALL','TYPESCRIPT_CURRENT_RAW_CALL'),'CURRENT_REPORT_VIEW_SCOPE')
    if x.actionable:
        from src.assessment import actionable
        need(actionable.supported(req),'CURRENT_ACTIONABLE_SCOPE')
    if type(req) is dict and req.get('format')=='sbs.assessment-current-continuation/1':
        need(bool(x.workspace) and bool(x.qualification) and x.qualification!='-','CURRENT_CONTINUATION_INPUT_REQUIRED')
        from src.assessment import current_continuation as owner
        if x.command=='verify':
            from src.assessment import current_maintenance as cm
            return owner.check(x.workspace,req,x.qualification,cm.load(x.proof,owner.LIMIT)[1])
        result=owner.issue(x.workspace,req,x.qualification)
        return result if x.proof else owner.summary(result)
    if type(req) is dict and req.get('format')=='sbs.assessment-current-batch/1':
        need(bool(x.workspace) and bool(x.qualification) and x.qualification!='-','CURRENT_BATCH_INPUT_REQUIRED')
        from src.assessment import current_batch
        if x.command=='verify':
            proof=documents(x.proof,current_batch.PROOF_DOCUMENT_LIMIT)
            report=current_batch.check(x.workspace,req,x.qualification,proof)
            if markdown:
                try:
                    from src.assessment.report_view import render_current_batch
                    return _MarkdownOutput(render_current_batch(report,req,proof,verified_in_this_call=True))
                except Exception:
                    # A display problem must not change the owner's check result.
                    print('Markdown view unavailable; returning original verified JSON.',file=sys.stderr)
            return report
        result=current_batch.issue(x.workspace,req,x.qualification)
        return result if x.proof else current_batch.summary(result)
    if type(req) is dict and req.get('format')=='sbs.assessment-current-raw/1':
        need(bool(x.workspace) and bool(x.qualification) and x.qualification!='-','CURRENT_RAW_INPUT_REQUIRED')
        owner=registry.select(req.get('provider'))
        if x.command=='verify':return owner.check(x.workspace,req,x.qualification,documents(x.proof,4_194_304))
        result=owner.issue(x.workspace,req,x.qualification)
        return result if x.proof else owner.summary(result)
    need(x.workspace is None and x.qualification is None,'CURRENT_LEGACY_INPUT_MISMATCH')
    from src.assessment import entry_catalog
    if x.command=='verify':
        proof=documents(x.proof,4_194_304)
        report=entry_catalog.check(req,proof)
        return actionable.present(req,proof,report) if x.actionable else report
    result=entry_catalog.issue(req)
    if x.proof:return result
    report=entry_catalog.summary(result)
    return actionable.present(req,result,report) if x.actionable else report


if __name__=='__main__':
    try:
        output=main()
        print(output.text if type(output) is _MarkdownOutput else canonical(output))
    except Exception as e:
        reason=str(e) if type(e) is ValueError else ''
        if not re.fullmatch(r'[A-Z][A-Z_0-9]{1,96}',reason):reason='UNQUALIFIED_'+type(e).__name__.upper()
        print(json.dumps({'checked':False,'primaryStatus':'UNKNOWN','reason':reason,
                          'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}))
        sys.exit(2)
