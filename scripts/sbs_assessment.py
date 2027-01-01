"""Active SBS facade. Source qualification and assessment are distinct steps."""
from pathlib import Path
import sys,json,re
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.evaluate import Parser,documents
from src.feedback.runtime import canonical
from src.assessment import raw_ts


def assert_(ok,reason):
    if not ok:raise ValueError(reason)


def main():
    if not __debug__ or sys.flags.optimize:raise ValueError('OPTIMIZED_RUNTIME')
    p=Parser(description=__doc__,allow_abbrev=False)
    s=p.add_subparsers(dest='command',required=True)
    q=s.add_parser('qualify',allow_abbrev=False);q.add_argument('--provider',required=True)
    q.add_argument('--workspace',required=True);q.add_argument('--source-request',required=True)
    a=s.add_parser('assess',allow_abbrev=False);a.add_argument('--request',required=True)
    a.add_argument('--workspace');a.add_argument('--qualification');a.add_argument('--proof',action='store_true')
    v=s.add_parser('verify',allow_abbrev=False);v.add_argument('--request',required=True);v.add_argument('--proof',required=True)
    v.add_argument('--workspace');v.add_argument('--qualification')
    i=s.add_parser('impact',allow_abbrev=False);g=i.add_mutually_exclusive_group(required=True)
    g.add_argument('--scan',action='store_true');g.add_argument('--scenario');m=i.add_mutually_exclusive_group()
    m.add_argument('--proof',action='store_true');m.add_argument('--check')
    x=p.parse_args()
    if x.command=='qualify':
        assert_(x.provider==raw_ts.PROVIDER,'ACTIVE_UNREGISTERED_RAW_PROVIDER')
        return raw_ts.qualify(x.workspace,documents(x.source_request))
    if x.command=='impact':
        from src.assessment import impact_catalog
        assert_(x.scenario!=x.check or x.scenario!='-','ACTIVE_AMBIGUOUS_INPUT')
        req=None if x.scan else documents(x.scenario)
        if x.check:return impact_catalog.check(req,documents(x.check,4_194_304))
        result=impact_catalog.issue(req)
        return result if x.proof else impact_catalog.summary(result)
    assert_(x.request!='-' or x.command!='verify' or x.proof!='-','ACTIVE_AMBIGUOUS_INPUT')
    req=documents(x.request)
    is_raw=type(req) is dict and req.get('format')=='sbs.assessment-current-raw/1'
    if is_raw:
        assert_(bool(x.workspace) and bool(x.qualification) and x.qualification!='-','ACTIVE_RAW_INPUT_REQUIRED')
        if x.command=='verify':return raw_ts.check(x.workspace,req,x.qualification,documents(x.proof,4_194_304))
        result=raw_ts.issue(x.workspace,req,x.qualification)
        return result if x.proof else raw_ts.summary(result)
    assert_(x.workspace is None and x.qualification is None,'ACTIVE_LEGACY_INPUT_MISMATCH')
    from src.assessment import entry_catalog
    if x.command=='verify':return entry_catalog.check(req,documents(x.proof,4_194_304))
    result=entry_catalog.issue(req)
    return result if x.proof else entry_catalog.summary(result)


if __name__=='__main__':
    try:print(canonical(main()))
    except Exception as e:
        reason=str(e) if type(e) is ValueError else ''
        if not re.fullmatch(r'[A-Z][A-Z_0-9]{1,96}',reason):reason='UNQUALIFIED_'+type(e).__name__.upper()
        print(json.dumps({'checked':False,'primaryStatus':'UNKNOWN','reason':reason,
                          'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}))
        sys.exit(2)
