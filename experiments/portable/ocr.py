"""Reissue the phase-24 requests. Separate agreement from certificate identity."""
import argparse
import json
from pathlib import Path
import subprocess
import sys


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OLD = ROOT / "experiments/feedback"
HASH_FIELDS = {"seal", "proofRef", "sourceRef", "semanticRef", "evidenceRef", "selectedBy", "stepRef", "beforeDigest"}


def projection(value):
    if isinstance(value, dict):
        return {k: projection(v) for k, v in value.items() if k not in HASH_FIELDS and (k, v) != ("adapterWork", {})}
    if isinstance(value, list):
        return [projection(v) for v in value]
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", type=Path)
    args = parser.parse_args()
    archived = json.loads((OLD / "evidence.json").read_bytes())
    output = subprocess.check_output([sys.executable, "-I", "-S", "-B", str(OLD / "replay.py")], cwd=ROOT)
    current = json.loads(output)
    if projection(current) != projection(archived):
        raise ValueError("OCR facts, decisions or work changed")
    for key, new in current["cases"].items():
        previous = archived["cases"][key]
        if any(new[field] == previous[field] for field in ("sourceRef", "semanticRef", "proofRef", "seal")):
            raise ValueError("a changed adapter must rebind its evidence")
    audit = {"format": "sbs.feedback.reissue/1", "cases": len(current["cases"]),
             "oldSeal": archived["seal"], "newSeal": current["seal"],
             "sameObservationsAndDecisions": True, "sameProofRefs": False}
    if args.check:
        if json.loads(args.check.read_bytes()) != audit:
            raise ValueError("fresh OCR issuance differs from the pinned migration")
        audit["checked"] = True
    print(json.dumps(audit, sort_keys=True))


if __name__ == "__main__":
    main()
