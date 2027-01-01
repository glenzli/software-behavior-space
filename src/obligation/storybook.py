"""Lower one admitted book2 reservation row to owner-bound obligation events."""

import json
import re

from .pins import ORIGINS


ENV = "isolated-promote/1"
_OWNERS = ("A", "B")
_COMMANDS = ("start", "finish", "abort")
ACTIONS = tuple(f"{command}-{owner}" for owner in _OWNERS for command in _COMMANDS)
RENAMINGS = {name: {f"{op}-{who}": f"{op}-{other if op in swap else who}"
                    for who, other in (("A", "B"), ("B", "A")) for op in _COMMANDS}
             for name, swap in (("swapJobs", _COMMANDS), ("swapOnlyStart", ("start",)))}
_FILE = ORIGINS["storybook"][2]
_FIELDS = ("workspaceId", "pageId", "regionId")
_ABORT = "events.once.abort"


def _need(ok, reason):
    if not ok:
        raise ValueError(reason)


def _keys(scope):
    _need(type(scope) is dict, "STORYBOOK_SCOPE")
    jobs, keys = scope.get("jobs"), scope.get("keys")
    _need(type(jobs) is dict and type(keys) is dict and set(jobs) == set(keys) == set(_OWNERS),
          "STORYBOOK_SCOPE")
    for owner, fields in jobs.items():
        _need(type(fields) is dict and set(fields) == set(_FIELDS)
              and all(type(value) is str and value.isascii() for value in fields.values()), "STORYBOOK_JOB")
        expected = json.dumps([fields[field] for field in _FIELDS], separators=(",", ":"))
        _need(type(keys[owner]) is str and keys[owner] == expected, "STORYBOOK_SCOPE_KEY")
    _need(len(set(keys.values())) == len(_OWNERS), "STORYBOOK_SHARED_KEY")
    return keys


def verify_positions(ir, row):
    for record in row["journal"]:
        if record["kind"] == "driver-idle":
            continue
        if record["kind"] == "write":
            name = {"add": "add", "delete": "release"}[record["op"]]
        else:
            name = {"read": "guard", "suspend": "await", "external": "await"}[record["kind"]]
        _need(record["at"] == ir["at"][name], "STORYBOOK_SOURCE_LOCATION")


def _held(state):
    _need(type(state) is dict and set(state) == {"held"}, "STORYBOOK_STATE")
    values = state["held"]
    _need(type(values) is list and all(type(owner) is str and owner in _OWNERS for owner in values)
          and values == sorted(set(values)), "STORYBOOK_HELD")
    return values


def _match(entry, expected, *, located=True):
    _need(type(entry) is dict, "STORYBOOK_JOURNAL")
    if located:
        at = entry.get("at")
        _need(type(at) is dict and set(at) == {"file", "line", "column"} and at["file"] == _FILE
              and all(type(at[name]) is int and at[name] >= 1 for name in ("line", "column")),
              "STORYBOOK_JOURNAL_SOURCE")
        entry = {name: value for name, value in entry.items() if name != "at"}
    _need(entry == expected and all(type(entry[name]) is type(value) for name, value in expected.items()),
          "STORYBOOK_JOURNAL")


def _check_result(row, status, outcome, held):
    _need(row.get("sourceOutcome") == status and row.get("outcome") == outcome
          and _held(row.get("afterPrefix")) == held, "STORYBOOK_RESULT")


def _return(value):
    return {"kind": "return", "value": value}


def _event(operation, owner, resource, index):
    return {"op": operation, "owner": owner, "resource": resource, "at": index}


def lower(before, action, row, scope):
    """Read the checked journal. An incomplete cancellation cannot discharge a lease."""
    keys, held = _keys(scope), _held(before)
    _need(type(action) is dict and type(row) is dict and action.get("id") in ACTIONS, "STORYBOOK_ACTION")
    aid = action["id"]
    command, owner = aid.split("-")
    _need(action == {"id": aid, "params": {"op": command, "job": owner}, "choices": {}}
          and row.get("actionId") == aid, "STORYBOOK_ACTION_BINDING")
    key = keys[owner]
    journal = row.get("journal")
    _need(type(journal) is list and bool(journal), "STORYBOOK_JOURNAL")

    if command == "start":
        present = owner in held
        _match(journal[0], {"kind": "read", "key": key, "present": present})
        _need(len(journal) == (1 if present else 3), "STORYBOOK_START_ORDER")
        if present:
            _check_result(row, "caught-exception-live", {"kind": "source-throw", "reason": "studio.alreadyQueued"}, held)
            return []
        _match(journal[1], {"kind": "write", "op": "add", "key": key})
        _match(journal[2], {"kind": "suspend", "id": "promoteStudioIllustration", "job": owner})
        _check_result(row, "normal-live", _return("held"), sorted([*held, owner]))
        return [_event("create", owner, key, 1)]

    if owner not in held:
        _need(len(journal) == 1, "STORYBOOK_IDLE_ORDER")
        _match(journal[0], {"kind": "driver-idle", "op": command, "job": owner}, located=False)
        _check_result(row, "normal-live", _return("idle"), held)
        return []

    removed = [other for other in held if other != owner]
    if command == "finish":
        delivery = {"kind": "ok"}
        capability = "events.once.complete"
        status, result = "normal-live", _return("completed")
    elif row.get("sourceOutcome") == "unknown":
        delivery = {"kind": "unknown", "reason": "unobserved cancellation delivery at await"}
        _need(len(journal) == 1 and row.get("evidenceRef") is None, "STORYBOOK_UNKNOWN_PREFIX")
        _match(journal[0], {"kind": "external", "id": _ABORT, "args": [owner], "outcome": delivery})
        _check_result(row, "unknown", delivery, held)
        return []
    else:
        evidence = row.get("evidenceRef")
        _need(type(evidence) is str and re.fullmatch(r"[0-9a-f]{64}", evidence), "STORYBOOK_ABORT_EVIDENCE")
        delivery = {"kind": "throw", "reason": "AbortError", "code": "ABORT_ERR"}
        capability = _ABORT
        status, result = "caught-exception-live", {"kind": "external-throw", "reason": "AbortError"}

    _need(len(journal) == 2, "STORYBOOK_RELEASE_ORDER")
    _match(journal[0], {"kind": "external", "id": capability, "args": [owner], "outcome": delivery})
    _match(journal[1], {"kind": "write", "op": "delete", "key": key})
    _check_result(row, status, result, removed)
    return [_event("fulfil", owner, key, 1), _event("close", owner, "", len(journal))]
