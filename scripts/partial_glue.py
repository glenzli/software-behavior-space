"""Read-only fixed archive composition witness intake."""
import argparse
import json
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from src.partial_glue import certificate

def main():
    p=argparse.ArgumentParser(description=__doc__,allow_abbrev=False)
    group=p.add_mutually_exclusive_group()
    group.add_argument("--proof",action="store_true")
    group.add_argument("--check",type=Path)
    args=p.parse_args()
    if not __debug__ or sys.flags.optimize:
        raise ValueError("PARTIAL_GLUE_OPTIMIZED_RUNTIME")
    if args.check is None:
        result=certificate.issue()
        if not args.proof:result=certificate.summary(result)
    else:
        if not args.check.is_file() or args.check.stat().st_size>2_097_152:raise ValueError("PARTIAL_GLUE_RECEIPT_LIMIT")
        result=certificate.check(json.loads(args.check.read_bytes()))
    print(certificate.canonical(result))

if __name__=="__main__":
    try:main()
    except (ValueError,KeyError,TypeError,IndexError,OSError,RecursionError) as error:
        print(json.dumps({"checked":False,"status":"UNKNOWN","reason":str(error),"liveRuntime":"UNKNOWN","mayPromoteLive":False}))
        sys.exit(2)
