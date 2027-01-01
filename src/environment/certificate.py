"""Evidence chain from typed source cut to conditional scheduling results."""
from ..feedback.runtime import canonical, digest, files
from ..obligation import certificate as previous
from ..obligation import product
from ..obligation.balance import balance
from ..obligation.machine import need
from . import check, coarse, contract, game, policy, source


def _tools(case):
    env = ["__init__", "source", "contract", "game", "check", "policy", "coarse", "certificate"]
    extra = []
    if case in source.STATIC:
        extra = ["experiments/environment/" + case + "/" + f for f in ("cut.py", "manifest.json")]
    return {"obligation": previous.tools(case), "environment": files(
        "scripts/environment.py", *("src/environment/" + item + ".py" for item in env), *extra)}


def _limited(table, model, field):
    keys = {}
    for state in table["states"]:
        live = state["values"]["live"]
        value = len(live) if field == "count" else sorted(d["holder"] for d in live)
        keys[state["id"]] = canonical(value)
    result = coarse.enumerate_masks(model, keys)
    if result["status"] == "UNKNOWN":
        return result
    need(coarse.verify(model, keys, result), "COARSE_CHECK")
    for entry in result["maximal"]:
        masks = {s: entry["enabled"].get(o, []) for s, o in keys.items()}
        replay = policy.summarize(table, model, [masks])
        need(replay["status"] == "CLOSED", "COARSE_FORWARD_CHECK")
        entry["wordCounts"] = replay["wordCounts"]
    if len(result["maximal"]) > 1:
        joined = {sid: [a for a in model["actions"] if any(
            a in entry["enabled"].get(obs, []) for entry in result["maximal"])] for sid, obs in keys.items()}
        result["union"] = policy.summarize(table, model, [joined])
        need(result["union"]["status"] in ("COUNTEREXAMPLE", "INCOMPATIBLE"), "UNEXPECTED_MAXIMUM")
    return {"observations": keys, **result}


def _partitions(table):
    # Only actual first moves, never out-of-scope filler rows of a static cut.
    entries = {}
    for row in table["rows"]:
        if row["stateId"] != "state_0":
            continue
        outcome = row["outcome"]
        status = ("unknown" if outcome["kind"] == "unknown" else "bad" if outcome["breach"] else "pass")
        after = row["journal"][-1]["prefix"] if status == "bad" else row["afterPrefix"]
        entries[row["actionId"]] = {"status": status, "reason": outcome["reason"],
                                    "holders": sorted(d["holder"] for d in after["live"])}
    return entries


def issue(case, request, *, live=False, stage=None, mark=lambda _: None):
    rule = contract.validate(case, request)
    pins = _tools(case)
    relation, events, grants, origin = source.read(case, live, stage)
    mark("sourceAndBinding")
    table, audit = product.evaluate(relation, events, rule, grants)
    audit["balance"] = balance(table)
    model = game.arena(table, request["H"], request["always"])
    mark("productAndDistances")
    solution = game.solve(model)
    mark("synthesis")
    need(check.verify(model, solution), "RECURRENCE_MISMATCH")
    guarantee = {}
    for side in ("lower", "upper"):
        guarantee[side] = {"depth": game.depth(model, solution[side]),
                           "loss": game.loss(model, solution[side], side == "upper")}
    if solution["status"] == "SAT":
        schedule = policy.summarize(table, model, solution["lower"]["layers"])
        need(schedule["status"] in ("BOUNDED", "CLOSED"), "FORWARD_CHECK")
    else:
        schedule = None
    mark("checkAndReplay")
    comparisons = []
    for width in request["windows"]:
        result = policy.window(table, model, width)
        same = (schedule is not None and result["status"] == "CLOSED"
                and result["offeredFrom"] == schedule["offeredFrom"])
        comparisons.append({"width": width, **result, "matchesLower": same})
    mark("candidateWindows")
    limited = {}
    if request["H"] == "all":
        limited = {field: _limited(table, model, field) for field in ("count", "holders")}
    mark("coarseObservation")
    need(pins == _tools(case), "PROGRAM_DRIFT")
    payload = {"format": "sbs.environment-proof/1", "case": case, "liveRuntime": "UNKNOWN",
               "origin": origin, "tools": pins, "request": request,
               "contract": {"clear": "All actions required at every empty boundary",
                            "steps": "A driver command including rejection or idle. No clock or fairness assumption.",
                            "authority": "Only nonmandatory action labels can be gated. Enforcement not established."},
               "baseline": audit, "product": table, "firstMoves": _partitions(table),
               "arena": model, "solution": solution, "guarantee": guarantee, "schedule": schedule,
               "windows": comparisons, "memoryless": limited}
    return {**payload, "seal": digest(payload)}


def verify(fresh, supplied):
    need(type(supplied) is dict and supplied["case"] == fresh["case"]
         and digest(supplied["origin"]) == digest(fresh["origin"]), "STALE_EVIDENCE")
    need(digest(supplied["request"]) == digest(fresh["request"]), "STALE_CONTRACT")
    need(digest(supplied["tools"]) == digest(fresh["tools"]), "STALE_TOOLS")
    need(digest(supplied["arena"]) == digest(fresh["arena"]), "STALE_ARENA")
    need(check.verify(fresh["arena"], supplied["solution"]), "INVALID_SCHEDULE")
    for view, result in fresh["memoryless"].items():
        if result["status"] != "UNKNOWN":
            need(coarse.verify(fresh["arena"], result["observations"], supplied["memoryless"][view]),
                 "INVALID_COARSE_PROOF")
    need(digest(fresh) == digest(supplied), "PROOF_DIFFERS")


def summary(proof):
    schedule, solution = proof["schedule"], proof["solution"]
    base = proof["baseline"]["result"]
    initial = proof["firstMoves"]
    fields = ("status", "states", "allowed", "holders", "holdersAndAge", "wordCounts")
    scheduled = {k: schedule[k] for k in fields if k in schedule} if schedule else None
    if schedule and "minimal" in schedule:
        scheduled["minimum"] = len(schedule["minimal"]["classes"])
    return {"case": proof["case"], "authority": proof["origin"]["kind"], "liveRuntime": "UNKNOWN",
            "request": proof["request"], "checked": True, "seal": proof["seal"],
            "unrestricted": {k: base[k] for k in ("safeThrough", "bad", "unknown")},
            "initial": {k: [a for a, e in initial.items() if e["status"] == k] for k in ("pass", "bad", "unknown")},
            "status": solution["status"], "boundsAgree": solution["lower"] == solution["upper"],
            "depth": {k: v["depth"] for k, v in proof["guarantee"].items()},
            "schedule": scheduled,
            "windows": [{k: v for k, v in row.items() if k in ("width", "status", "matchesLower", "reason", "word")}
                        for row in proof["windows"]],
            "memoryless": {k: {field: v[field] for field in ("status", "reason", "maximal", "union") if field in v}
                           for k, v in proof["memoryless"].items()}}
