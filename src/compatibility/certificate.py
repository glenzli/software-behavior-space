"""Issue witnesses or check their local conditions without invoking the solver."""
from pathlib import Path
from hashlib import sha256

from .schema import canonical, digest, fields, need, validate

_ROOT = Path(__file__).resolve().parents[2]


def _header(design, requirements):
    scope = validate(design, requirements)
    dependencies = ["scripts/evaluate.py", "src/feedback/__init__.py", "src/feedback/monitor.py",
                    *("src/compatibility/" + name + ".py"
                      for name in ("__init__", "schema", "solve", "check", "certificate"))]
    return {"format": "sbs.compatibility-certificate/1", "authority": "DECLARED_DESIGN",
            "liveRuntime": "UNKNOWN", "scope": scope, "designRef": digest(design),
            "requirementRefs": [digest(r) for r in requirements],
            "tools": {name: sha256((_ROOT / name).read_bytes()).hexdigest() for name in dependencies}}


def _verify_core(design, requirements, core):
    from .check import verify
    fields(core, "indices proof relaxations minimality")
    ids = core["indices"]
    need(type(ids) is list and ids and all(type(i) is int and 0 <= i < len(requirements) for i in ids)
         and ids == sorted(set(ids)), "CORE_INDEX")
    selected = [requirements[i] for i in ids]
    need(verify(design, selected, core["proof"]) and core["proof"]["status"] == "UNSAT",
         "CORE_NOT_REFUTED")
    rows = core["relaxations"]
    need(type(rows) is list and len(rows) == len(ids), "CORE_MISSING_DELETION")
    all_sat = True
    for i, row in zip(ids, rows):
        fields(row, "drop proof")
        need(type(row["drop"]) is int and row["drop"] == i, "CORE_DELETION")
        rest = [requirements[j] for j in ids if i != j]
        need(verify(design, rest, row["proof"], horizon=requirements[0]["H"])
             and row["proof"]["status"] != "UNSAT", "CORE_INCOMPLETE")
        all_sat &= row["proof"]["status"] == "SAT"
    need(core["minimality"] == ("INCLUSION_MINIMAL" if all_sat else "UNRESOLVED"), "CORE_MINIMALITY")


def check(design, requirements, certificate):
    from .check import verify, gaps
    header = _header(design, requirements)
    need(type(certificate) is dict and set(certificate) == {*header, "status", "proof", "gaps", "core", "seal"},
         "INVALID_DESIGN_RECEIPT")
    need(canonical({k: certificate[k] for k in header}) == canonical(header), "STALE_DESIGN_RECEIPT")
    payload = {k: v for k, v in certificate.items() if k != "seal"}
    need(digest(payload) == certificate["seal"], "DESIGN_SEAL")
    proof = payload["proof"]
    try:
        if not verify(design, requirements, proof):
            raise ValueError("PROOF_REJECTED")
        need(payload["status"] == proof["status"], "DESIGN_VERDICT")
        need(canonical(payload["gaps"]) == canonical(gaps(design, requirements)), "GAP_COVERAGE")
        if proof["status"] == "UNSAT":
            _verify_core(design, requirements, payload["core"])
        else:
            need(payload["core"] is None, "UNEXPECTED_CONFLICT")
    except (IndexError, KeyError, TypeError, ValueError) as error:
        raise ValueError("INVALID_DESIGN_PROOF") from error
    return {"checked": True, "status": proof["status"], "seal": certificate["seal"]}


def issue(design, requirements):
    from .solve import analyze
    header = _header(design, requirements)
    proof, gaps, core = analyze(design, requirements)
    payload = {**header, "status": proof["status"], "proof": proof, "gaps": gaps, "core": core}
    receipt = {**payload, "seal": digest(payload)}
    check(design, requirements, receipt)
    return receipt
