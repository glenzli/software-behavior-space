"""Declared finite design controls. No surface here can assert a source fact."""
from ..feedback.runtime import digest
from ..feedback.relation import Relation
from .machine import key, need, validate_event


def compile_plan(plan):
    need(type(plan) is dict and set(plan) == {"format", "steps", "grants"}
         and plan["format"] == "sbs.lifecycle/1", "PLAN_FIELDS")
    steps, grants = plan["steps"], plan["grants"]
    need(type(steps) is list and 1 <= len(steps) <= 32 and type(grants) is dict, "PLAN_DOMAIN")
    for grant in grants.values():
        need(type(grant) is dict and set(grant) == {"subject", "verdict"}
             and type(grant["subject"]) is dict and grant["verdict"] in ("allow", "deny", "unknown"),
             "PLAN_GRANT")
    names, citations = set(), set()
    for step in steps:
        need(type(step) is list and len(step) <= 16, "PLAN_STEP")
        for i, event in enumerate(step):
            need(type(event) is dict and "at" not in event, "PLAN_EVENT")
            validate_event({**event, "at": i})
            if event["op"] == "create":
                need(key(event) not in names, "REUSED_GENERATION")
                names.add(key(event))
            if "evidence" in event:
                need(event["evidence"] not in citations, "REUSED_GRANT")
                citations.add(event["evidence"])

    def step(state, _):
        cursor = state["cursor"]
        more = cursor < len(steps)
        return {"sourceOutcome": "normal-live", "outcome": {"kind": "return"},
                "afterPrefix": {"cursor": cursor + 1 if more else cursor},
                "journal": steps[cursor] if more else []}

    table = Relation(digest(plan), {"cursor": 0}, [{"id": "next", "params": {}, "choices": {}}],
                     step, environment="declared-linear-plan/1").snapshot()
    events = {(r["stateId"], "next"): [{**e, "at": i} for i, e in enumerate(r["journal"])] for r in table["rows"]}
    return table, events, grants
