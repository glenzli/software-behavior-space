"""Fixed synthetic normalized statement goal proof. No workspace/source/runtime mode."""
import json,re,sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.evaluate import Parser
from src.feedback.runtime import canonical
from src.assessment.wave_goal_projection import synthetic_readout as s

def main():
    if not __debug__ or sys.flags.optimize:raise ValueError('OPTIMIZED_RUNTIME')
    p=Parser(description=__doc__,allow_abbrev=False);subs=p.add_subparsers(dest='cmd',required=True)
    a=subs.add_parser('assess',allow_abbrev=False);a.add_argument('--request',required=True);a.add_argument('--proof',action='store_true')
    v=subs.add_parser('verify',allow_abbrev=False);v.add_argument('--request',required=True);v.add_argument('--proof',required=True)
    a=p.parse_args();rb,r=s.load_doc(a.request,s.REQUEST_LIMIT)
    if a.cmd=='verify':
        pb,b=s.load_doc(a.proof,s.LIMIT);out=s.check(r,b)
        if s.bounded(a.proof,s.LIMIT)!=pb:raise ValueError('SYNTHETIC_INPUT_DRIFT')
    else:
        b=s.issue(r);out=b if a.proof else s.summary(b)
    if s.bounded(a.request,s.REQUEST_LIMIT)!=rb:raise ValueError('SYNTHETIC_INPUT_DRIFT')
    return out
if __name__=='__main__':
    try:print(canonical(main()))
    except Exception as e:
        reason=str(e) if type(e)is ValueError else ''
        if not re.fullmatch(r'[A-Z][A-Z_0-9]{1,96}',reason):reason='UNQUALIFIED_'+type(e).__name__.upper()
        print(json.dumps({'checked':False,'primaryStatus':'UNKNOWN','reason':reason,'actualRuntime':'UNKNOWN','currentSourceVerifierInvocations':0,'mayPromoteLive':False}));sys.exit(2)
