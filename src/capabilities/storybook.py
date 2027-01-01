"""Candidate readings over the two *different* certified Storybook boundaries."""
from ..enforcement import control
from ..feedback.runtime import canonical, digest
from ..obligation.machine import need
from . import authority, history, memory, sensors


FIELDS = {"driver": {"hasA", "hasB", "maxAge", "urgentA", "urgentB"},
          "caller": {"busy", "hasA", "hasB"},
          "notices": {"write", "busyReturn", "idle", "tick", "owner", "op"}}


def validate(request):
    need(type(request) is dict and set(request) == {"format", "minimumWordsH4", *FIELDS}
         and request["format"] == "sbs.capabilities/1", "UNSUPPORTED_OBJECTIVE")
    need(type(request["minimumWordsH4"]) is int and 0 <= request["minimumWordsH4"] <= 6**4,
         "INVALID_WORD_FLOOR")
    for area, fields in FIELDS.items():
        table = request[area]
        need(type(table) is dict and set(table) == fields
             and all(c is None or type(c) is int and 1 <= c <= 10000 for c in table.values()), "PRICE_TABLE")


def derive(proof, gate):
    need(proof["seal"] == gate["prior"] and proof["request"]["due"] == 2, "STALE_PRODUCT")
    model = proof["arena"]
    values = {}
    for state in proof["product"]["states"]:
        ages = {d["holder"]: d["age"] for d in state["values"]["live"]}
        values[state["id"]] = {"count": len(ages), "busy": bool(ages), "hasA": "A" in ages, "hasB": "B" in ages,
                               "urgentA": ages.get("A") == 1, "urgentB": ages.get("B") == 1,
                               "maxAge": max(ages.values(), default=-1)}
    driver = {s: {a: "gate" for a in model["actions"]} for s in model["rows"]}
    manual = gate["boundaries"]["beforeAccept"]
    cuts = {"driver": (model, driver, proof["schedule"]["offeredFrom"]),
            "caller": (control.bind(model, manual["rights"]), manual["rights"], manual["synthesis"]["reachable"])}
    return values, cuts


def channels(cut, values):
    model, _, reached = cut
    streams = {name: {s: {} for s in reached} for name in sorted(FIELDS["notices"])}
    for s, row in reached.items():
        for a in row["allow"]:
            op, owner = a.split("-")
            before, after = values[s]["count"], values[model["rows"][s][a]["to"]]["count"]
            delta = ("add:" if before < after else "release:") + owner if before != after else None
            for k, message in {"write": delta, "tick": "*", "owner": owner, "op": op,
                               "busyReturn": "*" if not delta and op == "start" else None,
                               "idle": "*" if not delta and op != "start" else None}.items():
                streams[k][s][a] = message
    return streams


def notifications(cut, sensor, streams, costs):
    registered = {k: v for k, v in streams.items() if costs[k] is not None}
    result = history.analyze(*cut, sensor, registered)
    prices = [(sum(costs[k] for k in keys), keys) for keys in result["minimal"]]
    minimum = min((c for c, _ in prices), default=None)
    return {**result, "minimumCost": minimum, "minimum": [keys for c, keys in prices if c == minimum]}


def register_study(cuts, values, streams):
    """Fixed calibration inputs, independent of which readings have a non-null offer price."""
    out = {}
    for name, base, message in (
        ("driver", (), "command"), ("driver", ("count",), "command"),
        ("driver", ("hasA", "hasB"), "command"), ("driver", ("count",), "change"),
        ("driver", ("hasA", "hasB"), "change"), ("caller", (), "tick"), ("caller", ("busy",), "tick")):
        cut = cuts[name]
        notices = {}
        for s, row in cut[2].items():
            notices[s] = {}
            for a in row["allow"]:
                event = streams[name]["write"][s][a]
                notices[s][a] = {"command": a, "change": event or "stutter", "tick": "*"}[message]
        label = "/".join((name, "+".join(base) or "none", message))
        out[label] = memory.analyze(*cut, sensors.read(values, base), notices)
    return out


def permissions(service, mandatory, gate):
    model = service["arena"]
    other = mandatory["arena"]
    need(service["origin"] == mandatory["origin"] and service["product"] == mandatory["product"]
         and {**model, "required": other["required"]} == other, "DIFFERENT_DRIVER")
    slots = [[s, a] for s in sorted(other["rows"]) for a in other["required"][s]
             if a not in model["required"][s]]
    original = authority.analyze(other, slots)
    passive = control.bind(model, gate["boundaries"]["passive"]["rights"])
    active = gate["boundaries"]["beforeAccept"]
    # The first intervention has to be possible at the actual reachable
    # single-job prefixes. No rights over a pending response are granted.
    local = [[s, a] for s in sorted(active["synthesis"]["reachable"]) for a in passive["required"][s]
             if a not in model["required"][s] and active["rights"][s][a] == "gate"]
    caller = authority.analyze(passive, local)
    need(passive["rows"] == control.bind(model, active["rights"])["rows"]
         and caller["minimumCost"]["upper"] == len(local), "CALLER_COMPARISON")
    return {"driver": original, "caller": caller}


def pulse(gate, machine, native):
    """Replay a proposed memory bit over the old *observations*. Counterfactual omissions stop at disagreement."""
    rows = native["observations"]
    receipt = gate["intervention"]["events"]
    need(len(rows) == len(receipt), "PULSE_BOUNDARY")
    events = []
    for row, e in zip(rows, receipt):
        need(digest(row) == e["evidence"], "STALE_PULSE_SITE")
        kinds = [x["kind"] for x in row["events"]]
        writes = sum(k in ("set.add", "set.delete") for k in kinds)
        need(writes == int(e["charged"]) and not e.get("outsideQuery"), "PULSE_EFFECT")
        events.append((row["events"][0], bool(writes)))

    def compare(skip):
        register, outcomes = machine["initial"], []
        for i, (event, changed) in enumerate(events):
            entry = machine["register"][register]
            if event["kind"] in ("guard-allowed", "guard-denied"):
                ok = [canonical([]), event["command"]] in entry["allow"]
                outcomes.append(ok)
                if ok != (event["kind"] == "guard-allowed"):
                    return {"status": "DIFFERENT", "sample": i + 1, "decisions": outcomes}
            if changed and i != skip:
                register = entry["updates"]["*"]
        # No request follows the final release in the sample. Ask the model,
        # without claiming the extra proposal was made in the actual trace.
        after = machine["register"][register]["allow"]
        return {"status": "MATCH_ON_SAMPLE", "decisions": outcomes, "final": register,
                "nextModeledStartA": [canonical([]), "start-A"] in after}

    return {"sample": compare(None), "oneLost": [{"droppedAt": i + 1, **compare(i)}
                                                for i, (_, changed) in enumerate(events) if changed]}
