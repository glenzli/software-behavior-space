"""The shared boundary is an action relation. Only reviewed adapters can open it."""
from dataclasses import dataclass, field
from typing import Callable

from .runtime import digest, sha


@dataclass(frozen=True)
class Cut:
    ir: dict
    receipt: dict
    initial: dict
    actions: list
    scope: dict
    capabilities: tuple[str, ...]
    step: Callable[[dict, dict], dict]
    acquire: Callable[[dict, dict, dict], dict]
    work: dict = field(default_factory=dict)

    def source(self, raw, environment, pins):
        if self.receipt.get("sourceSHA") != sha(raw) or self.receipt.get("irDigest") != digest(self.ir):
            raise ValueError("UNBOUND_SOURCE")
        if not self.initial or not self.actions or len({a["id"] for a in self.actions}) != len(self.actions):
            raise ValueError("INCOMPLETE_ADAPTER")
        return {"format": "sbs.feedback-source/2", "sourceSHA": sha(raw), "qualified": self.receipt,
                "irDigest": digest(self.ir), "adapter": pins, "environment": environment,
                "scope": self.scope, "initial": self.initial, "actionsDigest": digest(self.actions),
                "capabilities": list(self.capabilities),
                "assumption": "Each observed result repeats only at the exact point in the declared reset harness."}

    def checked_acquire(self, state, action, partial):
        if partial["sourceOutcome"] != "unknown" or not partial["journal"]:
            raise ValueError("POINT_NOT_OPEN")
        hole = partial["journal"][-1]
        if hole.get("kind") != "external" or hole.get("id") not in self.capabilities:
            raise ValueError("UNSUPPORTED_CAPABILITY")
        result = self.acquire(state, action, partial)
        evidence, step = result["evidence"], result["step"]
        expected = {"sourceSHA": self.receipt["sourceSHA"], "sourceReceiptDigest": digest(self.receipt),
                    "irDigest": digest(self.ir), "state": state, "action": action,
                    "partialDigest": digest(partial), "stepDigest": digest(step)}
        position = len(partial["journal"]) - 1
        missing = {"id": hole["id"], "journalIndex": position, "at": hole["at"]}
        if (any(digest(evidence.get(k)) != digest(v) for k, v in expected.items())
                or digest(evidence["missing"]) != digest(missing)
                or evidence["choice"]["kind"] not in ("ok", "throw") or not evidence.get("observed")):
            raise ValueError("UNBOUND_OBSERVATION")
        completed = [*partial["journal"][:-1], {**hole, "outcome": evidence["choice"]}]
        if digest(step["journal"][:len(completed)]) != digest(completed):
            raise ValueError("PREFIX_CHANGED")
        return result


def adapter(environment):
    # A request cannot supply a module path, a transition table or a callback.
    if environment == "isolated-ocr/1":
        from . import ocr
        return ocr
    if environment == "isolated-promote/1":
        from . import promote
        return promote
    raise ValueError("UNSUPPORTED_SCOPE")
