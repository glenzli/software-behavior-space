"""Small deterministic monitor of outstanding work. No application names or I/O."""
from copy import deepcopy

from ..feedback.runtime import digest

TRACE = frozenset(("create", "fulfil", "close"))
KINDS = TRACE | {"dispatch", "deliver", "transfer", "cancel", "quiet"}
KEY = ("owner", "resource", "version", "ticket")


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def key(item):
    return tuple(item[k] for k in KEY)


def named(text):
    return type(text) is str and 0 < len(text) <= 256 and bool(text.strip())


def lower_ordered(events, row, version):
    """Use a linear live name only in a reviewed cut excluding stale deliveries."""
    out = []
    previous = -1
    for event in events:
        need(set(event) == {"op", "owner", "resource", "at"} and event["op"] in TRACE, "UNADMITTED_EVENT")
        i = event["at"]
        need(type(i) is int and previous < i <= len(row["journal"])
             and (i == len(row["journal"])) == (event["op"] == "close"), "BAD_JOURNAL_LOCATION")
        previous = i
        out.append({**event, "actor": event["owner"], "version": version, "ticket": "linear"})
    return out


def validate_event(event):
    op = event["op"]
    common = {"op", "at", "actor", *KEY}
    extra = {"transfer": {"to", "evidence"}, "cancel": {"evidence"}}.get(op, set())
    need(op in KINDS and set(event) == common | extra and type(event["at"]) is int and event["at"] >= 0,
         "EVENT_SHAPE")
    need(all(named(event[k]) for k in common | extra if k not in ("at", "resource")), "EVENT_FIELD")
    need(event["resource"] == "" if op in ("close", "quiet") else named(event["resource"]), "RESOURCE_FIELD")
    if op in ("create", "close", "quiet"):
        need(event["owner"] == event["actor"], "BOUNDARY_OWNER")


def decision(event, grants):
    # Evidence about another actor, operation, revision or ticket is unusable.
    grant = grants.get(event["evidence"])
    target = {k: v for k, v in event.items() if k not in ("at", "evidence")}
    if not grant or grant.get("subject") != target:
        return "unknown"
    verdict = grant.get("verdict")
    need(verdict in ("allow", "deny", "unknown"), "UNSUPPORTED_AUTHORITY")
    return verdict


def advance(live, events, *, site, grants, deadline=None, missing=None):
    """Return a monitor verdict and the exact known prefix. A bad edge is terminal."""
    active = {key(item): deepcopy(item) for item in live}
    need(len(active) == len(live), "DUPLICATE_LIVE_NAME")
    for item in active.values():
        if deadline is not None:
            item["age"] += 1
    journal = []

    def stop(status, reason):
        return {"status": status, "reason": reason,
                "live": sorted(active.values(), key=key), "journal": journal}

    for event in events:
        validate_event(event)
        op, actor, identity = event["op"], event["actor"], key(event)
        item = active.get(identity)
        record = dict(event)
        journal.append(record)
        if op in ("close", "quiet"):
            debts = [d["birth"] for d in active.values() if op == "quiet" or d["holder"] == actor]
            record["unresolved"] = sorted(debts)
            if debts:
                return stop("bad", "UNDISCHARGED_AT_BOUNDARY")
            continue
        if op == "create":
            if item:
                return stop("bad", "DUPLICATE_CREATE")
            item = {k: event[k] for k in KEY}
            item.update(holder=actor, delivery="none", birth=digest([site, event]))
            if deadline is not None:
                item["age"] = 0
            active[identity] = item
            record["birth"] = item["birth"]
            continue
        if not item:
            return stop("bad", "UNMATCHED_OBLIGATION")
        record["birth"] = item["birth"]
        if item["holder"] != actor:
            return stop("bad", "WRONG_HOLDER")
        if op in ("transfer", "cancel"):
            permit = decision(event, grants)
            if permit == "unknown":
                return stop("unknown", "MISSING_" + op.upper() + "_EVIDENCE")
            if permit == "deny":
                return stop("bad", "FORBIDDEN_" + op.upper())
        if op == "transfer":
            if actor == event["to"]:
                return stop("bad", "SAME_HOLDER")
            item["holder"] = event["to"]
        elif op == "dispatch":
            # A generation names at most one send. Never match a duplicate
            # callback from one send to a different send with the same key.
            if item["delivery"] != "none":
                return stop("bad", "REPEATED_DISPATCH")
            item["delivery"] = "pending"
        elif op == "deliver":
            if item["delivery"] != "pending":
                return stop("bad", "NO_PENDING_DELIVERY")
            item["delivery"] = "delivered"
        elif op in ("cancel", "fulfil"):
            if item["delivery"] == "pending":
                return stop("bad", "OUTSTANDING_EFFECT")
            del active[identity]
    if missing is not None:
        return stop("unknown", missing)
    if deadline is not None and any(d["age"] >= deadline for d in active.values()):
        return stop("bad", "DEADLINE_EXCEEDED")
    return stop("pass", None)
