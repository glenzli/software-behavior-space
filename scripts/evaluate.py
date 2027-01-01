"""Evaluate a source cut or check compatibility over an explicit design."""
import argparse
import json
from pathlib import Path
import re
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise ValueError("INVALID_ARGUMENTS")


def read(path, limit):
    if path == "-":
        raw = sys.stdin.buffer.read(limit + 1)
    else:
        if not Path(path).is_file():
            raise ValueError("NOT_A_FILE")
        with open(path, "rb") as stream:
            raw = stream.read(limit + 1)
    if not raw or len(raw) > limit:
        raise ValueError("INPUT_SIZE")
    return raw


def unique(entries):
    result = {}
    for k, v in entries:
        if k in result:
            raise ValueError("DUPLICATE_FIELD")
        result[k] = v
    return result


def documents(path, limit=32_768):
    def reject(value):
        raise ValueError("NON_INTEGER_NUMBER")
    return json.loads(read(path, limit).decode("utf-8"), object_pairs_hook=unique,
                      parse_float=reject, parse_constant=reject)


def main():
    parser = Parser(description=__doc__, allow_abbrev=False)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--source", help="reviewed source file or - (adapter selected by the contract)")
    mode.add_argument("--design", help="sbs.design/1 JSON, no program execution")
    parser.add_argument("--request", action="append", required=True,
                        help="sbs.evaluate/1 JSON, repeat to compare 2..8 scoped requirements")
    parser.add_argument("--budget", type=int, help="maximum exact point refinements per source evaluation (0..16)")
    parser.add_argument("--before-source", help="optional earlier source, independently qualified")
    parser.add_argument("--before-request", help="optional earlier contract")
    parser.add_argument("--check", help="check a proof against its design or reissue a source evaluation")
    args = parser.parse_args()
    if list(vars(args).values()).count("-") + args.request.count("-") > 1:
        raise ValueError("AMBIGUOUS_STDIN")
    if not __debug__ or sys.flags.optimize:
        raise ValueError("OPTIMIZED_RUNTIME")
    if args.design is not None:
        if any(x is not None for x in (args.before_source, args.before_request, args.budget)) or len(args.request) > 8:
            raise ValueError("INVALID_DESIGN_ARGUMENTS")
        from src.compatibility.certificate import issue, check
        design = documents(args.design, 262_144)
        requests = [documents(path) for path in args.request]
        if args.check is not None:
            return check(design, requests, documents(args.check, 16_777_216))
        return issue(design, requests)

    multiple = len(args.request) > 1
    if multiple and (len(args.request) > 8 or any(
            x is not None for x in (args.before_source, args.before_request, args.budget))):
        raise ValueError("INVALID_FIXED_ARGUMENTS")
    from src.feedback.flow import evaluate
    from src.feedback.runtime import canonical

    raw = read(args.source, 131_072)
    expected = None if args.check is None else documents(args.check, 16_777_216)
    if multiple:
        from src.compatibility.fixed import evaluate_fixed
        result = evaluate_fixed(raw, [documents(path) for path in args.request])
    else:
        req = documents(args.request[0])
        before = None
        if args.before_source is not None or args.before_request is not None:
            before = (raw if args.before_source is None else read(args.before_source, 131_072),
                      req if args.before_request is None else documents(args.before_request))
        result = evaluate(raw, req, args.budget if args.budget is not None else 0, before)
    if args.check is not None:
        if canonical(result) != canonical(expected):
            raise ValueError("STALE_OR_DIFFERENT_EVIDENCE")
        return {"checked": True, "status": result["status"], "seal": result["seal"]}
    return result


if __name__ == "__main__":
    try:
        print(json.dumps(main(), sort_keys=True, ensure_ascii=True, separators=(",", ":")))
    except Exception as error:
        # Refuse malformed or unsupported inputs without echoing application text.
        code = str(error) if type(error) is ValueError else ""
        if not re.fullmatch("[A-Z][A-Z_0-9]{1,96}", code):
            code = "UNQUALIFIED_" + type(error).__name__.upper()
        print(json.dumps({"status": "UNKNOWN", "reason": code, "checked": False,
                          "liveRuntime": "UNKNOWN"}))
        sys.exit(2)
