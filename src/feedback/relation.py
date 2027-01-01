"""Build the finite relation once. Refine one exact row, closing new states only."""
from .runtime import canonical, digest


class Relation:
    def __init__(self, source_ref, initial, actions, step, *, environment):
        self.source_ref = source_ref
        self.environment = environment
        self.actions = {a["id"]: a for a in actions}
        self.step = step
        self.states = []
        self.ids = {}
        self.edges = {}
        self.initial = self.intern(initial)
        self.expand(0)

    def intern(self, values):
        key = canonical(values)
        if key not in self.ids:
            if len(self.ids) >= 64:
                raise ValueError("STATE_LIMIT")
            sid = "state_" + str(len(self.ids))
            self.ids[key] = sid
            self.states.append({"id": sid, "values": values})
        return self.ids[key]

    def expand(self, start):
        while start < len(self.states):
            state = self.states[start]
            for action in self.actions.values():
                point = state["id"], action["id"]
                if point in self.edges:
                    raise ValueError("REPEATED_ORIGINAL_STEP")
                self.record(point, self.step(state["values"], action), None)
            start += 1

    def record(self, point, step, evidence_ref):
        if set(step) != {"sourceOutcome", "afterPrefix", "journal", "outcome"}:
            raise ValueError("INCOMPLETE_STEP")
        live = step["sourceOutcome"] in ("normal-live", "caught-exception-live")
        if not live and step["sourceOutcome"] != "unknown":
            raise ValueError("UNSUPPORTED_CONTINUATION")
        if not isinstance(step["afterPrefix"], dict) or (not live and evidence_ref):
            raise ValueError("UNQUALIFIED_SUCCESSOR")
        sid, aid = point
        self.edges[point] = {
            "stateId": sid, "actionId": aid,
            "environmentId": digest(self.actions[aid]["choices"]),
            "afterStateId": self.intern(step["afterPrefix"]) if live else None,
            "evidenceRef": evidence_ref, **step,
        }

    def snapshot(self):
        return {"format": "sbs.semantic-receipt/1", "kind": "STEP_RELATION",
                "sourceReceiptDigest": self.source_ref, "environment": self.environment, "states": list(self.states),
                "actions": list(self.actions.values()), "rows": list(self.edges.values())}

    def target(self, result, horizon, available):
        unknown = result["unknown"]
        if (result["status"] != "UNKNOWN" or unknown["distance"] is None
                or unknown["distance"] > horizon):
            return None
        word = unknown["word"]
        if not word or len(word) != unknown["distance"]:
            raise ValueError("INVALID_UNKNOWN_WORD")
        sid = self.initial
        for aid in word[:-1]:
            sid = self.edges[sid, aid]["afterStateId"]
        edge = self.edges[sid, word[-1]]
        point = {"stateId": sid, "actionId": word[-1], "word": word}
        if edge["sourceOutcome"] != "unknown":
            return {**point, "reason": "MONITOR_GAP", "eligible": False}
        missing = [entry for entry in edge["journal"] if entry["kind"] == "external"
                   and entry["outcome"]["kind"] == "unknown"]
        if len(missing) != 1 or missing[0] != edge["journal"][-1]:
            return {**point, "reason": "UNQUALIFIED_PREFIX", "eligible": False}
        return {**point, "reason": "MISSING_CAPABILITY", "call": missing[0],
                "eligible": missing[0]["id"] in available}

    def acquire(self, target, probe):
        sid, aid = target["stateId"], target["actionId"]
        point = sid, aid
        before = next(s["values"] for s in self.states if s["id"] == sid)
        action = self.actions[aid]
        old = self.edges[point]
        partial = {key: old[key] for key in ("sourceOutcome", "afterPrefix", "journal", "outcome")}
        if not target["eligible"] or old["sourceOutcome"] != "unknown":
            raise ValueError("POINT_NOT_OPEN")
        result = probe(before, action, partial)
        event = {"sourceRef": self.source_ref, "before": before, "action": action,
                 "missing": target["call"], "prefixDigest": digest(partial),
                 "evidence": result["evidence"], "stepDigest": digest(result["step"])}
        previous_size = len(self.states)
        self.record(point, result["step"], digest(event))
        self.expand(previous_size)
        return event
