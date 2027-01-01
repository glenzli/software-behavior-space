"""Choose sufficient notification channels for a closed finite policy."""

from itertools import combinations

from ..enforcement.observe import compare
from ..environment.check import _arena
from ..obligation.machine import need


def _replay(initial, edges, word):
    sid = initial
    for aid in word:
        need(type(aid) is str and (sid, aid) in edges, "HISTORY_PREFIX_OUTSIDE_POLICY")
        sid = edges[sid, aid]
    return sid


def _closed_edges(initial, actions, rows, rights, reached):
    need(type(rights) is dict and rights.keys() == rows.keys(), "HISTORY_RIGHTS_STATES")
    for authorizations in rights.values():
        need(type(authorizations) is dict and authorizations.keys() == set(actions)
             and all(role in ("gate", "external", "absent") for role in authorizations.values()), "HISTORY_RIGHTS_ACTIONS")
    need(type(reached) is dict and initial in reached and reached.keys() <= rows.keys(), "HISTORY_REACHED_STATES")
    edges = {}
    for sid, entry in reached.items():
        need(type(entry) is dict and set(entry) == {"prefix", "allow"} and type(entry["prefix"]) is list,
             "HISTORY_REACHED_ROW")
        allowed = entry["allow"]
        need(type(allowed) is list and all(type(aid) is str and aid in actions for aid in allowed)
             and len(set(allowed)) == len(allowed), "HISTORY_ALLOWED_ACTIONS")
        need(all(role != "external" or aid in allowed for aid, role in rights[sid].items()), "HISTORY_MISSING_EXTERNAL")
        for aid in allowed:
            need(rights[sid][aid] != "absent", "HISTORY_ABSENT_ACTION")
            edge = rows[sid][aid]
            need(edge["kind"] == "pass", "HISTORY_UNQUALIFIED_EDGE")
            need(edge["to"] in reached, "HISTORY_OPEN_REACHABILITY")
            edges[sid, aid] = edge["to"]
    for sid, entry in reached.items():
        need(_replay(initial, edges, entry["prefix"]) == sid, "HISTORY_PREFIX_WRONG_STATE")
    return edges


def _samples(channels, rows, edges):
    need(type(channels) is dict and len(channels) <= 6, "NOTICE_SUBSET_LIMIT")
    need(all(type(name) is str and bool(name) for name in channels), "INVALID_CHANNEL_NAME")
    offered = set(edges)
    for table in channels.values():
        need(type(table) is dict and table.keys() <= rows.keys(), "UNREGISTERED_CHANNEL_STATE")
        for sid, labels in table.items():
            need(type(labels) is dict and labels.keys() <= rows[sid].keys()
                 and all(label is None or type(label) is str for label in labels.values()), "INVALID_CHANNEL_LABELS")
        need(all(aid in table.get(sid, {}) for sid, aid in offered), "INCOMPLETE_CHANNEL_SAMPLE")


def _witness(clash, initial, edges, bundles, sensor):
    evidence = {}
    histories = []
    for side in ("left", "right"):
        sid = initial
        notices = []
        for aid in clash[side]:
            bundle = bundles[sid, aid]
            if bundle:
                notices.append(dict(bundle))
            sid = edges[sid, aid]
        evidence[side + "StateId"] = sid
        histories.append(notices)
    left, right = (evidence[key] for key in ("leftStateId", "rightStateId"))
    need(histories[0] == histories[1] and sensor[left] == sensor[right], "HISTORY_WITNESS_DRIFT")
    return {**clash, **evidence, "sensor": sensor[left], "notices": histories[0]}


def analyze(model, rights, reached, sensor, channels):
    """Test every channel subset on the same deterministic closed policy.

    None explicitly means no emission on that edge. A simultaneous batch
    remains one observation, named by channel. The current sensor is sampled
    at a proposal, while unobserved steps leave no token in history.
    """
    initial, _, actions, rows, _ = _arena(model)
    need(type(sensor) is dict and sensor.keys() == rows.keys()
         and all(type(value) is str and bool(value) for value in sensor.values()), "INCOMPLETE_SENSOR")
    edges = _closed_edges(initial, actions, rows, rights, reached)
    _samples(channels, rows, edges)
    sensor_ids = {}
    view = {sid: sensor_ids.setdefault(value, str(len(sensor_ids))) for sid, value in sensor.items()}

    minimal, checks = [], []
    names = sorted(channels)
    for size in range(len(names) + 1):
        for chosen in combinations(names, size):
            bundles = {edge: tuple((name, channels[name][edge[0]][edge[1]]) for name in chosen
                                   if channels[name][edge[0]][edge[1]] is not None) for edge in edges}
            tokens = {}
            notices = {sid: {} for sid in reached}
            for (sid, aid), bundle in bundles.items():
                notices[sid][aid] = tokens.setdefault(bundle, str(len(tokens))) if bundle else None
            result = compare(model, rights, reached, view, notices)["withNotices"]
            exact = result["status"] == "EXACT"
            if exact and not any(approved <= set(chosen) for approved in minimal):
                minimal.append(set(chosen))
            checks.append({"channels": list(chosen), "verdict": result["status"],
                           "witness": None if exact else _witness(result, initial, edges, bundles, sensor)})
    return {"status": "EXACT" if minimal else "CONFLICT", "tested": len(checks),
            "minimal": [sorted(approved) for approved in minimal], "subsets": checks}
