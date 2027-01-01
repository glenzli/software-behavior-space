"""Fixed archived generated typed-call readout; no current workspace/source mode."""
from pathlib import Path
import json,re,sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.evaluate import Parser
from src.feedback.runtime import canonical
from src.assessment import archived_generated_calls as a

def main():
    if not __debug__ or sys.flags.optimize:raise ValueError('OPTIMIZED_RUNTIME')
    p=Parser(description=__doc__,allow_abbrev=False);subs=p.add_subparsers(dest='cmd',required=True)
    s=subs.add_parser('assess',allow_abbrev=False);s.add_argument('--request',required=True);s.add_argument('--proof',action='store_true')
    v=subs.add_parser('verify',allow_abbrev=False);v.add_argument('--request',required=True);v.add_argument('--proof',required=True)
    opt=p.parse_args();rb,r=a.load_doc(opt.request,a.REQUEST_LIMIT)
    if opt.cmd=='verify':
        pb,b=a.load_doc(opt.proof,a.LIMIT);out=a.check(r,b)
        if a.bounded(opt.proof,a.LIMIT)!=pb:raise ValueError('ARCHIVED_CALL_INPUT_DRIFT')
    else:
        b=a.issue(r);out=b if opt.proof else a.summary(b)
    if a.bounded(opt.request,a.REQUEST_LIMIT)!=rb:raise ValueError('ARCHIVED_CALL_INPUT_DRIFT')
    return out
if __name__=='__main__':
    try:print(canonical(main()))
    except Exception as e:
        reason=str(e) if type(e)is ValueError else ''
        if not re.fullmatch(r'[A-Z][A-Z_0-9]{1,96}',reason):reason='UNQUALIFIED_'+type(e).__name__.upper()
        print(json.dumps({'checked':False,'primaryStatus':'UNKNOWN','reason':reason,'actualRuntime':'UNKNOWN','currentSourceVerifierInvocations':0,'mayPromoteLive':False}));sys.exit(2)
