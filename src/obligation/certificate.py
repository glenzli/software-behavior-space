"""Bind the lift, monitor, scope and strict quotient to the same evidence."""
from ..feedback.runtime import PINS, digest, files
from ..feedback.flow import program
from .balance import balance
from .bridge import binding, stages
from .machine import need
from .pins import ORIGINS
from .product import evaluate, validate
from .protocol import compile_plan
from .quotient import inspect_relation
from .residence import analyze

# Trust roots for offline source receipts. Live checking regenerates them.
ACCEPTED = {
    "ocr": "2ce7175edbdbd6fa301412718b52ca1d0824464698e06807a7d3396ba2bd9ef1",
    "storybook": "a692853a473a2d50869c86c3fcf648c4ad5c6fc59f148bd43f71d1feb124e787",
}


def tools(case):
    host = ["__init__", "balance", "bridge", "certificate", "product", "machine",
            "pins", "quotient", "protocol", "symmetry", "residence"]
    if case in ACCEPTED:
        host.append(case)
    checks = ["__init__", "certificate", "fixed", "schema", "projection", "solve", "check"]
    templates = []
    if case == "ocr":
        templates = ["experiments/feedback/fixture.py",
                     "experiments/observation-certificates/python-vertical-slice/py/ocr-private-mutation.py.txt"]
    pins = files("scripts/obligation.py", *templates,
                 *("src/obligation/" + item + ".py" for item in host),
                 *("src/compatibility/" + item + ".py" for item in checks))
    return {"theory": PINS, "host": program(), "bridge": pins}


def issue(case, data, request, mark=lambda _: None):
    validate(request)
    pins = tools(case)
    if case == "plan":
        inputs = [compile_plan(data)]
        authority = "DECLARED_PROTOCOL"
        origin = {"plan": data}
    else:
        need(case in ACCEPTED and data["seal"] == ACCEPTED[case], "UNREVIEWED_SOURCE_RECEIPT")
        inputs = [(relation, effects, {}) for relation, effects in stages(case, data)]
        authority = "CONDITIONAL_CONTROLLED_CUT"
        repo, revision, file, checksum = ORIGINS[case]
        origin = {"receipt": data["seal"], "repository": repo, "revision": revision, "file": file,
                  "sourceSHA": checksum, "environment": data["source"]["environment"],
                  "scope": data["source"]["scope"], "work": data["work"], "adapterWork": data["adapterWork"],
                  "repeatability": data["source"]["assumption"],
                  "linearNames": "Only one live owner-resource lifetime per slot, no delayed events across reuse."}
    mark("lowerAndBind")
    history = []
    for relation, effects, grants in inputs:
        product, stage = evaluate(relation, effects, request, grants)
        stage["balance"] = balance(product)
        history.append(stage)
    mark("productSolveAndBalance")
    permutations = binding(case).RENAMINGS if case in ACCEPTED else {}
    quotient = inspect_relation(product, history[-1]["rule"], permutations)
    mark("quotient")
    bound = {"status": "UNKNOWN", "reason": "REQUIRES_CLOSED_SAFE_UNTIMED_PRODUCT"}
    if request["due"] is None and quotient["invariant"] == "ALL_FINITE_PREFIXES":
        bound = analyze(product)
    mark("bound")
    need(tools(case) == pins, "PROGRAM_DRIFT")
    payload = {"format": "sbs.obligation-proof/1", "case": case, "authority": authority, "liveRuntime": "UNKNOWN",
               "origin": origin, "tools": pins, "request": request, "stages": history,
               "finalProduct": product, "quotient": quotient, "bound": bound}
    return {**payload, "seal": digest(payload)}


def check(expected, supplied):
    # Re-issue against the admitted bytes. The finite graph rule, independent
    # rank equations and compatibility checker are exercised by issue().
    need(supplied["case"] == expected["case"] and digest(supplied["origin"]) == digest(expected["origin"]),
         "STALE_SOURCE_OR_PLAN")
    need(digest(supplied["request"]) == digest(expected["request"]), "STALE_REQUIREMENT")
    need(digest(supplied["tools"]) == digest(expected["tools"]), "STALE_TOOLS")
    need(digest(supplied) == digest(expected), "INVALID_PROOF")


def report(proof):
    stages_ = proof["stages"]
    final = stages_[-1]
    result, q = final["result"], proof["quotient"]
    initial_gap = stages_[0]["traces"]["unknown"]
    return {"authority": proof["authority"], "case": proof["case"], "checked": True, "seal": proof["seal"],
            "liveRuntime": "UNKNOWN", "request": proof["request"], "status": result["status"],
            "safeThrough": result["safeThrough"], "bad": result["bad"], "unknown": result["unknown"],
            "reason": next((trace[-1]["outcome"]["reason"] for trace in final["traces"].values()
                            if trace and len(trace) <= proof["request"]["H"]), None),
            "safeByStage": [s["result"]["safeThrough"] for s in stages_],
            "firstGap": {"word": stages_[0]["result"]["unknown"]["word"],
                         "pendingAtCut": initial_gap[-1]["remaining"]["count"]} if initial_gap else None,
            "states": final["states"], "rows": final["rows"], "balance": final["balance"],
            "invariant": q.get("invariant"), "quotientStatus": q["status"],
            "bound": {k: v for k, v in proof["bound"].items() if k not in ("ranks", "birth")},
            "renamings": {name: item["status"] for name, item in q.get("renamings", {}).items()},
            "projections": {k: {"status": p["status"], "classes": len(p["classes"]) if p["status"] == "EXACT" else None,
                                "distinction": p.get("distinction"), "bound": p.get("oneStepBound", {}).get("status")}
                            for k, p in q["projections"].items()}}
