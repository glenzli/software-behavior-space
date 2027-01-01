"""Restricted two-key accept ABI. Bind actions by the qualified operation and owner."""
from ..feedback.runtime import canonical
from ..obligation.machine import need
from ..obligation.storybook import ACTIONS, RENAMINGS
from . import control
from .domain import census


def _owners(product):
    return {s["id"]: sorted(t["holder"] for t in s["values"]["live"]) for s in product["states"]}


def rights(product, mode, scope):
    """The caller may gate admission. Outcome order belongs to the promise provider."""
    need(mode in ("driver", "passive", "beforeAccept", "beforePromote", "chargeBusy"), "BAD_BOUNDARY")
    need(tuple(a["id"] for a in product["actions"]) == ACTIONS, "STALE_ACTION_ABI")
    binding = scope["opportunities"]

    def classify(params, held):
        op, owner = params["op"], params["job"]
        if mode == "driver":
            return "gate"
        role = binding[op]["held" if owner in held else "free"]
        if mode == "passive" and role == "gate":
            return "external"
        if owner in held and "refusedAt" in binding[op]:
            if mode == "beforePromote":
                return "gate"  # The direct driver can still deliver a busy start.
            if mode == "chargeBusy":
                # Even granting free denial of other starts, this refusal ticks.
                return "external"
        return role

    return {s: {a["id"]: classify(a["params"], held) for a in product["actions"]}
            for s, held in _owners(product).items()}


def views(product):
    owners = _owners(product)
    return {"constant": {s: "*" for s in owners},
            "busy": {s: str(int(bool(held))) for s, held in owners.items()},
            "holders": {s: canonical(held) for s, held in owners.items()}}


def _notices(product, observed):
    owners = _owners(product)
    table = {s: {} for s in owners}
    for r in product["rows"]:
        a, s = r["actionId"], r["stateId"]
        op, owner = a.split("-")
        changes = (op == "start") != (owner in owners[s])
        name = ("add:" if op == "start" else "release:") + owner
        table[s][a] = a if observed == "all" else name if observed == "writes" and changes else None
    return table


def _offers(checked):
    return {s: row["allow"] for s, row in checked["offeredFrom"].items()}


def candidates(proof):
    """Do not promote failed windows, a blocked union or an open policy into a schedule."""
    memory = proof["memoryless"]["holders"]
    plans = {"greatest": _offers(proof["schedule"])}
    for i, entry in enumerate(memory["maximal"], 1):
        plans["holders" + str(i)] = {s: entry["enabled"].get(o, []) for s, o in memory["observations"].items()}
    for window in proof["windows"]:
        if window["status"] == "CLOSED":
            plans["window" + str(window["width"])] = _offers(window)
    return plans


def qualify(proof, scope):
    """Project the approved schedules, then resynthesize with the same obligation kernel."""
    product, model = proof["product"], proof["arena"]
    plans = candidates(proof)
    sensors = views(product)
    silent = _notices(product, "none")
    answers = {}
    for mode in ("passive", "beforeAccept", "beforePromote", "chargeBusy"):
        access = rights(product, mode, scope)
        arena = control.bind(model, access)
        best = control.synthesize(product, arena)
        record = {"rights": access, "synthesis": best}
        if mode in ("passive", "beforeAccept"):
            record["candidates"] = {name: control.audit(product, model, access, masks, sensors, silent)
                                    for name, masks in plans.items()}
        if "reachable" in best:
            offer = {s: row["allow"] for s, row in best["reachable"].items()}
            recipe = control.audit(product, model, access, offer, sensors, silent)
            need(recipe["status"] == "CLOSED" and recipe["originalLanguage"] == "EXACT", "GUARD_REPLAY")
            record["implementation"] = recipe
            if mode == "beforeAccept":
                record["transport"] = control.transport(arena, access, best["reachable"], sensors["busy"], RENAMINGS)
        answers[mode] = record
    access = rights(product, "driver", scope)
    histories = {}
    for observer in ("writes", "all"):
        report = control.audit(product, model, access, plans["greatest"], {"holders": sensors["holders"]},
                               _notices(product, observer))
        need(report["status"] == "CLOSED" and report["originalLanguage"] == "EXACT", "DRIVER_DRIFT")
        histories[observer] = report["views"]["holders"]
    return {"boundaries": answers, "driverObservation": histories}


def compile_guard(report):
    """Export only the verified memoryless pre-call projection, denying unknown keys."""
    manual = report["boundaries"]["beforeAccept"]
    need(manual["synthesis"]["solution"]["status"] == "SAT", "NO_CALLER_POLICY")
    projection = manual["implementation"]["views"]["busy"]["memoryless"]
    need(projection["status"] == "EXACT", "UNAVAILABLE_GUARD_SENSOR")
    return projection["table"]


def measure(proof, report, horizon):
    """All counts start on the same raw alphabet, including absent driver commands."""
    model = proof["arena"]
    manual = report["boundaries"]["beforeAccept"]
    physical = {s: [a for a in model["actions"] if row[a] != "absent"] for s, row in manual["rights"].items()}
    guarded = _offers(manual["implementation"])
    return {"all": census(model, horizon), "driverMaximum": census(model, horizon, _offers(proof["schedule"])),
            "opportunities": census(model, horizon, support=physical),
            "guarded": census(model, horizon, guarded, support=physical)}
