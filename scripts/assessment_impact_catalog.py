"""Scan the explicit extended assessment evidence roster, metadata only."""
from pathlib import Path
import sys,json,re
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.evaluate import Parser,documents
from src.feedback.runtime import canonical
from src.assessment import impact_catalog


def main():
    if not __debug__ or sys.flags.optimize:raise ValueError('OPTIMIZED_RUNTIME')
    p=Parser(description=__doc__,allow_abbrev=False)
    g=p.add_mutually_exclusive_group(required=True);g.add_argument('--scan',action='store_true');g.add_argument('--scenario')
    m=p.add_mutually_exclusive_group();m.add_argument('--proof',action='store_true');m.add_argument('--check')
    a=p.parse_args()
    if a.scenario==a.check=='-':raise ValueError('AMBIGUOUS_INPUT')
    req=None if a.scan else documents(a.scenario,32768)
    if a.check is not None:return impact_catalog.check(req,documents(a.check,4_194_304))
    p=impact_catalog.issue(req)
    return p if a.proof else impact_catalog.summary(p)

if __name__=='__main__':
    try:print(canonical(main()))
    except Exception as e:
        reason=str(e) if type(e) is ValueError else ''
        if not re.fullmatch(r'[A-Z][A-Z_0-9]{1,96}',reason):reason='UNQUALIFIED_'+type(e).__name__.upper()
        print(json.dumps({'checked':False,'reason':reason,'actualRuntime':'UNKNOWN','mayPromoteLive':False,
                          'actualProbeExecuted':False,'nativeReverificationPerformed':False}))
        sys.exit(2)
