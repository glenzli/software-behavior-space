"""Audit the deployable part of the reviewed Storybook two-step schedule."""
from pathlib import Path
import json
import re
import sys
from time import perf_counter

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.evaluate import Parser, documents


def main():
    first = last = perf_counter()
    times = {}

    def mark(key):
        nonlocal last
        now = perf_counter()
        times[key] = round(1000 * (now - last), 3)
        last = now

    if not __debug__ or sys.flags.optimize:
        raise ValueError("OPTIMIZED_RUNTIME")
    from src.enforcement import certificate
    from src.feedback.runtime import canonical
    parser = Parser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--live", action="store_true", help="serially recheck the fixed source and controlled probes")
    parser.add_argument("--words", type=int, default=4, help="count requested words of length 3 to 100, default 4")
    output = parser.add_mutually_exclusive_group()
    output.add_argument("--proof", action="store_true")
    output.add_argument("--guard", action="store_true", help="emit the reviewed experimental pre-accept filter")
    output.add_argument("--check", help="rebuild all layers and compare a previously issued certificate")
    parser.add_argument("--timing", action="store_true")
    options = [arg.partition("=")[0] for arg in sys.argv[1:] if arg.startswith("--")]
    args = parser.parse_args()
    if len(options) != len(set(options)):
        raise ValueError("AMBIGUOUS_INPUT")
    if args.check is not None:
        prior = documents(args.check, 2_097_152)
    mark("setup")
    proof = certificate.issue(args.words, live=args.live, mark=mark)
    if args.check is not None:
        certificate.verify(proof, prior)
    value = proof if args.proof else proof["guard"] if args.guard else certificate.summary(proof)
    result = canonical(value)
    mark("sealCompareRender")
    if args.timing:
        print(canonical({**times, "totalMs": round(1000 * (last - first), 3)}), file=sys.stderr)
    print(result)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        reason = str(error) if type(error) is ValueError else ""
        if not re.fullmatch(r"[A-Z][A-Z_0-9]{1,96}", reason):
            reason = "UNQUALIFIED_" + type(error).__name__.upper()
        print(json.dumps({"checked": False, "status": "UNKNOWN", "reason": reason, "liveRuntime": "UNKNOWN"}))
        sys.exit(2)
