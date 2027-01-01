"""Synthesize a nonblocking schedule or audit all paths in a static one-step cut."""
from pathlib import Path
import json
import re
import sys
from time import perf_counter

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.evaluate import Parser, documents


def main():
    start = last = perf_counter()
    timings = {}

    def mark(key):
        nonlocal last
        now = perf_counter()
        timings[key] = round(1000 * (now - last), 3)
        last = now

    if not __debug__ or sys.flags.optimize:
        raise ValueError("OPTIMIZED_RUNTIME")
    from src.environment import certificate, source
    from src.feedback.runtime import canonical
    parser = Parser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--case", choices=source.CASES, required=True)
    parser.add_argument("--request", required=True, help="sbs.environment/1 JSON or -")
    parser.add_argument("--stage", type=int, help="admit only the first N point observations of an existing ledger")
    parser.add_argument("--live", action="store_true", help="reacquire controlled evidence or recheck static source bytes")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--proof", action="store_true")
    mode.add_argument("--check", help="compare an existing certificate against freshly computed scope and policy")
    parser.add_argument("--timing", action="store_true")
    opts = [v.partition("=")[0] for v in sys.argv[1:] if v.startswith("--")]
    args = parser.parse_args()
    if len(opts) != len(set(opts)) or args.check == args.request == "-":
        raise ValueError("AMBIGUOUS_INPUT")
    request = documents(args.request)
    if args.check is not None:
        prior = documents(args.check, 8_388_608)
    mark("setup")
    proof = certificate.issue(args.case, request, live=args.live, stage=args.stage, mark=mark)
    if args.check is not None:
        certificate.verify(proof, prior)
    output = canonical(proof if args.proof else certificate.summary(proof))
    mark("sealCompareRender")
    if args.timing:
        timings["totalMs"] = round(1000 * (last - start), 3)
        print(canonical(timings), file=sys.stderr)
    print(output)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        reason = str(error) if type(error) is ValueError else ""
        if not re.fullmatch(r"[A-Z][A-Z_0-9]{1,96}", reason):
            reason = "UNQUALIFIED_" + type(error).__name__.upper()
        print(json.dumps({"checked": False, "status": "UNKNOWN", "reason": reason, "liveRuntime": "UNKNOWN"}))
        sys.exit(2)
