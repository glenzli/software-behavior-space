"""Replay quotient and policy checks using the declared design interface."""
import argparse
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))
from experiments.compatibility.replay import (PAGE, REGION, encoded, invoke, model, oracle, read,
                                               request, source_embedding)
from src.compatibility.certificate import check
from src.compatibility.projection import inspect
from src.compatibility.schema import canonical, digest, need


def restrict(design, policy):
    """Rebuild a closed design with only the selected responses. Refuse missing or extra cells."""
    cells = {(p["stateId"], p["actionId"]): p["option"] for p in policy}
    need(len(cells) == len(policy), "DUPLICATE_CHOICE")
    selected = []
    for row in design["rows"]:
        point = row["stateId"], row["actionId"]
        if point in cells:
            option = cells.pop(point)
            selected.append({**row, "open": False, "options": [o for o in row["options"] if o["id"] == option]})
    need(not cells, "UNMATCHED_CHOICE")
    ids = {p["stateId"] for p in policy} | set(design["initial"])
    ids.update(b["to"] for row in selected for o in row["options"] for b in o["branches"])
    # inspect() subsequently checks row coverage, target closure and option existence.
    return {**design, "states": [s for s in design["states"] if s["id"] in ids], "rows": selected}


def waiting_design(queue, jobs):
    """Only allow adding the still-waiting reply at the designated repeat cells."""
    changed = deepcopy(queue)
    touched = set()
    for row in changed["rows"]:
        job = row["actionId"].removeprefix("start-")
        if job in jobs and [opt["id"] for opt in row["options"]] == ["keep-queued"]:
            row["options"].append({"id": "report-waiting", "branches": [
                {"to": row["stateId"], "outcome": {"kind": "return", "value": "still-waiting"}}
            ]})
            touched.add(job)
    need(touched == set(jobs), "MISSING_REPEAT_CELL")
    return changed


def replay(stored=None):
    queue = read(model("promote-queue"))
    pair = [read(PAGE), read(REGION)]
    once = read(request("single-queue-reply"))
    cases = {"queue": pair, "noRepeat2": pair + [once],
             "noRepeat3": [dict(rule, H=3) for rule in pair + [once]]}
    variants = {name: queue for name in cases}
    for jobs in ("A", "B", "AB"):
        cases["wait" + jobs] = cases["noRepeat3"]
        variants["wait" + jobs] = waiting_design(queue, jobs)
    certificates = {}
    counts = {}
    for name, rules in cases.items():
        design = variants[name]
        if stored is None:
            with TemporaryDirectory(prefix="sbs-quotient-") as tmp:
                paths = [Path(tmp) / f"{i}.json" for i in range(len(rules))]
                for rule, path in zip(rules, paths):
                    path.write_bytes(encoded(rule))
                path = Path(tmp) / "model.json"
                path.write_bytes(encoded(design))
                receipt = invoke(path, paths)
        else:
            receipt = stored["certificates"][name]
        check(design, rules, receipt)
        proof = receipt["proof"]
        expected = oracle(design, rules, rules[0]["H"])
        need(all(proof[k] == expected[k] for k in ("status", "lower", "upper")), "ENUMERATION_DISAGREES")
        certificates[name] = receipt
        counts[name] = {"policies": expected["policies"], **expected["horizons"][-1]}

    before = inspect(queue, pair, ["held"])
    after = inspect(queue, pair, ["held"], receipt=certificates["queue"])
    fixed = restrict(queue, certificates["queue"]["proof"]["policy"])
    stronger = inspect(fixed, cases["noRepeat2"], ["held"])
    short = inspect(queue, cases["noRepeat2"], ["held"], receipt=certificates["noRepeat2"])
    need(before["status"] == stronger["status"] == "DISTINGUISHED", "MISSING_SEPARATION")
    need(after["status"] == "EXACT" and after["invariant"] == "ALL_FINITE_PREFIXES", "NOT_CLOSED")
    need(short.get("reason") == "NO_CERTIFIED_CHOICE", "OVEREXTENDED_POLICY")
    need([r["status"] for r in certificates.values()] == ["SAT", "SAT", "UNSAT", "UNSAT", "UNSAT", "SAT"],
         "UNEXPECTED_DECISION")
    repaired = inspect(variants["waitAB"], cases["waitAB"], ["held"], receipt=certificates["waitAB"])
    fine = inspect(variants["waitAB"], cases["waitAB"], ["held", "queued"], receipt=certificates["waitAB"])
    need(repaired["status"] == "DISTINGUISHED" and fine["status"] == "EXACT"
         and fine["invariant"] == "ALL_FINITE_PREFIXES", "REPAIR_NOT_CLOSED")
    core = certificates["noRepeat3"]["core"]
    need(core["indices"] == [0, 1, 2] and core["minimality"] == "INCLUSION_MINIMAL", "WRONG_CORE")

    binary = read(model("promote-binary"))
    embedding = source_embedding(binary)
    diagrams = {}
    for name, source in embedding["versions"].items():
        limited = restrict(binary, source["matched"])
        view = inspect(limited, pair, ["held"])
        need(view["status"] == "EXACT" and view["branches"] == source["rows"], "PARTIAL_EMBEDDING")
        diagrams[name] = {"states": view["reachable"], "steps": view["branches"],
                          "sourceRef": source["sourceRef"], "projectionRef": source["projectionRef"],
                          "diagram": sorted(view["quotient"], key=canonical)}
    need(diagrams["book0"]["diagram"] != diagrams["book1"]["diagram"] == diagrams["book2"]["diagram"],
         "OBSERVATION_ISOMORPHISM")
    tools = ["src/compatibility/projection.py", "experiments/compatibility/structure.py",
             "experiments/compatibility/replay.py"]
    body = {"format": "sbs.compatibility.structure/1", "authority": "DECLARED_DESIGN", "liveRuntime": "UNKNOWN",
            "tools": {p: sha256((ROOT / p).read_bytes()).hexdigest() for p in tools},
            "certificates": certificates, "counts": counts,
            "heldProjection": {"allChoices": before, "chosenPolicy": after, "withThirdRule": stronger,
                               "beyondTwoSteps": short, "repaired": repaired}, "refinedProjection": fine,
            "archiveSeal": embedding["archiveSeal"], "binaryRef": digest(binary), "archivedDiagrams": diagrams}
    return {**body, "seal": digest(body)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", type=Path, help="check supplied certificates and reconstruct their quotients")
    args = parser.parse_args()
    if args.check is None:
        print(canonical(replay()))
    else:
        saved = read(args.check)
        result = replay(saved)
        need(canonical(result) == canonical(saved), "STRUCTURE_DIFFERS")
        print(canonical({"checked": True, "seal": result["seal"], "counts": result["counts"]}))
