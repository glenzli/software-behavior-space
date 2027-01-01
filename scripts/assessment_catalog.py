"""Current static assessment catalog; method scope and older providers."""
from pathlib import Path
import sys,json,re
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.evaluate import Parser,documents
from src.feedback.runtime import canonical
from src.assessment import entry_catalog


def main():
    if not __debug__ or sys.flags.optimize:raise ValueError('OPTIMIZED_RUNTIME')
    p=Parser(description=__doc__,allow_abbrev=False)
    p.add_argument('--request',required=True)
    g=p.add_mutually_exclusive_group();g.add_argument('--proof',action='store_true');g.add_argument('--check')
    a=p.parse_args()
    if a.request==a.check=='-':raise ValueError('AMBIGUOUS_INPUT')
    req=documents(a.request)
    if a.check is not None:return entry_catalog.check(req,documents(a.check,4_194_304))
    result=entry_catalog.issue(req)
    return result if a.proof else entry_catalog.summary(result)

if __name__=='__main__':
    try:print(canonical(main()))
    except Exception as e:
        reason=str(e) if type(e) is ValueError else ''
        if not re.fullmatch(r'[A-Z][A-Z_0-9]{1,96}',reason):reason='UNQUALIFIED_'+type(e).__name__.upper()
        print(json.dumps({'format':'sbs.assessment-entry-report/1','checked':False,'primaryStatus':'UNKNOWN',
                          'reason':reason,'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False}))
        sys.exit(2)
