"""Requalify each archived fixed-source result, serially, through the public CLI."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))
from experiments.compatibility.replay import PAGE, REGION, read, request
from experiments.feedback.fixture import MUTANT, original
from experiments.portable.replay import DEFAULT_REPO, source
from src.compatibility.schema import need


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--python-only", action="store_true", help="no external repository or Node required")
    args = parser.parse_args()
    previous = read(HERE.parent / "portable/evidence.json")
    original_ocr = original()
    feedback = HERE.parent / "feedback"
    closed = [request("ocr-source-return-identity"), request("ocr-source-construct-identity")]
    partial = [feedback / "example-return-identity.json", feedback / "example-construct-identity.json"]
    scenarios = [("ocr", original_ocr, closed), ("ocr-mutant", MUTANT.read_bytes(), closed),
                 ("ocr-partial", original_ocr, partial)]
    if not args.python_only:
        scenarios.extend((name, source(DEFAULT_REPO, name), [PAGE, REGION]) for name in ("book0", "book1", "book2"))
    checks = {}
    for name, raw, requests in scenarios:
        path = HERE / "fixed" / (name + ".json")
        saved = read(path)
        command = [sys.executable, "-I", "-S", "-B", "scripts/evaluate.py", "--source", "-"]
        for rule in requests:
            command.extend(["--request", str(rule)])
        output = subprocess.run(command + ["--check", str(path)], input=raw, cwd=ROOT, capture_output=True, timeout=30)
        receipt = json.loads(output.stdout)
        need(output.returncode == 0 and receipt == {"checked": True, "status": saved["status"], "seal": saved["seal"]},
             name + " could not reissue the complete source receipt")
        if name.startswith("book"):
            old = previous["cases"]["region-" + name]
            need(all(saved[k] == old[k] for k in ("sourceRef", "semanticRef")), "source or STEP relation changed")
        checks[name] = {"status": receipt["status"], "points": saved["work"]["baseNativeMatches"],
                        "missing": len(saved["sourceGaps"])}
    print(json.dumps(checks, sort_keys=True))


if __name__ == "__main__":
    main()
