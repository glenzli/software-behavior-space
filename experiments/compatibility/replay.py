"""Replay the public compatibility command with an independent exhaustive check."""

import argparse
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PORTABLE = HERE.parent / "portable"
PAGE = PORTABLE / "example-page-exclusive.json"
REGION = PORTABLE / "example-region-independent.json"
SAT, UNSAT, UNKNOWN = "SAT", "UNSAT", "UNKNOWN"


def need(condition, reason):
    if not condition:
        raise ValueError(reason)


def encoded(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()


def digest(value):
    return sha256(encoded(value)).hexdigest()


def read(path):
    return json.loads(path.read_bytes())


def model(name):
    return HERE / "models" / f"{name}.json"


def request(name):
    return HERE / "requests" / f"{name}.json"


def invoke(design_path, requests, *, check=None, refusal=None):
    args = [sys.executable, "-I", "-S", "-B", "scripts/evaluate.py", "--design", str(design_path)]
    for path in requests:
        args.extend(["--request", str(path)])
    if check is not None:
        args.extend(["--check", str(check)])
    completed = subprocess.run(args, cwd=ROOT, capture_output=True, timeout=20)
    receipt = json.loads(completed.stdout)
    if refusal is not None:
        need(completed.returncode == 2 and receipt.get("checked") is False and receipt.get("status") == UNKNOWN
             and receipt.get("reason") == refusal and not receipt.get("proof"), f"wrong refusal for {refusal}")
    else:
        need(completed.returncode == 0, f"compatibility command refused {receipt.get('reason', 'without a reason')}")
    return receipt


class Unread(Exception):
    pass


def observe(expression, values):
    op, *children = expression
    if op == "lit":
        return children[0]
    if op == "read":
        current = values
        for part in children:
            if type(part) is str and type(current) is dict and part in current:
                current = current[part]
            elif type(part) is int and type(current) is list and 0 <= part < len(current):
                current = current[part]
            else:
                raise Unread
        return current
    if op == "array":
        return [observe(term, values) for term in children]
    if op in ("and", "not"):
        for term in children:
            value = observe(term, values)
            if type(value) is not bool:
                raise Unread
            if op == "not":
                return not value
            if not value:
                return False
        return True
    lhs, rhs = (observe(term, values) for term in children)
    if op == "eq":
        return encoded(lhs) == encoded(rhs)
    if op == "ne":
        return encoded(lhs) != encoded(rhs)
    if op == "contains":
        if type(lhs) is not list:
            raise Unread
        return any(encoded(rhs) == encoded(item) for item in lhs)
    raise ValueError("expression is outside the independent replay grammar")


def flags(requirements, values):
    bad, unknown = [], []
    for i, req in enumerate(requirements):
        try:
            value = observe(req["forbidden"], values)
            if type(value) is not bool:
                raise Unread
            if value:
                bad.append(i)
        except Unread:
            unknown.append(i)
    return bad, unknown


def tables(design, requirements):
    states = {s["id"]: s for s in design["states"]}
    actions = {a["id"]: a for a in design["actions"]}
    cells, gaps = {}, []
    for row in design["rows"]:
        point = {key: row[key] for key in ("stateId", "actionId")}
        sid, action_id = point.values()
        action = actions[action_id]
        offers = {}
        if row["open"]:
            gaps.append({**point, "kind": "OPEN_RESPONSES"})
        for option in row["options"]:
            branches = []
            for index, branch in enumerate(option["branches"]):
                end = branch["to"]
                env = {"before": states[sid]["values"], "afterPrefix": states[end]["values"],
                       "params": action["params"], "choices": action["choices"], "outcome": branch["outcome"]}
                bad, unread = flags(requirements, env)
                branches.append((end, bad, unread))
                if unread:
                    gaps.append({**point, "kind": "MONITOR_GAP", "option": option["id"], "branch": index, "unresolved": unread})
            offers[option["id"]] = branches
        cells[sid, action_id] = (row["open"], offers)
    return states, cells, gaps


def walk(states, cells, strategy, sid, depth, possible, favorable=False):
    if depth == 0:
        return True
    commands = []
    for action in states[sid]["enabled"]:
        opened, choices = cells[sid, action]
        selection = strategy.get((sid, action))
        if selection is None:
            commands.append(possible and opened)
            continue
        branches = []
        for target, violated, unread in choices[selection]:
            later = walk(states, cells, strategy, target, depth - 1, possible, favorable)
            branches.append(not violated and (possible or not unread) and later)
        commands.append(any(branches) if favorable else all(branches))
    return all(commands)


def oracle(design, requirements, horizon, *, favorable=False):
    states, cells, gaps = tables(design, requirements)
    choices = [list(options) + ([None] if opened else []) for opened, options in cells.values()]
    need(horizon <= 4 and all(choices), "oracle is restricted to the small replay fixtures")
    lower, upper = dict.fromkeys(states, 0), dict.fromkeys(states, 0)
    counts = [{"steps": height, "guaranteeing": 0, "possible": 0} for height in range(horizon + 1)]
    strategies = 0
    for offer in product(*choices):
        strategies += 1
        need(strategies <= 4096, "strategy enumeration budget exceeded")
        strategy = dict(zip(cells, offer))
        for possible, ranks, field in ((False, lower, "guaranteeing"), (True, upper, "possible")):
            for height in range(horizon + 1):
                passing = [sid for sid in states if walk(states, cells, strategy, sid, height, possible, favorable)]
                for sid in passing:
                    ranks[sid] = max(ranks[sid], height)
                counts[height][field] += int(set(design["initial"]) <= set(passing))
    guarantee = max(row["steps"] for row in counts if row["guaranteeing"])
    possibility = max(row["steps"] for row in counts if row["possible"])
    status = SAT if guarantee == horizon else UNSAT if possibility < horizon else UNKNOWN
    return {"status": status, "guaranteed": guarantee, "possible": possibility, "lower": lower, "upper": upper,
            "policies": strategies, "horizons": counts, "gaps": gaps}


def proof_matches(design, requests, horizon, proof):
    expected = oracle(design, requests, horizon)
    need(all(proof[key] == expected[key] for key in ("status", "guaranteed", "possible", "lower", "upper")),
         "certificate depths differ from exhaustive policy and branch enumeration")
    states, cells, _ = tables(design, requests)
    strategy = {(row["stateId"], row["actionId"]): row["option"] for row in proof["policy"]}
    need(len(strategy) == len(proof["policy"]) and all(oid in cells[cell][1] for cell, oid in strategy.items())
         and all(walk(states, cells, strategy, sid, depth, False) for sid, depth in expected["lower"].items()),
         "reported policy does not achieve all certified lower depths")
    obstruction = {}
    for item in proof["obstruction"]:
        sid, action = item["stateId"], item["actionId"]
        opened, options = cells[sid, action]
        replies = {r["option"]: r for r in item["replies"]}
        need(sid not in obstruction and not opened and len(replies) == len(item["replies"])
             and set(replies) == set(options), "adversarial action omits a design response")
        for option, reply in replies.items():
            branch = reply["branch"]
            need(type(branch) is int and 0 <= branch < len(options[option]), "invalid adversarial branch index")
            target, bad, unread = options[option][branch]
            need(reply["violations"] == bad and reply["unresolved"] == unread
                 and (bad or 1 + expected["upper"][target] <= expected["upper"][sid]),
                 "adversarial branch does not witness the declared upper depth")
        obstruction[sid] = action
    need(set(obstruction) == {sid for sid, depth in expected["upper"].items() if depth < horizon},
         "adversarial certificate coverage is incomplete")
    return expected


def summarize(design, requests, receipt, wanted):
    scope = receipt["scope"]
    horizon = requests[0]["H"]
    need(receipt["format"] == "sbs.compatibility-certificate/1" and receipt["authority"] == "DECLARED_DESIGN"
         and receipt["liveRuntime"] == UNKNOWN and receipt["designRef"] == digest(design)
         and receipt["requirementRefs"] == list(map(digest, requests))
         and receipt["seal"] == digest({key: item for key, item in receipt.items() if key != "seal"}), "receipt binding differs")
    need(all(scope[key] == requests[0][key] for key in ("H", "environment", "unit", "initial", "actions"))
         and scope["states"] == len(design["states"]) and scope["rows"] == len(design["rows"]), "design scope differs")
    proof = receipt["proof"]
    expected = proof_matches(design, requests, horizon, proof)
    need((receipt["status"], proof["guaranteed"], proof["possible"]) == wanted
         and sorted(map(encoded, receipt["gaps"])) == sorted(map(encoded, expected["gaps"])), "unexpected case outcome or evidence gap")
    core = receipt["core"]
    if receipt["status"] == UNSAT:
        selected = core["indices"]
        need(selected and selected == sorted(set(selected)) and all(0 <= i < len(requests) for i in selected),
             "invalid core requirement indices")
        terms = [requests[i] for i in selected]
        need(proof_matches(design, terms, horizon, core["proof"])["status"] == UNSAT
             and [row["drop"] for row in core["relaxations"]] == selected, "core is missing a deletion")
        for row in core["relaxations"]:
            remaining = [requests[i] for i in selected if i != row["drop"]]
            need(proof_matches(design, remaining, horizon, row["proof"])["status"] != UNSAT, "removing a core requirement still refutes")
        minimal = all(row["proof"]["status"] == SAT for row in core["relaxations"])
        need(core["minimality"] == ("INCLUSION_MINIMAL" if minimal else "UNRESOLVED"), "core minimality differs")
    else:
        need(core is None, "non-refutation claimed an unsatisfiable core")
    keys = ("status", "authority", "liveRuntime", "scope", "designRef", "requirementRefs", "proof", "core", "gaps", "seal")
    return {**{key: receipt[key] for key in keys}, "enumeration": {key: expected[key] for key in ("policies", "horizons")}}


def source_embedding(design):
    stored = read(PORTABLE / "evidence.json")
    need(stored["seal"] == digest({key: value for key, value in stored.items() if key != "seal"}), "phase 25 archive pin differs")
    states = {item["id"]: item["values"] for item in design["states"]}
    ids = {encoded(values): sid for sid, values in states.items()}
    cells = {(row["stateId"], row["actionId"]): row["options"] for row in design["rows"]}
    union = set()
    result = {}
    for version, count in (("book0", 6), ("book1", 8), ("book2", 8)):
        projection = stored["startProjection"][version]
        rows = projection["rows"]
        need(projection["digest"] == digest(rows) and len(rows) == projection["points"] == count, "projection pin differs")
        matched = []
        for row in rows:
            sid, action = ids[encoded(row["before"])], row["action"]
            matching = [option["id"] for option in cells[sid, action] if any(
                states[b["to"]] == row["afterPrefix"] and b["outcome"] == row["outcome"] for b in option["branches"]
            )]
            expected = "normal-live" if row["outcome"]["kind"] == "return" else "caught-exception-live"
            need(len(matching) == 1 and row["sourceOutcome"] == expected, "observed start row has no unique response")
            matched.append({"stateId": sid, "actionId": action, "option": matching[0]})
            union.add((sid, action, matching[0]))
        need(len({(row["stateId"], row["actionId"]) for row in matched}) == count, "observed row was counted twice")
        case = stored["cases"][f"region-{version}"]
        result[version] = {"rows": count, "projectionRef": projection["digest"], "sourceRef": case["sourceRef"],
                           "semanticRef": case["semanticRef"], "matched": matched}
    need(union == {(sid, aid, option["id"]) for (sid, aid), options in cells.items() for option in options},
         "the two-response design has an option absent from the archived projections")
    return {"archiveSeal": stored["seal"], "versions": result, "distinctDesignOptionsObserved": len(union)}


def replay(scratch):
    binary = model("promote-binary")
    queue = model("promote-queue")
    pair = [PAGE, REGION]
    ocr_pair = [request("ocr-return-identity"), request("ocr-preserve-identity")]
    forced = model("ocr-cache-forced")
    examples = [
        ("binary-both", binary, pair, (UNSAT, 1, 1)),
        ("binary-page-alone", binary, [PAGE], (SAT, 2, 2)),
        ("binary-region-alone", binary, [REGION], (SAT, 2, 2)),
        ("binary-one-step", binary, [request("page-exclusive-h1"), request("region-independent-h1")], (SAT, 1, 1)),
        ("queued", queue, pair, (SAT, 2, 2)),
        ("open-responses", model("promote-open"), pair, (UNKNOWN, 1, 2)),
        ("missing-field", binary, [request("promote-missing-field")], (UNKNOWN, 0, 2)),
        ("ocr-choice", model("ocr-cache-choice"), ocr_pair, (SAT, 2, 2)),
        ("ocr-forced", forced, ocr_pair, (UNSAT, 0, 0)),
        ("ocr-forced-return-alone", forced, [ocr_pair[0]], (UNSAT, 1, 1)),
    ]
    cases, receipts = {}, {}
    for label, design, requests, wanted in examples:
        receipt = invoke(design, requests)
        receipts[label] = receipt
        cases[label] = {"model": design.relative_to(ROOT).as_posix(),
                        "requests": [path.relative_to(ROOT).as_posix() for path in requests],
                        **summarize(read(design), list(map(read, requests)), receipt, wanted)}

    conflict = receipts["binary-both"]
    need(conflict["core"]["indices"] == [0, 1] and conflict["core"]["minimality"] == "INCLUSION_MINIMAL",
         "both original requirements should be necessary for this two-response conflict")
    for item in conflict["core"]["relaxations"]:
        standalone = receipts["binary-region-alone" if item["drop"] == 0 else "binary-page-alone"]
        need(item["proof"] == standalone["proof"], "deletion witness differs at the real one-requirement entry")
    queue_policy = {(item["stateId"], item["actionId"]): item["option"] for item in receipts["queued"]["proof"]["policy"]}
    need(queue_policy["state_a", "start-B"] == queue_policy["state_b", "start-A"] == "queue",
         "a guaranteed policy must queue either competing first arrival")
    need({gap["kind"] for gap in receipts["open-responses"]["gaps"]} == {"OPEN_RESPONSES"}
         and {gap["kind"] for gap in receipts["missing-field"]["gaps"]} == {"MONITOR_GAP"}, "unknown causes differ")

    options = receipts["ocr-choice"]["proof"]["policy"]
    need({row["option"] for row in options if row["stateId"] == "state_0"} == {"commit-after-success"},
         "only the response preserving identity on failure is admissible for the initial cache")
    obstruction = next(row for row in receipts["ocr-forced"]["proof"]["obstruction"] if row["stateId"] == "state_0")
    need(obstruction["replies"] == [{"option": "publish-before-success", "branch": 1, "violations": [1], "unresolved": []}],
         "the bad construction branch must be included despite the successful sibling branch")
    favorable = oracle(read(forced), list(map(read, ocr_pair)), 2, favorable=True)
    need(favorable["status"] == SAT and favorable["guaranteed"] == 2, "favorable-branch negative control differs")

    archived = scratch / "binary-receipt.json"
    archived.write_bytes(encoded(conflict))
    checked = invoke(binary, pair, check=archived)
    need(checked == {"checked": True, "status": UNSAT, "seal": conflict["seal"]}, "certificate check differs")
    stale = invoke(queue, pair, check=archived, refusal="STALE_DESIGN_RECEIPT")
    forged = read(archived)
    forged["proof"]["lower"]["state_0"] = 2
    forged.pop("seal")
    archived.write_bytes(encoded({**forged, "seal": digest(forged)}))
    tamper = invoke(binary, pair, check=archived, refusal="INVALID_DESIGN_PROOF")

    body = {"format": "sbs.compatibility.replay/1", "cases": cases, "promoteEmbedding": source_embedding(read(binary)),
            "checks": {"unchanged": checked, "replacement": stale, "reSignedFalseProof": tamper},
            "invalidFavorableBranchControl": {key: favorable[key] for key in ("status", "guaranteed", "policies", "horizons")},
            "scope": ["The promotion design is restricted to two starts, two declared jobs and no release. The archived observed rows are an embedding of outcomes in that domain.",
                      "The queue is a designed response and stores the queued job. Only bounded safety is checked. Eventual admission is unspecified.",
                      "The OCR cache is a synthetic design shaped by the earlier failure mode. Each advertised construction branch is environment-controlled.",
                      "Only declared designs are evaluated. The replay reads archived projections and starts no application or source adapter."]}
    return {**body, "seal": digest(body)}


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--check", type=Path, help="check a saved replay summary after fresh machine evaluations")
    args = parser.parse_args()
    with TemporaryDirectory(prefix="sbs-compatibility-") as directory:
        result = replay(Path(directory))
    if args.check is not None:
        need(encoded(result) == encoded(read(args.check)), "fresh replay differs from the saved summary")
        result = {"checked": True, "cases": len(result["cases"]), "seal": result["seal"]}
    sys.stdout.buffer.write(encoded(result) + b"\n")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError) as error:
        print(f"Compatibility replay failed: {error}", file=sys.stderr)
        raise SystemExit(1) from None
    except (OSError, subprocess.SubprocessError):
        print("Compatibility replay could not read, write or invoke the evaluation entry.", file=sys.stderr)
        raise SystemExit(1) from None
