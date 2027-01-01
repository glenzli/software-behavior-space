"""Fixed archive-only consumer. No native/compiler/source-verifier calls."""
from hashlib import sha256
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))
LIMIT = 1_048_576
ARCHIVE = "experiments/shadow-cas-joint/archive/"
OLD = "experiments/observation-certificates/shadow-preview-cas/"
SCOPE_SHA = "e29f13dfb8fc5d37fa9ed4fdf651ae539355980cbe4df8b27c3cf17eac03d974"
GOALS_SHA = "1e37ffdf4095d87e316e9b4f32e60151d8824378bcd54de51de98ced66dd2191"
ORACLE_SHA = "a10a616cb65b56f573bc26a9bc40fb591a0ac6f0728bcc26a4befdf6b3e1148a"
PRIOR = {
    "src/feedback/__init__.py": "059215aa1c61d232425e9ccd4b34b5640a523320d45d04cccf49a6d67b1db5f1",
    "src/feedback/runtime.py": "6ebf85f70c3b16df2cd40b2a7059ba7c05a412b85ea19e7a4a03efc00a9a4d27",
    "src/feedback/monitor.py": "ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4",
    "src/obligation/__init__.py": "b036ab0626eb719c1fcf3da342bfe59a5ef1aca7779c399f103d74f7f95ca1d8",
    "src/obligation/machine.py": "509cb547ca5281ca3bda3315533ccd0f3929f9365d9c0ca85541ab1092a855e8",
    "experiments/observation-certificates/python-vertical-slice/theory/SHA256SUMS": "6afa7934b6605b31c57475669bf39153e47744c1aa57ebc684dee7bfaa6df0a5",
    "experiments/observation-certificates/python-vertical-slice/theory/pins.py": "2e077edcbf8d9f2302e3fd37b42ab627edd121bad3a90d115836135722be3372",
    "experiments/observation-certificates/python-vertical-slice/theory/registry.py": "a01f0362c9982648b9cdef99b13090606eab0af6f7d42c87f8ebb2404cdde741",
    "experiments/observation-certificates/shadow-preview-cas/claim-method.rs": "e17030ba000c0b50481b226d32f83d78555a49adf9b4e7b700f59d4bb5ab96c9",
    "experiments/observation-certificates/shadow-preview-cas/cancel-gate.rs": "49e061966704695d4c85f3c941621c36fea7b4b4d028d085f6111f92fa5de6df",
    "experiments/observation-certificates/shadow-preview-cas/evidence.json": "b430a18dd3003f64d06c6852a5b2ce453ca34a68a0c1fda6fa4bfd2f7f01414c",
    "experiments/observation-certificates/shadow-preview-cas/source-boundary.json": "289ab14ebcec2ae8cce24aeb6f5bc9c844b3119d02cd71d4420914623c0da9ee",
    "experiments/observation-certificates/shadow-preview-cas/claim-ast.json": "61149fd16a68c648fab26c18f25c0434df3ec0359811521c794939f8234aa6f5",
    "experiments/observation-certificates/shadow-preview-cas/probe.rs": "5f12830ebae64757592f739592514c147c0f39e5605a45c57ff08412c7c2907a",
    "experiments/observation-certificates/shadow-preview-cas/probe-result.json": "8ade61e7275d6a8eddfb33511b4f72cd17bd6344da30e10304445eaa62ba386a",
    "experiments/observation-certificates/shadow-preview-cas/portable-ledger-result.json": "c2034d8f73bac0df153344b51e475b9eb6db289fbbd2c49baad3c77e6582f0c2",
    "experiments/observation-certificates/shadow-preview-cas/portable-qualification-result.json": "2c0cebe1d1e188fe883492852e60009349c7aea9dd59b5b7f000c6b2d092f109",
    "experiments/observation-certificates/shadow-preview-cas/registry.rs": "415da987fd3480a452e979398ca6f2c62869cc8beb28284dfb4f3bd185375c5d",
    "experiments/observation-certificates/shadow-preview-cas/original-module.rs": "fcce427beb9ff121e57e670c24ac8ba1ee546823cfc8829bc3ecf1b3be56c630",
}


def raw(relative, bound=LIMIT):
    path = ROOT / relative
    if (not path.is_relative_to(ROOT) or any(p.is_symlink() for p in (path, *path.parents)
                                            if p.is_relative_to(ROOT))
            or not path.is_file() or not 0 < path.stat().st_size <= bound):
        raise ValueError("SHADOW_JOINT_FIXED_PATH")
    with path.open("rb") as h:
        b = h.read(bound+1)
    if not 0 < len(b) <= bound:
        raise ValueError("SHADOW_JOINT_FIXED_SIZE")
    return b


def fixed(relative, expected):
    b = raw(relative)
    if sha256(b).hexdigest() != expected:
        raise ValueError("SHADOW_JOINT_FIXED_HASH")
    return b


def decode(b):
    def unique(items):
        d = {}
        for k, v in items:
            if k in d:
                raise ValueError("SHADOW_JOINT_DUPLICATE_KEY")
            d[k] = v
        return d
    def reject(_):
        raise ValueError("SHADOW_JOINT_NONINTEGER")
    return json.loads(b.decode("utf-8"), object_pairs_hook=unique,
                      parse_float=reject, parse_constant=reject)


def pins():
    p = {k: sha256(fixed(k, h)).hexdigest() for k, h in PRIOR.items()}
    p.update({k: sha256(raw(k)).hexdigest() for k in (
              "experiments/shadow-cas-joint/check.py", "experiments/shadow-cas-joint/derive.py")})
    return p


pins()
from src.feedback.runtime import canonical, digest
from src.obligation.machine import need
from derive import admitted_cells, derive, assess, check_scope, same, AUTH, CLOCK, TARGET


def load():
    start = pins()
    scope = decode(fixed(ARCHIVE+"SCOPE.json", SCOPE_SHA))
    req = decode(fixed(ARCHIVE+"GOALS.json", GOALS_SHA))
    evidence = decode(fixed(OLD+"evidence.json", PRIOR[OLD+"evidence.json"]))
    source = fixed(OLD+"registry.rs", PRIOR[OLD+"registry.rs"]).decode("utf-8")
    portable = decode(fixed(OLD+"portable-qualification-result.json", PRIOR[OLD+"portable-qualification-result.json"]))
    ledger = decode(fixed(OLD+"portable-ledger-result.json", PRIOR[OLD+"portable-ledger-result.json"]))
    cells = admitted_cells(evidence, source, portable, ledger)
    # Retain truthful old aggregate provenance without using it to create
    # a new individual world/actor witness or source local transition.
    prior_native = decode(fixed(OLD+"probe-result.json", PRIOR[OLD+"probe-result.json"]))
    need(same(prior_native, evidence["nativeProbe"]) and pins() == start,
         "SHADOW_JOINT_OLD_NATIVE_AGGREGATE")
    check_scope(scope)
    return scope, cells, req, prior_native


def issue():
    start = pins()
    scope, cells, req, aggregate = load()
    # No oracle read before the independently derived roster/readout.
    relation = derive(scope, cells)
    assessment = assess(relation, req)
    body = {"format": "sbs.archived-shadow-cas-joint-proof/1", "authority": AUTH,
            "scopeSHA": SCOPE_SHA, "goalsSHA": GOALS_SHA, "toolAndArchivePins": start,
            "relation": relation, "assessment": assessment,
            "historicalNativeAggregate": {"receiptSHA": PRIOR[OLD+"probe-result.json"],
                                           "aggregate": aggregate, "individualActorHistoryRecorded": False,
                                           "usedToDeriveJointMembers": False},
            "actualRuntime": "UNKNOWN", "actualRminus": [], "actualRplus": "OPEN",
            "actualMethodCompletionClock": None, "newActualRows": 0,
            "sourceQualifierInvocations": 0, "nativeInvocations": 0,
            "mayPromoteLive": False}
    need(pins() == start, "SHADOW_JOINT_PRIOR_DRIFT")
    fixed(ARCHIVE+"SCOPE.json", SCOPE_SHA)
    fixed(ARCHIVE+"GOALS.json", GOALS_SHA)
    return {**body, "seal": digest(body)}


def adjudicate(proof):
    oracle = decode(fixed(ARCHIVE+"ORACLE.json", ORACLE_SHA))
    rel, result = proof["relation"], proof["assessment"]
    need(oracle["authority"] == rel["authority"] == proof["authority"] == AUTH
         and result["clock"] == oracle["clock"] == CLOCK
         and rel["actualRuntime"] == "UNKNOWN" and rel["actualMethodCompletionClock"] is None
         and [z["sourceRowIndex"] for z in rel["sourceCells"]] == oracle["rowIndices"],
         "SHADOW_JOINT_ORACLE_SCOPE")
    actual = {tuple(m["word"]): m for m in rel["members"]}
    expected = {tuple(m["word"]): m for m in oracle["schedules"]}
    need(len(actual) == len(expected) == oracle["scheduleWordCount"] == 6
         and set(actual) == set(expected), "SHADOW_JOINT_ORACLE_WORDS")
    for w, e in expected.items():
        m = actual[w]
        s = m["final"]
        entries = [[x["actor"], x["phase"], x["sourceRowIndex"], x["before"]["atomic"],
                    x["after"]["atomic"], x["casResponse"], x["terminalIncrement"]]
                   for x in m["orderedEvents"]]
        need(same(entries, e["steps"]) and same(s["outcomes"], e["outcomes"])
             and same(s["ownMicrosteps"], e["ownMicrosteps"])
             and same(s["terminalOutcomeClock"], e["terminalOutcomeClock"])
             and s["successClock"] == e["successClock"] and s["modelClock"] == e["modelClock"]
             and s["atomic"] == oracle["allFinalAtomic"]
             and s["terminalSuccessCount"] == oracle["allTerminalSuccessCount"]
             and m["actualActorOccurrenceObserved"] is False
             and m["actualMethodCompletionClock"] is None, "SHADOW_JOINT_ORACLE_FULL_STEPS")
    need(len(rel["jointProjection"]) == oracle["distinctJointOutcomes"]
         and {x["A"]+"/"+x["B"]: x["scheduleWordWeight"] for x in rel["jointProjection"]}
             == oracle["memberCountByOutcome"]
         and rel["prefix"]["prefixWordCounts"] == oracle["prefixCounts"], "SHADOW_JOINT_ORACLE_PROJECTION")
    h = {tuple(x["word"]): x for x in rel["prefix"]["atH3"]}
    for w, count, both in zip(oracle["atH3"]["prefixes"], oracle["atH3"]["terminalSuccessCounts"],
                              oracle["atH3"]["bothModeledOutcomesDetermined"]):
        x = h.pop(tuple(w))
        need(x["terminalSuccessCount"] == count and x["bothModeledOutcomesDetermined"] is both
             and x["modelTargetClock"] == (3 if both else None)
             and x["actualMethodCompletionClock"] is None, "SHADOW_JOINT_ORACLE_PREFIX")
    need(not h, "SHADOW_JOINT_ORACLE_PREFIX_COVERAGE")
    hist = [tuple(x["word"]) for x in oracle["schedules"]]
    goals = decode(fixed(ARCHIVE+"GOALS.json", GOALS_SHA))["goals"]
    need(len(result["results"]) == len(goals) == len(oracle["goals"]) == 7, "SHADOW_JOINT_ORACLE_GOAL_COUNT")
    for a, g, e in zip(result["results"], goals, oracle["goals"]):
        by = {tuple(x["word"]): x for x in a["classified"]}
        need(a["id"] == g["id"] == e["id"] and same(g["forbidden"], e["forbidden"])
             and a["status"] == e["status"] and set(by) == set(actual)
             and [by[w]["label"] for w in hist] == e["labels"]
             and all(by[w]["memberRef"] == actual[w]["memberRef"]
                     and by[w]["worldRef"] == actual[w]["context"]["worldRef"]
                     and by[w]["modelTerminalOutcomeClock"] == actual[w]["modelTerminalOutcomeClock"]
                     and by[w]["actualMethodCompletionClock"] is None for w in by)
             and set(a["conditionalBadMemberRefs"]) == {actual[w]["memberRef"]
                   for w, label in zip(hist, e["labels"]) if label == "BAD"},
             "SHADOW_JOINT_ORACLE_GOAL_LABELS")
    return {"checked": True, "oracleSHA": ORACLE_SHA, "scheduleWords": 6,
            "orderedCASOccurrences": sum(len(m["orderedEvents"]) for m in rel["members"]),
            "goalMemberClassifications": 42, "prefixWordCounts": oracle["prefixCounts"],
            "jointSupportSize": 2, "actualRuntime": "UNKNOWN", "actualRminus": [],
            "actualRplus": "OPEN", "actualMethodCompletionClock": None, "newActualRows": 0}


def verify(proof):
    need(type(proof) is dict and proof.get("seal") == digest(
        {k: v for k,v in proof.items() if k != "seal"}), "SHADOW_JOINT_PROOF_SEAL")
    expected = issue()
    need(same(proof, expected), "SHADOW_JOINT_PROOF_REPLAY")
    return {"proofSeal": proof["seal"], **adjudicate(expected)}


if __name__ == "__main__":
    need(__debug__, "SHADOW_JOINT_OPTIMIZED_DISABLED")
    if sys.argv[1:] == ["--issue"]:
        p = issue()
        adjudicate(p)
        print(canonical(p))
    elif sys.argv[1:] == ["--check"]:
        print(canonical(verify(decode(raw(ARCHIVE+"PROOF.json")))))
    else:
        raise ValueError("SHADOW_JOINT_FIXED_MODE")
