"""Issue or independently replay an SBS evaluation from source bytes and a contract."""
import argparse
import json
from pathlib import Path
import re
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))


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
    parser.add_argument("--source", required=True, help="reviewed source file or - (adapter selected by the contract)")
    parser.add_argument("--request", required=True, help="sbs.evaluate/1 JSON")
    parser.add_argument("--budget", type=int, default=0, help="maximum exact point refinements per evaluation (0..16)")
    parser.add_argument("--before-source", help="optional earlier source, independently qualified")
    parser.add_argument("--before-request", help="optional earlier contract")
    parser.add_argument("--check", help="compare a prior receipt to a complete fresh issuance")
    args = parser.parse_args()
    if list(vars(args).values()).count("-") > 1:
        raise ValueError("AMBIGUOUS_STDIN")
    if not __debug__ or sys.flags.optimize:
        raise ValueError("OPTIMIZED_RUNTIME")
    from feedback.flow import evaluate
    from feedback.runtime import canonical

    raw = read(args.source, 131_072)
    req = documents(args.request)
    before = None
    if args.before_source is not None or args.before_request is not None:
        before = (raw if args.before_source is None else read(args.before_source, 131_072),
                  req if args.before_request is None else documents(args.before_request))
    expected = None if args.check is None else documents(args.check, 16_777_216)
    result = evaluate(raw, req, args.budget, before)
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
