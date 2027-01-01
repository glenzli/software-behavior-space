"""Opt-in Wave pair goal-relative readout. Existing SBS routes remain unchanged."""
from pathlib import Path
import sys,json,re
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.evaluate import Parser,documents
from src.feedback.runtime import canonical
from src.assessment.wave_goal_projection import certificate as owner

def main():
    if not __debug__ or sys.flags.optimize:raise ValueError('OPTIMIZED_RUNTIME')
    parser=Parser(description=__doc__,allow_abbrev=False)
    sub=parser.add_subparsers(dest='mode',required=True)
    for mode in ('assess','verify'):
        p=sub.add_parser(mode,allow_abbrev=False)
        for name in ('request','workspace','qualification'):p.add_argument('--'+name,required=True)
        if mode=='assess':p.add_argument('--proof',action='store_true')
        else:p.add_argument('--proof',required=True)
    a=parser.parse_args()
    if a.qualification=='-' or a.mode=='verify' and a.request=='-' and a.proof=='-':
        raise ValueError('WAVE_PROJECTION_AMBIGUOUS_INPUT')
    req=documents(a.request,owner.REQUEST_LIMIT)
    if a.mode=='verify':return owner.check(a.workspace,req,a.qualification,documents(a.proof,owner.PROOF_LIMIT))
    result=owner.issue(a.workspace,req,a.qualification)
    return result if a.proof else owner.summary(result)

if __name__=='__main__':
    try:print(canonical(main()))
    except Exception as e:
        code=str(e) if type(e) is ValueError else ''
        if not re.fullmatch(r'[A-Z][A-Z_0-9]{1,96}',code):code='UNQUALIFIED_'+type(e).__name__.upper()
        print(json.dumps({'checked':False,'primaryStatus':'UNKNOWN','reason':code,
                          'actualRuntime':'UNKNOWN','actualProbeExecuted':False,'mayPromoteLive':False}))
        sys.exit(2)
