"""Fixed archived same-Arc CAS microstep experiment, not a source adapter."""
from collections import Counter
from copy import deepcopy
from hashlib import sha256
from src.feedback.runtime import canonical, digest
from src.feedback.monitor import validate, evaluate
from src.obligation.machine import need

AUTH = "FIXED_ARCHIVED_SOURCE_FRAGMENT_CONDITIONAL_SCHEDULER_ONLY"
CLOCK = "SELECTED_CAS_MICROSTEP"
TARGET = "BOTH_MODELED_TERMINAL_CAS_OUTCOMES"
QUANTIFIER = "ALL_DECLARED_COHERENT_COMPLETE_SCHEDULE_HISTORIES"
EVIDENCE_SHA = "b430a18dd3003f64d06c6852a5b2ce453ca34a68a0c1fda6fa4bfd2f7f01414c"
SOURCE_SHA = "415da987fd3480a452e979398ca6f2c62869cc8beb28284dfb4f3bd185375c5d"
REV = "cbc18af56eeef1a584e92fabc4081fe6d8af2423"
C, T = "CANCELLED", "TERMINAL_CLAIMED"
ACTORS = ["A", "B"]
PHASES = ["claim1", "claim2"]
SCHED = ("Choose next CAS of an unfinished actor, no idle/interruption or other writer; "
         "stop when both modeled terminal CAS outcomes determined")
BIND = {"owner": "alpha", "epoch": "epsilon", "condition":
        "same retained Arc allocation and entry lineage throughout both invocations; "
        "no reset, other writer, dropped lifetime or altered primitive response"}
POINT = {"initialAtomic": C, "requestedInvocations": ACTORS, "operation": "claim_terminal",
         "entry": "AFTER_REQUIRED_SAME_RETAINED_ARC_LOOKUP"}
EXCLUDED = ["actual lookup", "real scheduler", "elapsed time", "enclosing method completion",
            "actual cancellation stop signal", "cache or UI publication", "last-owner cleanup",
            "unqualified other writer"]
FIELDS = [("claim1", C), ("claim1", T), ("claim2", C), ("claim2", T)]
READS = {("outcome", "A"), ("outcome", "B"), ("outcome", "terminalSuccessCount"),
         ("outcome", "ownMicrosteps", "A"), ("outcome", "ownMicrosteps", "B")}
Z, X, RETRY = "Cancelled", "TerminalAlreadyClaimed", "observed_cancelled"


def same(a, b):
    return canonical(a) == canonical(b)


def keys(o, ks):
    return type(o) is dict and set(o) == set(ks)


def check_scope(scope):
    expected = {"format": "sbs.archived-shadow-cas-joint-scope/1", "authority": AUTH,
        "oldEvidenceSHA": EVIDENCE_SHA, "sourceSHA": SOURCE_SHA, "sourceRevision": REV,
        "publicPoint": POINT, "binding": BIND, "actors": ACTORS, "clock": CLOCK,
        "clockOrigin": 0, "sourceCellDomain": [list(k) for k in FIELDS],
        "scheduler": SCHED, "target": TARGET, "maxMicrosteps": 4,
        "historicalAggregateOnly": True, "actualRuntime": "UNKNOWN",
        "actualMethodCompletionClock": None, "excluded": EXCLUDED}
    need(same(scope, expected), "SHADOW_JOINT_SCOPE")
    return digest(scope)


def admitted_cells(evidence, source_text, portable, ledger):
    """Historical qualification consumption only. No typed qualifier invocation."""
    whole = evidence["original"]
    need(evidence["format"] == "sbs.source-cas-epoch-qualification/1"
         and evidence["version"]["revision"] == REV
         and evidence["version"]["sourceSha256"] == SOURCE_SHA
         and sha256(source_text.encode()).hexdigest() == SOURCE_SHA
         and whole["status"] == "QUALIFIED_FIXED_ARC_LINEAGE"
         and whole["cancel"]["status"] == "QUALIFIED_CAS_PREFIX_ONLY"
         and whole["subject"]["owner"] == {"kind": "concrete Arc<AtomicU8> allocation identity", "symbol": "α"}
         and whole["subject"]["epoch"] == {"kind": "same entry lineage", "symbol": "ε", "notDerivedFrom": "token"}
         and whole["binding"]["states"] == {"ACTIVE": 0, C: 1, T: 2}
         and portable["qualification"] == portable["abstractProofReplay"] == "PASS"
         and portable["fullApplication"] == "UNKNOWN"
         and portable["evidenceSha256"] == EVIDENCE_SHA
         and whole["independent"]["exact"] is True and whole["independent"]["failures"] == []
         and ledger["result"]["arbitraryFinitePrefixUpper"] == 1
         and ledger["result"]["allMonotone"] is True and ledger["result"]["allCreditConserve"] is True,
         "SHADOW_JOINT_OLD_QUALIFICATION")
    for k, expect in (("cas1", "ACTIVE"), ("cas2", C)):
        cas = whole[k]
        anchor = cas["anchor"]
        need(cas["from"] == expect and cas["to"] == T and cas["strong"] is True
             and cas["successOrder"] == "AcqRel" and cas["failureOrder"] == "Acquire"
             and sha256(anchor["text"].encode()).hexdigest() == anchor["sha256"]
             and source_text[anchor["start"]:anchor["end"]] == anchor["text"],
             "SHADOW_JOINT_TYPED_CAS_ANCHOR")
    rows = whole["rows"]
    credits = {(r["phase"], r["before"]): r for r in whole["independent"]["credits"]}
    need(type(rows) is list and len(rows) == 9 and len(credits) == 8
         and len({(r["phase"], r["before"]) for r in rows}) == 9,
         "SHADOW_JOINT_OLD_LOCAL_ROSTER")
    illegal = next(r for r in rows if r["phase"] == "claim2" and r["before"] == "ACTIVE")
    need(illegal["availability"] == "UNREACHABLE_IF_MONOTONIC", "SHADOW_JOINT_PHASE2_SCOPE")
    selected = {}
    for i, r in enumerate(rows):
        k = (r["phase"], r["before"])
        if k not in FIELDS:
            continue
        c = credits[k]
        need(keys(r, ("phase", "before", "availability", "after", "result", "next", "terminalIncrement"))
             and r["availability"] == "LEGAL" and r["after"] in (C, T)
             and r["next"] in ("done", "claim2") and r["result"] in (Z, X, RETRY)
             and type(r["terminalIncrement"]) is int and r["terminalIncrement"] in (0, 1)
             and c["after"] == r["after"] and c["monotone"] is True and c["conservation"] is True
             and c["terminalIncrement"] == r["terminalIncrement"]
             and c["creditBefore"] == int(r["before"] == C)
             and c["creditAfter"] == int(r["after"] == C)
             and c["creditBefore"] == c["creditAfter"] + r["terminalIncrement"],
             "SHADOW_JOINT_LOCAL_CELL")
        # Source cell already qualified; anchor the selected fragment and
        # old independent per-cell proof, not the old graph/goal conclusion.
        ref = digest({"oldEvidenceSHA": EVIDENCE_SHA, "sourceRowIndex": i, "row": r,
                      "creditCell": c, "casAnchor": whole["cas1" if r["phase"] == "claim1" else "cas2"]["anchor"]})
        selected[k] = {"sourceRowIndex": i, "sourceRowRef": ref, "row": r, "creditProof": c}
    need(set(selected) == set(FIELDS), "SHADOW_JOINT_SELECTED_COVERAGE")
    return selected


def initial():
    return {"atomic": C, "phases": {a: "claim1" for a in ACTORS},
            "outcomes": {}, "ownMicrosteps": {a: 0 for a in ACTORS},
            "terminalOutcomeClock": {}, "modelClock": 0,
            "terminalSuccessCount": 0, "successClock": None}


def finished(state):
    return all(state["phases"][a] == "done" for a in ACTORS)


def available(state):
    return [a for a in ACTORS if state["phases"][a] != "done"]


def advance(state, actor, cells):
    need(actor in available(state) and state["modelClock"] < 4, "SHADOW_JOINT_SCHEDULER_DOMAIN")
    phase = state["phases"][actor]
    cell = cells[(phase, state["atomic"])]
    r = cell["row"]
    after = deepcopy(state)
    after["atomic"] = r["after"]
    after["phases"][actor] = r["next"]
    after["modelClock"] += 1
    after["ownMicrosteps"][actor] += 1
    after["terminalSuccessCount"] += r["terminalIncrement"]
    if r["next"] == "done":
        need(actor not in after["outcomes"] and r["result"] != RETRY, "SHADOW_JOINT_TERMINAL")
        after["outcomes"][actor] = r["result"]
        after["terminalOutcomeClock"][actor] = after["modelClock"]
    else:
        need(phase == "claim1" and r["result"] == RETRY and actor not in after["outcomes"]
             and r["terminalIncrement"] == 0, "SHADOW_JOINT_RETRY")
    if r["terminalIncrement"]:
        need(after["successClock"] is None, "SHADOW_JOINT_DOUBLE_CREDIT")
        after["successClock"] = after["modelClock"]
    need(after["terminalSuccessCount"] + int(after["atomic"] == C) == 1
         and after["ownMicrosteps"][actor] <= 2, "SHADOW_JOINT_LINEAR_CREDIT")
    return cell, after


def word_step(state, actor):
    phase = state["phases"][actor]
    need(phase in PHASES, "SHADOW_JOINT_PHASE")
    return actor + ("1" if phase == "claim1" else "2")


def words(cells):
    """Unfold only two fixed actors, depth at most 4; no graph/policy solver."""
    out = []
    def descend(state, prefix):
        if finished(state):
            out.append(prefix)
            return
        need(len(prefix) < 4, "SHADOW_JOINT_INCOMPLETE_BOUND")
        for a in available(state):
            _, after = advance(state, a, cells)
            descend(after, [*prefix, word_step(state, a)])
    descend(initial(), [])
    need(0 < len(out) <= 16 and len({tuple(w) for w in out}) == len(out),
         "SHADOW_JOINT_WORD_COVERAGE")
    return out


def decorate(scope_ref, word, cells):
    """One explicitly scheduled coherent model world, identity preserved per event."""
    point = digest({"scopeRef": scope_ref, "publicPoint": POINT})
    world = digest({"scopeRef": scope_ref, "publicPointRef": point, "conditionalSchedule": word})
    owner = digest({"worldRef": world, "localOwner": BIND["owner"]})
    epoch = digest({"ownerRef": owner, "localEpoch": BIND["epoch"]})
    common = {"scopeRef": scope_ref, "pointRef": point, "worldRef": world,
              "ownerRef": owner, "epochRef": epoch, "clockKind": CLOCK, "clockOrigin": 0}
    actor_refs = {a: digest({"worldRef": world, "actor": a}) for a in ACTORS}
    inv = {a: digest({"context": common, "actorRef": actor_refs[a], "operation": POINT["operation"],
                      "entry": POINT["entry"]}) for a in ACTORS}
    state, events, prev = initial(), [], None
    def port(s, prev_occurrence):
        return digest({"context": common, "state": s, "previousGlobalOccurrenceRef": prev_occurrence})
    for command in word:
        need(type(command) is str and len(command) == 2 and command[0] in ACTORS,
             "SHADOW_JOINT_WORD_LABEL")
        actor = command[0]
        need(command == word_step(state, actor), "SHADOW_JOINT_WRONG_PHASE")
        cell, after = advance(state, actor, cells)
        row, phase = cell["row"], state["phases"][actor]
        before_port = port(state, prev)
        own = [i for i, e in enumerate(events) if e["actor"] == actor]
        continuation = None
        if phase == "claim2":
            need(len(own) == 1, "SHADOW_JOINT_OWN_RETRY")
            previous = events[own[0]]
            need(previous["invocationRef"] == inv[actor] and previous["context"] == common
                 and previous["phase"] == "claim1" and previous["casResponse"] == RETRY
                 and previous["after"]["atomic"] == C and state["atomic"] in (C, T)
                 and previous["after"]["phases"][actor] == "claim2",
                 "SHADOW_JOINT_RETRY_BINDING")
            intervening = events[own[0] + 1:]
            need(all(e["context"] == common and e["actor"] != actor for e in intervening),
                 "SHADOW_JOINT_INTERVENING_BINDING")
            # Previous own CAS does NOT require equal atomic value now. The
            # complete same-world intervening path is the transport evidence.
            continuation = {"ownRetryOccurrenceRef": previous["occurrenceRef"],
                            "sameActorInvocationRef": inv[actor],
                            "interveningOccurrenceRefs": [e["occurrenceRef"] for e in intervening],
                            "entryPortRef": before_port, "atomicAtRetry": C,
                            "atomicAtResume": state["atomic"], "noRegression": True}
            continuation["continuationRef"] = digest(continuation)
        else:
            need(not own, "SHADOW_JOINT_FRESH_PHASE1")
        ordinal = after["modelClock"]
        occurrence = digest({"context": common, "invocationRef": inv[actor], "phase": phase,
                             "globalOrdinal": ordinal, "ownOrdinal": after["ownMicrosteps"][actor],
                             "sourceRowRef": cell["sourceRowRef"], "beforePortRef": before_port})
        item = {"context": common, "actor": actor, "actorRef": actor_refs[actor],
                "invocationRef": inv[actor], "phase": phase, "sourceRowIndex": cell["sourceRowIndex"],
                "sourceRowRef": cell["sourceRowRef"], "occurrenceRef": occurrence,
                "beforePortRef": before_port, "afterPortRef": port(after, occurrence),
                "globalOrdinal": ordinal, "ownOrdinal": after["ownMicrosteps"][actor],
                "before": state, "after": after, "casResponse": row["result"],
                "terminalIncrement": row["terminalIncrement"], "continuation": continuation,
                "actualMethodCompletionClock": None}
        if events:
            need(events[-1]["afterPortRef"] == before_port and events[-1]["after"] == state,
                 "SHADOW_JOINT_GLOBAL_PORT")
        events.append(item)
        state, prev = after, occurrence
    need(finished(state), "SHADOW_JOINT_UNFINISHED_WORD")
    outcome = {**state["outcomes"], "terminalSuccessCount": state["terminalSuccessCount"],
               "ownMicrosteps": state["ownMicrosteps"]}
    body = {"context": common, "word": word, "actorRefs": actor_refs, "invocationRefs": inv,
            "orderedEvents": events, "orderedJournalRef": digest(events), "final": state,
            "outcome": outcome, "modelTerminalOutcomeClock": state["modelClock"],
            "actualMethodCompletionClock": None,
            "authority": AUTH, "actualRuntime": "UNKNOWN", "actualActorOccurrenceObserved": False}
    return {"memberRef": digest(body), **body}


def prefix_summary(members):
    by_length = [set() for _ in range(5)]
    h3 = {}
    for m in members:
        w = m["word"]
        for k in range(len(w)+1):
            by_length[k].add(tuple(w[:k]))
        p = tuple(w[:3])
        s = m["orderedEvents"][2]["after"]
        value = {"word": list(p), "atomic": s["atomic"],
                 "terminalSuccessCount": s["terminalSuccessCount"],
                 "bothModeledOutcomesDetermined": finished(s),
                 "knownModelMicrosteps": 3,
                 "modelTargetClock": 3 if finished(s) else None,
                 "actualMethodCompletionClock": None}
        if p in h3:
            need(same(h3[p], value), "SHADOW_JOINT_PREFIX_PROJECTION")
        h3[p] = value
    return {"prefixWordCounts": [len(x) for x in by_length],
            "atH3": [h3[k] for k in sorted(h3)],
            "clock": CLOCK, "countDistinctPrefixWordsNotActualExecutions": True,
            "maxCompleteModelClock": max(m["modelTerminalOutcomeClock"] for m in members)}


def derive(scope, cells):
    scope_ref = check_scope(scope)
    members = [decorate(scope_ref, word, cells) for word in words(cells)]
    member_refs = [m["memberRef"] for m in members]
    need(len(set(member_refs)) == len(members)
         and len({m["context"]["worldRef"] for m in members}) == len(members),
         "SHADOW_JOINT_MEMBER_IDENTITY")
    outcome = Counter((m["outcome"]["A"], m["outcome"]["B"]) for m in members)
    projection = [{"A": a, "B": b, "scheduleWordWeight": n} for (a,b), n in sorted(outcome.items())]
    return {"format": "sbs.archived-shadow-cas-joint-relation/1", "authority": AUTH,
            "scopeRef": scope_ref, "sourceRevision": REV, "oldEvidenceSHA": EVIDENCE_SHA,
            "sourceCells": [cells[k] for k in FIELDS],
            "pointRef": members[0]["context"]["pointRef"], "members": members,
            "conditionalLowerMemberRefs": member_refs, "conditionalUpperMemberRefs": member_refs,
            "closedDeclaredScheduler": True, "nonemptyWitnessRef": member_refs[0],
            "jointProjection": projection, "prefix": prefix_summary(members),
            "responsesControllable": False, "historicalAggregateOnly": True,
            "actualRuntime": "UNKNOWN", "actualRminus": [], "actualRplus": "OPEN",
            "actualMethodCompletionClock": None, "newActualRows": 0, "mayPromoteLive": False}


def check_member(scope, cells, member):
    """Require complete replay in this same world, not same projected outcome."""
    need(same(member, decorate(check_scope(scope), member["word"], cells)),
         "SHADOW_JOINT_MEMBER_REPLAY")
    return True


def requirement(req):
    need(keys(req, ("format", "clock", "target", "quantifier", "goals"))
         and req["format"] == "sbs.archived-shadow-cas-joint-goals/1"
         and req["clock"] == CLOCK and req["target"] == TARGET and req["quantifier"] == QUANTIFIER
         and type(req["goals"]) is list and 0 < len(req["goals"]) <= 16,
         "SHADOW_JOINT_REQUIREMENT")
    ids = set()
    for q in req["goals"]:
        need(keys(q, ("id", "forbidden")) and type(q["id"]) is str and q["id"].isascii()
             and q["id"].isalnum() and q["id"] not in ids, "SHADOW_JOINT_GOAL")
        ids.add(q["id"])
        validate(q["forbidden"])
        stack, count = [q["forbidden"]], 0
        while stack:
            e = stack.pop()
            count += 1
            need(count <= 64, "SHADOW_JOINT_MONITOR_BOUND")
            if e[0] == "read":
                need(tuple(e[1:]) in READS, "SHADOW_JOINT_MONITOR_READ_SCOPE")
            elif e[0] != "lit":
                stack.extend(e[1:])


def assess(relation, req):
    requirement(req)
    out = []
    for q in req["goals"]:
        classified = []
        for m in relation["members"]:
            v, why = evaluate(q["forbidden"], {"outcome": m["outcome"]})
            label = "UNKNOWN_OBSERVATION" if v is None else "BAD" if v else "PASS"
            classified.append({"memberRef": m["memberRef"], "worldRef": m["context"]["worldRef"],
                               "word": m["word"], "label": label, "reason": why,
                               "modelTerminalOutcomeClock": m["modelTerminalOutcomeClock"],
                               "actualMethodCompletionClock": None})
        bad = [m["memberRef"] for m in classified if m["label"] == "BAD"]
        status = "UNSAT" if bad else "SAT" if all(m["label"] == "PASS" for m in classified) else "UNKNOWN"
        out.append({"id": q["id"], "status": status, "classified": classified,
                    "pointRef": relation["pointRef"], "conditionalBadMemberRefs": bad,
                    "actualCounterexample": False})
    return {"format": "sbs.archived-shadow-cas-joint-assessment/1", "authority": AUTH, "clock": CLOCK,
            "relationRef": digest(relation), "requestRef": digest(req), "results": out,
            "actualRuntime": "UNKNOWN", "actualRminus": [], "actualRplus": "OPEN",
            "actualMethodCompletionClock": None, "newActualRows": 0}
