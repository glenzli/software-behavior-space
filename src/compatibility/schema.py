"""Validate the finite design domain before either issuance or independent checking."""
from hashlib import sha256
import json


def need(condition, code):
    if not condition:
        raise ValueError(code)


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


def digest(value):
    return sha256(canonical(value).encode()).hexdigest()


def fields(obj, names):
    need(type(obj) is dict and set(obj) == set(names.split()), "DESIGN_FIELDS")


def named(value):
    return type(value) is str and 0 < len(value) <= 256 and bool(value.strip())


def ids(values, allow_empty=False):
    need(type(values) is list and (allow_empty or values) and all(map(named, values))
         and len(set(values)) == len(values), "DESIGN_IDENTIFIERS")
    return values


def objects(items, keys, limit, allow_empty=False):
    need(type(items) is list and len(items) <= limit, "DESIGN_ITEM_LIMIT")
    for item in items:
        fields(item, keys)
    return ids([x["id"] for x in items], allow_empty)


def validate(design, requests):
    fields(design, "format environment unit initial states actions rows")
    need(design["format"] == "sbs.design/1" and design["unit"] == "action"
         and named(design["environment"]), "DESIGN_SCOPE")
    states = objects(design["states"], "id values enabled", 64)
    actions = objects(design["actions"], "id params choices", 16)
    initial = ids(design["initial"])
    need(set(initial) <= set(states), "DESIGN_INITIAL")
    need(all(type(a[k]) is dict for a in design["actions"] for k in ("params", "choices")), "DESIGN_INPUT")
    expected = set()
    for s in design["states"]:
        enabled = ids(s["enabled"], allow_empty=True)
        need(type(s["values"]) is dict and set(enabled) <= set(actions), "DESIGN_STATE")
        expected.update((s["id"], aid) for aid in enabled)
    need(len({canonical(s["values"]) for s in design["states"]}) == len(states), "DUPLICATE_STATE_VALUES")
    need(type(design["rows"]) is list and len(design["rows"]) == len(expected), "DESIGN_ROWS")
    branches = options = 0
    for row in design["rows"]:
        fields(row, "stateId actionId open options")
        cell = row["stateId"], row["actionId"]
        need(all(map(named, cell)) and cell in expected and type(row["open"]) is bool, "DESIGN_CELL")
        expected.remove(cell)
        options += len(objects(row["options"], "id branches", 32, allow_empty=row["open"]))
        for opt in row["options"]:
            need(type(opt["branches"]) is list and opt["branches"], "DESIGN_EMPTY_RESPONSE")
            for branch in opt["branches"]:
                fields(branch, "to outcome")
                need(branch["to"] in states and type(branch["outcome"]) is dict
                     and branch["outcome"].get("kind") in ("return", "source-throw", "external-throw"),
                     "DESIGN_BRANCH")
                branches += 1
    need(not expected and branches <= 512, "DESIGN_COVERAGE")
    need(type(requests) is list and 1 <= len(requests) <= 8, "DESIGN_REQUIREMENTS")
    for r in requests:
        fields(r, "format environment unit initial H actions role forbidden")
        need(r["format"] == "sbs.evaluate/1" and r["environment"] == design["environment"]
             and r["unit"] == design["unit"] and r["initial"] == initial and r["actions"] == actions
             and type(r["H"]) is int and 0 <= r["H"] <= 100 and r["H"] == requests[0]["H"]
             and named(r["role"]), "REQUIREMENT_SCOPE_MISMATCH")
    return {"environment": design["environment"], "unit": design["unit"], "initial": initial,
            "actions": actions, "H": requests[0]["H"], "states": len(states), "rows": len(design["rows"]),
            "responses": options, "branches": branches,
            "terminalStates": [s["id"] for s in design["states"] if not s["enabled"]]}
