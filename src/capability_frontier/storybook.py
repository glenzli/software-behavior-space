"""Admit a fixed optional-capability family over the old manual boundary.

Only this adapter knows Storybook's capability semantics. The boundary cover
never reconstructs app policy, effects or clock.
"""
from ..capabilities import memory, sensors, storybook
from ..enforcement import control, observe
from ..environment import check, game, policy
from ..feedback.runtime import digest
from ..obligation.machine import need

NAMES = ["gA", "gB", "busy", "completeTicks", "memoryBit"]
SLOTS = {"gA": ["state_2", "start-A"], "gB": ["state_1", "start-B"]}
LEVELS = ["optional-gate", "optional-gate", "ignorable-snapshot", "ignorable-complete-tick", "constant-extendable-register"]
CLOCK = "admission or settlement, excluding early false and pre-entry denial"


def bind(service, caller):
    values, cuts = storybook.derive(service, caller)
    model = service["arena"]
    initial, h, actions, rows, required = check._arena(model)
    passive = caller["boundaries"]["passive"]["rights"]
    active = caller["boundaries"]["beforeAccept"]["rights"]
    target = cuts["caller"][2]
    need(h == "all" and service["request"]["due"] == 2
         and caller["boundary"]["unit"] == CLOCK and service["request"] == caller["request"]
         and all(e["kind"] != "unknown" for row in rows.values() for e in row.values())
         and len(rows) == 9 and len(actions) == 6
         and sum(v != "absent" for row in passive.values() for v in row.values()) == 28,
         "FRONTIER_MODEL_SCOPE")
    need(all((passive[s][a] == "absent") == (active[s][a] == "absent") for s in rows for a in actions)
         and all(passive[s][a] == "external" and active[s][a] == "gate" for s, a in SLOTS.values())
         and all(v == "gate" for a,v in active[initial].items() if passive[initial][a] != "absent")
         and set(target) == {initial,"state_1","state_2"}, "FRONTIER_AUTHORITY_SCOPE")
    boundary = {"model": model, "values": values, "passive": passive, "active": active, "target": target}
    greatest, rights = arena(boundary, 31)
    least, _ = arena(boundary, 0)
    # Granting either slot never adds/removes a physical action or changes its
    # transition. All grants merely allow optional withholding of that slot.
    need(least["rows"] == greatest["rows"] and all(
         set(least["required"][s]) - set(greatest["required"][s]) == {a for x,a in SLOTS.values() if s==x}
         for s in rows), "FRONTIER_NOT_OPTIONAL")
    need(all(set(row["allow"]) == set(greatest["required"][s]) for s,row in target.items())
         and all(s in target and a not in target[s]["allow"] for s,a in SLOTS.values()),
         "FRONTIER_TARGET_NOT_FORCED")
    need(all(model["rows"][s][a]["kind"] == "pass" for s,row in target.items() for a in row["allow"]),
         "FRONTIER_TARGET_OPEN")
    scope = {"format":"sbs.optional-capabilities/1", "names":NAMES, "extension":LEVELS,
             "scope":"same mandatory nonblocking safety prefix; optional extensions only",
             "arenaRef":digest(model), "baseAuthorityRef":digest(least), "maximumAuthorityRef":digest(greatest),
             "fixedOpportunityRef":digest(greatest["rows"]), "targetRef":digest(target),
             "source": {"service":service["seal"],"caller":caller["seal"]}, "clock":CLOCK,
             "mandatory":"both idle starts and all externally available settlements", "slots":SLOTS,
             "tick":"exactly one delivered on admitted/settled transition before next query; no loss/phantom",
             "register":"at most two states (one otherwise), fixed known initial, update by delivered tick only",
             "snapshot":"fresh busy bit, can ignore", "liveRuntime":"UNKNOWN"}
    return boundary, scope


def arena(boundary, installed):
    model, passive, active = (boundary[k] for k in ("model", "passive", "active"))
    rights = {s:dict(m) for s,m in passive.items()}
    rights[model["initial"]] = dict(active[model["initial"]])
    for i,(s,a) in enumerate(SLOTS.values()):
        if installed & (1<<i): rights[s][a] = "gate"
    return control.bind(model, rights), rights


def interface(boundary, mask, rights, model):
    values = boundary["values"]
    target = boundary["target"]
    sensor = sensors.read(values, ("busy",) if mask & 4 else ())
    notices = {s:{a:"*" if mask & 8 else None for a in row["allow"]} for s,row in target.items()}
    return target, sensor, notices


def forced_target(boundary, model, proof):
    """Every winning controller realizes the archived exact policy here.

    The certified greatest policy bounds all others, and every offered move
    along its reachable prefix is mandatory. This rules out weaker safety
    policies as an escape from the observation conflict.
    """
    target = boundary["target"]
    masks = proof["lower"]["layers"][-1]
    paths, failure = policy._reachable(model,masks)
    need(failure is None and paths.keys()==target.keys() and all(
         masks[s] == target[s]["allow"] and set(masks[s]) == set(model["required"][s]) for s in paths),
         "FRONTIER_TARGET_NOT_FORCED")


def query(boundary, mask):
    # Install every *available* gate for this query. With optional grants,
    # the full-state relaxation dominates policies installing fewer; it can
    # emulate those by always granting the corresponding proposals.
    model, rights = arena(boundary, mask)
    proof = game.solve(model)
    need(check.verify(model, proof), "NATIVE_FRONTIER_PROOF")
    initial = {"mask":mask, "modelRef":digest(model), "native":proof}
    if proof["status"] != "SAT":
        return {**initial,"status":proof["status"],"kind":"native-bound"}
    forced_target(boundary, model, proof)
    target,sensor,notices = interface(boundary,mask,rights,model)
    compare = observe.compare(model,rights,target,sensor,notices)
    if compare["memoryless"]["status"] == "EXACT":
        return {**initial,"status":"SAT","kind":"snapshot","table":compare["memoryless"]["table"]}
    if mask & 16 and mask & 8:
        result = memory.analyze(model,rights,target,sensor,notices)
        if result.get("upper") in (1,2):
            return {**initial,"status":"SAT","kind":"register","machine":result["machine"]}
        return {**initial,"status":"UNKNOWN","kind":"unqualified-register"}
    why = compare["withNotices"] if mask & 16 else compare["memoryless"]
    if why["status"] == "CONFLICT":
        return {**initial,"status":"UNSAT","kind":"indistinguishable","conflict":why}
    return {**initial,"status":"UNKNOWN","kind":"unqualified-observation"}


def _prefix(model, target, notices, word):
    need(type(word) is list and len(word)<=64, "FRONTIER_PREFIX")
    sid, stream = model["initial"], []
    for a in word:
        need(a in model["required"][sid] and a in target[sid]["allow"], "FRONTIER_UNFORCED_PREFIX")
        label=notices[sid][a]
        if label is not None: stream.append(label)
        edge=model["rows"][sid][a]
        need(edge["kind"]=="pass", "FRONTIER_PREFIX_OPEN")
        sid=edge["to"]
    return sid, stream


def verify(boundary, row):
    """Native recurrences plus independent witness checks, no policy enumeration."""
    need(type(row) is dict and type(row.get("mask")) is int and 0<=row["mask"]<=31,
         "FRONTIER_NATIVE_MASK")
    mask=row["mask"]
    model,rights=arena(boundary,mask)
    need(row["modelRef"]==digest(model) and check.verify(model,row["native"]), "FRONTIER_NATIVE_REBIND")
    status=row["native"]["status"]
    kind=row.get("kind")
    base={"mask","modelRef","native","status","kind"}
    if kind=="native-bound":
        need(set(row)==base and status in ("UNSAT","UNKNOWN") and row["status"]==status,"FRONTIER_NATIVE_STATUS")
        return status
    need(status=="SAT","FRONTIER_WITHOUT_SAFE_BOUND")
    forced_target(boundary,model,row["native"])
    target,sensor,notices=interface(boundary,mask,rights,model)
    if kind=="snapshot":
        need(set(row)==base|{"table"} and row["status"]=="SAT", "FRONTIER_SNAPSHOT")
        need(set(control.check_gate(model,rights,row["native"],sensor,row["table"]))==target.keys(), "FRONTIER_SNAPSHOT_COVERAGE")
        return "SAT"
    if kind=="register":
        need(set(row)==base|{"machine"} and row["status"]=="SAT" and mask & 8 and mask & 16,
             "FRONTIER_REGISTER_SCOPE")
        machine=row["machine"]
        need(set(machine)=={"initial","register"} and 1<=len(machine["register"])<=2, "FRONTIER_REGISTER_SIZE")
        # The existing replay interprets exactly register, current sensor,
        # proposal and tick. No implicit update on the denied proposal.
        need(memory.replay(model,rights,target,sensor,notices,machine)>0,"FRONTIER_REGISTER_REPLAY")
        return "SAT"
    if kind=="indistinguishable":
        need(set(row)==base|{"conflict"} and row["status"]=="UNSAT" and mask&3==3, "FRONTIER_CONFLICT_SCOPE")
        w=row["conflict"]
        need(w["status"]=="CONFLICT" and type(w["leftAllow"]) is bool and type(w["rightAllow"]) is bool,
             "FRONTIER_CONFLICT_FORMAT")
        a=w["proposal"]
        left,lstream=_prefix(model,target,notices,w["left"])
        right,rstream=_prefix(model,target,notices,w["right"])
        need(left!=right and sensor[left]==sensor[right]==w["sensor"] and rights[left][a]==rights[right][a]=="gate"
             and w["leftAllow"]==(a in target[left]["allow"]) and w["rightAllow"]==(a in target[right]["allow"])
             and w["leftAllow"]!=w["rightAllow"] and (not mask&16 or lstream==rstream), "FRONTIER_FALSE_CONFLICT")
        return "UNSAT"
    # UNKNOWN never proves an antichain endpoint.
    need(kind in ("unqualified-observation","unqualified-register") and set(row)==base and row["status"]=="UNKNOWN",
         "FRONTIER_UNKNOWN_CLAIM")
    return "UNKNOWN"
