"""Fixed archive generated-effect goal assessment; no workspace/current-source mode."""
from pathlib import Path
import json,re,sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.evaluate import Parser
from src.feedback.runtime import canonical
from src.assessment.wave_goal_projection import generated as g

def main():
    if not __debug__ or sys.flags.optimize:raise ValueError('OPTIMIZED_RUNTIME')
    parser=Parser(description=__doc__,allow_abbrev=False);subs=parser.add_subparsers(dest='command',required=True)
    a=subs.add_parser('assess',allow_abbrev=False);a.add_argument('--request',required=True);a.add_argument('--proof',action='store_true')
    v=subs.add_parser('verify',allow_abbrev=False);v.add_argument('--request',required=True);v.add_argument('--proof',required=True)
    q=parser.parse_args();rb,r=g.load_doc(q.request,g.REQUEST_LIMIT)
    if q.command=='verify':
        pb,p=g.load_doc(q.proof,g.LIMIT);out=g.check(r,p)
        if g.bounded(q.proof,g.LIMIT)!=pb:raise ValueError('GENERATED_INPUT_DRIFT')
    else:
        p=g.issue(r);out=p if q.proof else g.summary(p)
    if g.bounded(q.request,g.REQUEST_LIMIT)!=rb:raise ValueError('GENERATED_INPUT_DRIFT')
    return out

if __name__=='__main__':
    try:print(canonical(main()))
    except Exception as e:
        reason=str(e) if type(e) is ValueError else ''
        if not re.fullmatch(r'[A-Z][A-Z_0-9]{1,96}',reason):reason='UNQUALIFIED_'+type(e).__name__.upper()
        print(json.dumps({'checked':False,'primaryStatus':'UNKNOWN','reason':reason,'currentSourceRechecked':False,
                          'actualRuntime':'UNKNOWN','actualProbeExecuted':False,'mayPromoteLive':False}))
        sys.exit(2)
