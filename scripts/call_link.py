"""Offline composition of reviewed fixed Paint and Vox call-link archives."""
from pathlib import Path
import json
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.evaluate import Parser, documents
from src.call_link import admission, certificate
from src.feedback.runtime import canonical


def main():
    parser=Parser(description=__doc__,allow_abbrev=False)
    output=parser.add_mutually_exclusive_group()
    output.add_argument("--proof",action="store_true")
    output.add_argument("--check",type=Path)
    output.add_argument("--paint-source",type=Path,help="verify current source bytes separately, no runtime")
    args=parser.parse_args()
    if not __debug__ or sys.flags.optimize:
        raise ValueError("OPTIMIZED_RUNTIME")
    if args.paint_source is not None:
        _,qual,_,_=admission.load()
        value=admission.source_bytes(qual,args.paint_source)
    elif args.check is not None:
        proof=documents(args.check,2_097_152)
        certificate.check(proof)
        value=certificate.summary(proof)
    else:
        proof=certificate.issue()
        value=proof if args.proof else certificate.summary(proof)
    print(canonical(value))


if __name__=="__main__":
    try:main()
    except (ValueError,KeyError,TypeError,IndexError,OSError) as error:
        reason=str(error) if type(error) is ValueError and str(error).replace("_","").isalnum() and str(error).isupper() else "UNQUALIFIED_"+type(error).__name__.upper()
        print(json.dumps({"checked":False,"status":"UNKNOWN","reason":reason,"liveRuntime":"UNKNOWN"}))
        sys.exit(2)
