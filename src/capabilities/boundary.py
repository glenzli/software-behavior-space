"""Audit two already-declared, fixed-response ports. No IPC qualification is implied."""
from scripts.evaluate import documents
from ..compatibility import certificate as joint
from ..environment import check, game
from ..feedback.runtime import ROOT, canonical, sha
from ..obligation.machine import need

ARCHIVE = ROOT / "experiments/capabilities/controls.json"
PIN = "6304a544d76c67c15c0f0d3ddc1592a278e134c39076c136b4f99dfec3db9565"


def _link(design, frames):
    """Recover every intermediate witness from the actual branch target on both sides."""
    states = {s["id"]: s for s in design["states"]}
    rows = {(r["stateId"], r["actionId"]): r for r in design["rows"]}
    need(len(design["initial"]) == len(frames) == 4 and len(rows) == len(design["rows"]) == 8,
         "LINK_DOMAIN")
    indexed = {(f["wire"], f["attempt"]): f for f in frames}
    need(set(indexed) == {(i, j) for i in (0, 1) for j in (0, 1)}, "LINK_COVERAGE")
    consumed, visited = set(), set()
    joined = []

    def step(sid, action):
        r = rows[sid, action]
        need(states[sid]["enabled"] == [action] and not r["open"] and len(r["options"]) == 1
             and len(r["options"][0]["branches"]) == 1, "UNQUALIFIED_RESPONSE")
        edge = r["options"][0]["branches"][0]
        consumed.add((sid, action))
        return edge["to"], edge["outcome"]

    for s in design["initial"]:
        start = states[s]["values"]
        pair = start["dispatchWire"], start["dispatchGeneration"]
        frame = indexed.pop(pair)
        mid, sent = step(s, "send")
        end, received = step(mid, "receive")
        visited.update((s, mid, end))
        need(not states[end]["enabled"] and sent["phase"] == "send" and received["phase"] == "receive",
             "LINK_SEQUENCE")
        for sid, phase, value in ((s, "before", frame["start"]), (mid, "pending", frame["first"]["state"]),
                                  (end, "terminal", frame["second"]["state"])):
            expected = {**value, "phase": phase, "dispatchWire": pair[0], "dispatchGeneration": pair[1]}
            need(canonical(states[sid]["values"]) == canonical(expected), "STALE_JOINT_STATE")
        need(all(frame[k]["kind"] == "ok" and frame[k]["effects"] == [] for k in ("first", "second"))
             and frame["first"]["result"] is True and frame["second"]["result"] is received["resolved"]
             and frame["messageWire"] == received["messageWire"]
             and ("messageGen" in frame) == ("replyGeneration" in received)
             and frame.get("messageGen") == received.get("replyGeneration"), "UNBOUND_RESPONSE")
        joined.append([s, mid, end])
    need(not indexed and consumed == rows.keys() and visited == states.keys(), "UNCOVERED_LINK")
    return joined


def evaluate():
    need(sha(ARCHIVE.read_bytes()) == PIN, "STALE_ARCHIVE")
    doc = documents(ARCHIVE, 131072)
    controls, links = {}, {}
    for name, case in doc["controls"].items():
        model = case["arena"]
        proof = game.solve(model)
        need(check.verify(model, proof) and proof["status"] == case["status"], "CALLER_REPLAY")
        controls[name] = {"status": proof["status"], "H": model["H"],
                          "depth": {b: game.depth(model, proof[b]) for b in ("lower", "upper")}}
    for name, case in doc["links"].items():
        design, rules = case["design"], case["rules"]
        joined = _link(design, [f for f in doc["frames"] if f["mode"] == name])
        local, full = (joint.issue(design, selected) for selected in (rules[:2], rules))
        joint.check(design, rules[:2], local)
        joint.check(design, rules, full)
        need(case["seals"] == [local["seal"], full["seal"]], "LINK_CHANGED")
        links[name] = {"local": local["status"], "linked": full["status"], "gaps": len(full["gaps"]),
                       "core": full["core"]["indices"] if full["core"] else [], "paths": joined}
    return {"authority": doc["authority"], "reference": PIN, "callerControls": controls,
            "generation": links, "liveRuntime": "UNKNOWN", "nativeGenerationBinding": "UNKNOWN"}
