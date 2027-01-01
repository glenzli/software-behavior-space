"""Finite synthetic two-operation response roster, not a source adapter/solver.

Only the fixed experiment entry admits fixture bytes. The internal functions
also accept malformed data for focused negative tests, not outside providers.
"""
from collections import Counter
from src.feedback.monitor import validate, evaluate
from src.feedback.runtime import canonical, digest
from src.obligation.machine import need

AUTH = "EXPLICIT_FINITE_SYNTHETIC_MODEL_ONLY"
CLOCK = "DECLARED_SYNTHETIC_CALL_COMPLETION"
GOAL = "ALL_DECLARED_NONEMPTY_COMPLETING_RESPONSE_HISTORIES"
WORD = ["submit", "observe"]
OWNER = "retained-synthetic-owner"
SCOPE = "joint-response-fixture-v1"
CONT = ("same world/owner/epoch and fresh ordered occurrences with exact intermediate port, "
        "no intervening action; mathematical fixture convention only")
COMPLETE = ("closed points include all modeled responses and all attempts complete in a declared "
            "RETURN or RAISE; OPEN points retain unqualified tails independently")
COLUMNS = ["point", "member", "world", "owner", "epoch", "fromOccurrence",
           "toOccurrence", "plannedInvocation", "authority", "entryClock",
           "modelExitClock"]
LABELS = ("LP", "LB", "LG", "UP", "UB", "UG", "O")
READS = {("params", "point"), ("outcome", "kind"), ("outcome", "p"),
         ("outcome", "q"), ("outcome", "exception", "kind")}


def same(a, b):
    return canonical(a) == canonical(b)


def keys(obj, fields):
    return type(obj) is dict and set(obj) == set(fields)


def name(x):
    return type(x) is str and 0 < len(x) <= 64 and x.isascii() and x.isalnum()


def catalog(c):
    need(keys(c, ("format", "authority", "scope", "owner", "clock", "clockOrigin",
                  "word", "publicMiddle", "continuationPremise", "completionPremise", "points"))
         and c["format"] == "sbs.synthetic-response-catalogue/1"
         and c["authority"] == AUTH and c["scope"] == SCOPE and c["owner"] == OWNER
         and c["clock"] == CLOCK and type(c["clockOrigin"]) is int and c["clockOrigin"] == 0
         and c["word"] == WORD and type(c["publicMiddle"]) is int and c["publicMiddle"] == 0
         and c["continuationPremise"] == CONT and c["completionPremise"] == COMPLETE,
         "RESPONSE_CATALOGUE_SCOPE")
    need(type(c["points"]) is list and 0 < len(c["points"]) <= 16, "RESPONSE_POINT_BOUND")
    ids, slots, worlds, ordered = set(), {}, set(), []
    for p in c["points"]:
        need(keys(p, ("id", "carrierClosed", "nonemptyWitness", "slots"))
             and name(p["id"]) and p["id"] not in ids
             and type(p["carrierClosed"]) is bool and type(p["slots"]) is list
             and 0 < len(p["slots"]) <= 16, "RESPONSE_POINT")
        ids.add(p["id"])
        opened = False
        for s in p["slots"]:
            need(keys(s, ("id", "world", "epoch", "first", "second"))
                 and name(s["id"]) and s["id"] not in slots
                 and name(s["world"]) and s["world"] not in worlds
                 and type(s["epoch"]) is int and 1 <= s["epoch"] <= 16
                 and (s["first"], s["second"]) in (("L", "L"), ("L", "O"),
                                                     ("O", None), ("U", "U")),
                 "RESPONSE_SLOT")
            slots[s["id"]] = (p, s)
            ordered.append(s["id"])
            worlds.add(s["world"])
            opened |= "O" in (s["first"], s["second"])
        need(p["carrierClosed"] is (not opened), "RESPONSE_CLOSURE_CATALOGUE")
        witness = p["nonemptyWitness"]
        need(witness is None or (name(witness) and witness in slots
                                  and slots[witness][0] is p
                                  and (slots[witness][1]["first"],
                                       slots[witness][1]["second"]) == ("L", "L")),
             "RESPONSE_NONEMPTY_CATALOGUE")
    need(len(slots) <= 64, "RESPONSE_SLOT_BOUND")
    return slots, ordered


def local_table(blob, ordinal, slots, c):
    side = "left" if ordinal == 1 else "right"
    word = c["word"][ordinal - 1]
    columns = COLUMNS + [("projectedAfter" if ordinal == 1 else "projectedBefore"), "exit"]
    need(keys(blob, ("format", "operation", "ordinal", "columns", "rows"))
         and blob["format"] == f"sbs.synthetic-response-{side}/1"
         and blob["operation"] == word and type(blob["ordinal"]) is int
         and blob["ordinal"] == ordinal and blob["columns"] == columns
         and type(blob["rows"]) is list and len(blob["rows"]) <= 64,
         "RESPONSE_LOCAL_HEADER")
    expected = {key for key, (_, s) in slots.items()
                if ordinal == 1 or s["second"] is not None}
    rows = {}
    for raw in blob["rows"]:
        need(type(raw) is list and len(raw) == len(columns), "RESPONSE_LOCAL_ROW")
        row = dict(zip(columns, raw))
        mid = row["member"]
        need(name(mid) and mid in expected and mid not in rows, "RESPONSE_LOCAL_SLOT")
        p, s = slots[mid]
        k = s["first" if ordinal == 1 else "second"]
        start = ("start:" if ordinal == 1 else "mid:") + mid
        end = None if k == "O" else ("mid:" if ordinal == 1 else "end:") + mid
        # Independent finite convention; equal public projection alone cannot
        # authorize any swap of hidden world/epoch or occurrence.
        need(row["point"] == p["id"] and row["world"] == s["world"]
             and row["owner"] == c["owner"] and type(row["epoch"]) is int
             and row["epoch"] == s["epoch"] and row["fromOccurrence"] == start
             and row["toOccurrence"] == end
             and row["plannedInvocation"] == f"call:{mid}:{ordinal}"
             and row["authority"] == k and type(row["entryClock"]) is int
             and row["entryClock"] == ordinal - 1
             and same(row["modelExitClock"], None if k == "O" else ordinal),
             "RESPONSE_LOCAL_BINDING")
        public = None if ordinal == 1 and k == "O" else c["publicMiddle"]
        need(same(row[columns[-2]], public), "RESPONSE_LOCAL_PROJECTION")
        out = row["exit"]
        if k == "O":
            need(out is None, "RESPONSE_OPEN_EXIT")
        elif ordinal == 1:
            need(keys(out, ("kind", "p")) and out["kind"] == "RETURN"
                 and type(out["p"]) is bool, "RESPONSE_FIRST_EXIT")
        else:
            need((keys(out, ("kind", "q")) and out["kind"] == "RETURN"
                  and type(out["q"]) is bool)
                 or (keys(out, ("kind", "exception")) and out["kind"] == "RAISE"
                     and out["exception"] == {"kind": "FixtureError"}),
                 "RESPONSE_SECOND_EXIT")
        rows[mid] = row
    need(set(rows) == expected, "RESPONSE_LOCAL_COVERAGE")
    return rows


def fragment(row, ordinal, context, public):
    """Decorate covered model rows; OPEN has no fabricated returned event."""
    k = row["authority"]
    clock = row["modelExitClock"]
    entered = row["fromOccurrence"]
    def port(occurrence, time):
        if occurrence is None:
            return None
        return digest({"context": context, "occurrence": occurrence,
                       "modelClock": time, "public": public})
    entry = port(entered, row["entryClock"])
    exit_port = port(row["toOccurrence"], clock)
    planned = digest({"context": context, "plannedInvocation": row["plannedInvocation"],
                      "ordinal": ordinal, "action": WORD[ordinal-1]})
    journal = [] if k == "O" else [
        {"eventRef": digest({"plannedInvocationRef": planned, "ordinal": ordinal,
                             "event": "typed-synthetic-exit"}),
         "plannedInvocationRef": planned, "action": WORD[ordinal-1],
         "invocationOrdinal": ordinal, "outcome": row["exit"],
         "modelCompletionClock": clock, "authority": k}
    ]
    body = {"context": context, "ordinal": ordinal, "action": WORD[ordinal-1],
            "authority": k, "declaredRowRef": digest({"ordinal": ordinal, "row": row}),
            "plannedInvocationRef": planned, "entryPortRef": entry, "exitPortRef": exit_port,
            "entryClock": row["entryClock"], "modelExitClock": clock, "outcome": row["exit"],
            "journal": journal, "journalRef": digest(journal)}
    return {"fragmentRef": digest(body), **body}


def derive(c, left, right):
    """Only explicit mathematical fixture premises. No goal/oracle input."""
    slots, order = catalog(c)
    a, b = local_table(left, 1, slots, c), local_table(right, 2, slots, c)
    source = digest({"catalogue": c, "left": left, "right": right})
    scope = digest({"fixtureRef": source, "scope": SCOPE, "clock": CLOCK, "word": WORD,
                    "authority": AUTH, "continuationPremise": CONT})
    qualification = digest({"scopeRef": scope, "catalogueRef": digest(c),
                            "completionPremise": COMPLETE, "authority": AUTH,
                            "notActualSourceQualification": True})
    members = {}
    for mid in order:
        p, s = slots[mid]
        point = digest({"scopeRef": scope, "params": {"point": p["id"]}, "actionWord": WORD})
        context = {"scopeRef": scope, "fixtureRef": source, "qualificationRef": qualification,
                   "pointRef": point, "memberId": mid, "world": s["world"],
                   "owner": c["owner"], "epoch": s["epoch"], "clockOrigin": c["clockOrigin"]}
        member = digest(context)
        f1 = fragment(a[mid], 1, context, c["publicMiddle"])
        f2 = None if mid not in b else fragment(b[mid], 2, context, c["publicMiddle"])
        # A same-context seam, not a Cartesian join or an independently
        # projected predicate. The catalogue checks both raw local bindings.
        if f2 is not None:
            need(f1["authority"] != "O" and f1["context"] == f2["context"] == context
                 and f1["exitPortRef"] == f2["entryPortRef"]
                 and f1["modelExitClock"] == f2["entryClock"] == 1
                 and f1["plannedInvocationRef"] != f2["plannedInvocationRef"],
                 "RESPONSE_JOINT_SEAM")
        else:
            need(f1["authority"] == "O", "RESPONSE_UNDECLARED_TAIL")
        first_open = 1 if f1["authority"] == "O" else 2 if f2["authority"] == "O" else None
        frags = [f1] if f2 is None else [f1, f2]
        mode = "O" if first_open is not None else "L" if all(f["authority"] == "L" for f in frags) else "U"
        model_journal = [e for f in frags for e in f["journal"]]
        known_journal = [e for f in frags if f["authority"] == "L" for e in f["journal"]]
        # Prefix clock0 is conditionally the declared empty prefix, not an
        # observed occurrence. Upper-only paths establish no lower prefix.
        known_clock = None if mode == "U" else len(known_journal)
        outcome = None if mode == "O" else {**f1["outcome"], **f2["outcome"]}
        complete_ref = None if mode == "O" else digest({
            "memberRef": member, "leftRef": f1["fragmentRef"], "rightRef": f2["fragmentRef"],
            "middlePortRef": f1["exitPortRef"], "modelOrderedJournalRef": digest(model_journal),
            "outcome": outcome, "modelCompletionClock": 2, "authority": mode})
        body = {"pointId": p["id"], "memberId": mid, "pointRef": point,
                "memberRef": member, "context": context, "params": {"point": p["id"]},
                "evidenceClass": mode, "firstOpenOrdinal": first_open, "fragments": frags,
                "jointRelationRef": complete_ref, "modelCompletionClock": None if mode == "O" else 2,
                "knownPrefixClock": known_clock, "outcome": outcome,
                "modelOrderedJournal": model_journal, "modelOrderedJournalRef": digest(model_journal),
                "knownPrefixJournal": known_journal, "knownPrefixJournalRef": digest(known_journal),
                "actualRuntime": "UNKNOWN", "actualProbeAuthorized": False}
        members[mid] = body
    need(len({m["memberRef"] for m in members.values()}) == len(order), "RESPONSE_MEMBER_IDENTITY")
    points = []
    for p in c["points"]:
        ms = [members[s["id"]] for s in p["slots"]]
        l = [m["jointRelationRef"] for m in ms if m["evidenceClass"] == "L"]
        u = [m["jointRelationRef"] for m in ms if m["evidenceClass"] != "O"]
        opens = [m["memberRef"] for m in ms if m["evidenceClass"] == "O"]
        witness = p["nonemptyWitness"]
        # The independent roster nomination never creates existence evidence.
        nonempty = None if witness is None else members[witness]
        need(nonempty is None or (nonempty in ms and nonempty["jointRelationRef"] in l
                                  and nonempty["knownPrefixClock"] == 2),
             "RESPONSE_NONEMPTY_BINDING")
        need(set(l) <= set(u) and len(set(u)) == len(u)
             and p["carrierClosed"] == (not opens), "RESPONSE_RELATION_COVERAGE")
        points.append({"pointId": p["id"], "pointRef": ms[0]["pointRef"],
                       "memberRefs": [m["memberRef"] for m in ms],
                       "memberIds": [m["memberId"] for m in ms],
                       "syntheticRminus": l,
                       "syntheticRplus": {"completePossibleRows": u, "carrierClosed": p["carrierClosed"],
                                          "openResponseSlots": opens},
                       "nonemptyLowerWitnessRef": None if nonempty is None else nonempty["jointRelationRef"]})
    return {"format": "sbs.synthetic-joint-response-relation/1", "authority": AUTH,
            "fixtureRef": source, "scopeRef": scope, "qualificationRef": qualification,
            "clock": CLOCK, "word": WORD, "responseControllable": False, "policyFiltered": False,
            "points": points, "members": [members[x] for x in order],
            "newActualRows": 0, "actualRuntime": "UNKNOWN", "actualRminus": [],
            "actualRplus": "OPEN", "mayPromoteLive": False}


def requirement(q):
    need(keys(q, ("id", "forbidden")) and name(q["id"]), "RESPONSE_GOAL")
    expr = q["forbidden"]
    validate(expr)
    stack, n = [expr], 0
    while stack:
        e = stack.pop()
        n += 1
        need(n <= 64, "RESPONSE_MONITOR_BOUND")
        if e[0] == "read":
            need(tuple(e[1:]) in READS, "RESPONSE_MONITOR_READ_SCOPE")
        elif e[0] != "lit":
            stack.extend(e[1:])
    return q


def assess(relation, request):
    """Internal read-only consumer of the checked relation. No member selection."""
    need(keys(request, ("format", "goal", "clock", "goals"))
         and request["format"] == "sbs.synthetic-joint-response-goals/1"
         and request["goal"] == GOAL and request["clock"] == CLOCK
         and type(request["goals"]) is list and 0 < len(request["goals"]) <= 16,
         "RESPONSE_REQUEST")
    for q in request["goals"]:
        requirement(q)
    need(len({q["id"] for q in request["goals"]}) == len(request["goals"]), "RESPONSE_REQUEST_DUPLICATE")
    relation_ref = digest(relation)
    result = []
    for q in request["goals"]:
        members = {}
        for m in relation["members"]:
            k = m["evidenceClass"]
            value, reason = (None, "unqualified response/tail; final predicate not entered") if k == "O" else evaluate(
                q["forbidden"], {"params": m["params"], "outcome": m["outcome"]})
            label = "O" if k == "O" else k + ("G" if value is None else "B" if value else "P")
            classification = ("OPEN_SOURCE" if k == "O" else "UNKNOWN_OBSERVATION" if value is None
                              else "BAD" if value and k == "L" else "POSSIBLY_BAD" if value else "PASS")
            members[m["memberRef"]] = {
                "pointId": m["pointId"], "memberId": m["memberId"], "pointRef": m["pointRef"],
                "memberRef": m["memberRef"], "evidenceClass": k,
                "jointRelationRef": m["jointRelationRef"], "classification": classification,
                "predicateEvaluated": k != "O", "label": label, "reason": reason,
                "knownPrefixClock": m["knownPrefixClock"], "modelCompletionClock": m["modelCompletionClock"],
                "firstOpenOrdinal": m["firstOpenOrdinal"], "actualProbeAuthorized": False}
        points = []
        for p in relation["points"]:
            rows = [members[r] for r in p["memberRefs"]]
            bad = [r["memberRef"] for r in rows if r["label"] == "LB"]
            upper = p["syntheticRplus"]
            status = "UNSAT" if bad else (
                "SAT" if p["nonemptyLowerWitnessRef"] is not None and upper["carrierClosed"]
                and all(r["label"] in ("LP", "UP") for r in rows) else "UNKNOWN")
            gaps = [r["memberRef"] for r in rows if r["label"] in ("O", "UB", "UG", "LG")]
            points.append({"pointId": p["pointId"], "pointRef": p["pointRef"],
                           "memberRefs": p["memberRefs"], "status": status,
                           "knownBadMemberRefs": bad, "frontierMemberRefs": gaps,
                           "nonemptyLowerWitnessRef": p["nonemptyLowerWitnessRef"],
                           "nonemptyCompletionEstablished": p["nonemptyLowerWitnessRef"] is not None,
                           "carrierClosed": upper["carrierClosed"]})
        classified = list(members.values())
        counts = Counter(m["label"] for m in classified)
        bad = [m for m in classified if m["label"] == "LB"]
        status = "UNSAT" if bad else "SAT" if all(p["status"] == "SAT" for p in points) else "UNKNOWN"
        result.append({"id": q["id"], "goalRef": digest({"relationRef": relation_ref, "requirement": q,
                                                       "goal": GOAL, "clock": CLOCK}),
                       "primaryStatus": status, "classifiedMembers": classified, "points": points,
                       "counts": {k: counts[k] for k in LABELS},
                       "knownBadMemberRefs": [m["memberRef"] for m in bad],
                       "knownBadMemberIds": [m["memberId"] for m in bad],
                       "qualifiedConditionalWitnessesOnly": True})
    return {"format": "sbs.synthetic-joint-response-assessment/1", "authority": AUTH,
            "relationRef": relation_ref, "requestRef": digest(request), "clock": CLOCK, "results": result,
            "actualRuntime": "UNKNOWN", "actualRminus": [], "actualRplus": "OPEN", "newActualRows": 0,
            "mayPromoteLive": False, "monitorModelMemberEvaluations": sum(
                m["predicateEvaluated"] for q in result for m in q["classifiedMembers"])}
