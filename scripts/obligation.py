"""Check outstanding obligations over a reviewed source slice or a declared event plan."""
from pathlib import Path
import json
import re
import sys
from time import perf_counter

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.evaluate import Parser, documents

BASE = ROOT / "experiments/obligation"


def main():
    start = last = perf_counter()
    timings = {}

    def mark(key):
        nonlocal last
        now = perf_counter()
        timings[key] = round(1000 * (now - last), 3)
        last = now

    parser = Parser(description=__doc__, allow_abbrev=False)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--case", choices=("storybook", "ocr"), help="reviewed source receipt")
    mode.add_argument("--plan", help="sbs.lifecycle/1 JSON plan, no source authority")
    parser.add_argument("--request", default=BASE / "safety.json", help="sbs.obligation/1 JSON")
    parser.add_argument("--live", action="store_true", help="reacquire the isolated cut from its pinned Git blob")
    output = parser.add_mutually_exclusive_group()
    output.add_argument("--proof", action="store_true", help="write the complete evidence envelope to stdout")
    output.add_argument("--check", help="rebuild and compare a prior envelope")
    parser.add_argument("--timing", action="store_true", help="write diagnostic elapsed milliseconds to stderr")
    flags = [opt.partition("=")[0] for opt in sys.argv[1:] if opt.startswith("--")]
    if len(flags) != len(set(flags)) or sys.argv[1:].count("-") > 1:
        raise ValueError("AMBIGUOUS_INPUT")
    args = parser.parse_args()
    if not __debug__ or sys.flags.optimize or (args.live and args.case is None):
        raise ValueError("UNSUPPORTED_MODE")
    from src.feedback.runtime import canonical
    from src.obligation import bridge, certificate, product
    request = documents(args.request)
    product.validate(request)
    expected = documents(args.check, 8_388_608) if args.check is not None else None
    if args.check is not None and type(expected) is not dict:
        raise ValueError("INVALID_PROOF")
    mark("setup")
    case = args.case or "plan"
    if args.live:
        data = bridge.capture(case)
        mark("freshQualificationAndReplay")
    elif args.case:
        data = documents(BASE / "receipts" / (case + "-source.json"), 1_048_576)
        mark("readReceipt")
    else:
        data = documents(args.plan, 131_072)
        mark("readPlan")
    proof = certificate.issue(case, data, request, mark)
    if expected is not None:
        certificate.check(proof, expected)
    rendered = canonical(proof if args.proof else certificate.report(proof))
    mark("sealCompareAndRender")
    if args.timing:
        timings["totalMs"] = round(1000 * (last - start), 3)
        print(canonical(timings), file=sys.stderr)
    print(rendered)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        code = str(error) if type(error) is ValueError else ""
        if not re.fullmatch(r"[A-Z][A-Z_0-9]{1,96}", code):
            code = "UNQUALIFIED_" + type(error).__name__.upper()
        print(json.dumps({"checked": False, "status": "UNKNOWN", "liveRuntime": "UNKNOWN", "reason": code}))
        sys.exit(2)
