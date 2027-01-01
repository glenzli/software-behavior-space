"""Lower the fixed OCR source journal to scoped redirection obligations."""

from copy import deepcopy
from functools import lru_cache
import re

from experiments.feedback.fixture import ORIGINAL_SHA, original as restore_original
from src.feedback import ocr
from src.feedback.runtime import canonical, digest, sha


ENV = "isolated-ocr/1"
ACTIONS = ("D0/R0/scope-exit-unknown", "D0/R1/ok", "D0/R1/construct-fail")
RENAMINGS = {"swapConstructionChoices": dict(zip(ACTIONS, (ACTIONS[0], ACTIONS[2], ACTIONS[1])))}
_MANIFEST = deepcopy(ocr.fixtures.ocr)
_ALPHABET = {action["id"]: action for action in ocr.fixtures.actions("ocr", True) if action["id"] in ACTIONS}
_STEP = {"sourceOutcome", "outcome", "afterPrefix", "journal"}
_ROW = _STEP | {"stateId", "actionId", "environmentId", "afterStateId", "evidenceRef"}
_MISSING = "redirect-err.exit"
_RESOURCES = ("redirect-out", "redirect-err")
_OK = {"kind": "ok", "value": None}
_MISSING_OUTCOME = {"kind": "unknown", "reason": "missing qualified external outcome"}
_STATES = [{"OCR_ENGINE": None, "OCR_MODEL_IDENTITY": None}] + [
    {"OCR_ENGINE": ocr.adapter.ref("engine", "D0", recognition),
     "OCR_MODEL_IDENTITY": ocr.adapter.tup(["D0", recognition])} for recognition in ("R0", "R1")
]


def need(condition, code):
    if not condition:
        raise ValueError(code)


def original() -> bytes:
    """Recover the exact fixed Git source from its checked inverse edit."""
    raw = restore_original()
    need(sha(raw) == ORIGINAL_SHA, "OCR_OBLIGATION_SOURCE")
    return raw


@lru_cache(maxsize=1)
def _template():
    # Build only the ordered source template. This does not execute the worker.
    compiled = ocr.adapter.compile_source(original().decode("utf-8"), _MANIFEST)
    need(compiled["status"] == "QUALIFIED" and compiled["ir"]["sourceReceipt"]["sourceSHA"] == ORIGINAL_SHA,
         "OCR_OBLIGATION_TEMPLATE")
    return compiled["ir"]


def _bound_step(before, action, row, scope):
    need(scope == _MANIFEST["scope"], "OCR_OBLIGATION_SCOPE")
    need(before in _STATES, "OCR_OBLIGATION_STATE")
    need(type(action) is dict and type(action.get("id")) is str and _ALPHABET.get(action["id"]) == action,
         "OCR_OBLIGATION_ACTION")
    need(type(row) is dict and set(row) == _ROW and row["actionId"] == action["id"]
         and type(row["stateId"]) is str and bool(row["stateId"]) and row["environmentId"] == digest(action["choices"]),
         "OCR_OBLIGATION_ROW")
    template = _template()
    step = ocr.adapter.execute(template, _MANIFEST, before, action)
    ref = row["evidenceRef"]
    if ref is not None:
        need(type(ref) is str and re.fullmatch(r"[0-9a-f]{64}", ref)
             and step["sourceOutcome"] == "unknown" and step["journal"] and step["journal"][-1].get("id") == _MISSING
             and step["journal"][-1]["outcome"] == _MISSING_OUTCOME, "OCR_OBLIGATION_ACQUISITION_BINDING")
        completed = deepcopy(action)
        completed["choices"][_MISSING] = [_OK]
        step = ocr.adapter.execute(template, _MANIFEST, before, completed)
    need(canonical(step) == canonical({key: row[key] for key in _STEP}), "OCR_OBLIGATION_JOURNAL")
    if step["sourceOutcome"] == "unknown":
        need(row["afterStateId"] is None, "OCR_OBLIGATION_OPEN_SUCCESSOR")
    else:
        need(type(row["afterStateId"]) is str and bool(row["afterStateId"]), "OCR_OBLIGATION_MISSING_SUCCESSOR")
    return step


def lower(before, action, row, scope):
    """Project a checked relation row. The caller binds any acquisition reference."""
    step = _bound_step(before, action, row, scope)
    stack, events = [], []

    def emit(op, resource, at):
        events.append({"op": op, "owner": action["id"], "resource": resource, "at": at})

    for index, event in enumerate(step["journal"]):
        if event["kind"] == "write":
            continue
        need(event["kind"] == "external", "OCR_OBLIGATION_EFFECT")
        if event["id"] in ("import-paddleocr", "construct"):
            continue
        resource, _, operation = event["id"].rpartition(".")
        need(resource in _RESOURCES, "OCR_OBLIGATION_EFFECT")
        if operation == "enter":
            need(event["outcome"] == _OK and len(stack) < 2 and resource == _RESOURCES[len(stack)],
                 "OCR_OBLIGATION_ENTER")
            stack.append(resource)
            emit("create", resource, index)
        else:
            need(operation == "exit" and stack and stack[-1] == resource, "OCR_OBLIGATION_EXIT_ORDER")
            if event["outcome"] == _MISSING_OUTCOME:
                need(event["id"] == _MISSING and index == len(step["journal"]) - 1
                     and step["sourceOutcome"] == "unknown", "OCR_OBLIGATION_OPEN_EXIT")
                return events
            need(event["outcome"] == _OK, "OCR_OBLIGATION_EXIT_RESULT")
            stack.pop()
            emit("fulfil", resource, index)
    need(step["sourceOutcome"] in ("normal-live", "caught-exception-live") and not stack,
         "OCR_OBLIGATION_UNCLOSED")
    emit("close", "", len(step["journal"]))
    return events
