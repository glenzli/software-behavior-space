"""Fixed private synthetic response experiment. No dynamic sources or probes."""
from pathlib import Path
from hashlib import sha256
import json
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))

LIMIT = 524288
FIXTURE = "experiments/joint-response-identity/archive/"
INPUTS = {
    "CATALOGUE.json": "925e5030e5b7fe799bbe0ef633dc1eeb6fa2c4f164485d6b36cf9b2bcb5d8a0f",
    "LEFT.json": "f0b44e02bcf81d28c051123b94e335a743db9d81f5c0e5688a1afa73fbca33b8",
    "RIGHT.json": "206ff28f2fa646aae1e58e86376fdb4d21fd6a904e101e1aede5a05a51061168",
    "GOALS.json": "6fcf18ed8da4fb5a31894e3c5849d26cc3d1928318f383f16dbf33ecb24813dc",
}
ORACLE_SHA = "2d9cc7ecabe8967c6a8079f9efad034217d2c8e0b478d11188163ac65667194d"
PRIOR = {
    "src/feedback/__init__.py": "059215aa1c61d232425e9ccd4b34b5640a523320d45d04cccf49a6d67b1db5f1",
    "src/feedback/runtime.py": "6ebf85f70c3b16df2cd40b2a7059ba7c05a412b85ea19e7a4a03efc00a9a4d27",
    "src/feedback/monitor.py": "ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4",
    "src/obligation/__init__.py": "b036ab0626eb719c1fcf3da342bfe59a5ef1aca7779c399f103d74f7f95ca1d8",
    "src/obligation/machine.py": "509cb547ca5281ca3bda3315533ccd0f3929f9365d9c0ca85541ab1092a855e8",
    "experiments/observation-certificates/python-vertical-slice/theory/SHA256SUMS": "6afa7934b6605b31c57475669bf39153e47744c1aa57ebc684dee7bfaa6df0a5",
    "experiments/observation-certificates/python-vertical-slice/theory/pins.py": "2e077edcbf8d9f2302e3fd37b42ab627edd121bad3a90d115836135722be3372",
    "experiments/observation-certificates/python-vertical-slice/theory/registry.py": "a01f0362c9982648b9cdef99b13090606eab0af6f7d42c87f8ebb2404cdde741",
}


def raw(relative, bound=LIMIT):
    path = ROOT / relative
    if (not path.is_relative_to(ROOT) or any(p.is_symlink() for p in (path, *path.parents)
                                            if p.is_relative_to(ROOT))
            or not path.is_file() or not 0 < path.stat().st_size <= bound):
        raise ValueError("RESPONSE_FIXED_PATH")
    with path.open("rb") as h:
        contents = h.read(bound+1)
    if not 0 < len(contents) <= bound:
        raise ValueError("RESPONSE_FIXED_SIZE")
    return contents


def fixed(relative, key):
    contents = raw(relative)
    if sha256(contents).hexdigest() != key:
        raise ValueError("RESPONSE_FIXED_HASH")
    return contents


def decode(contents):
    def unique(pairs):
        d = {}
        for k, v in pairs:
            if k in d:
                raise ValueError("RESPONSE_JSON_DUPLICATE_KEY")
            d[k] = v
        return d
    def reject(_):
        raise ValueError("RESPONSE_JSON_NONINTEGER")
    return json.loads(contents.decode("utf-8"), object_pairs_hook=unique,
                      parse_float=reject, parse_constant=reject)


def tool_pins():
    prior = {k: sha256(fixed(k, h)).hexdigest() for k, h in PRIOR.items()}
    own = {k: sha256(raw(k)).hexdigest() for k in (
        "experiments/joint-response-identity/derive.py", "experiments/joint-response-identity/check.py")}
    return {**prior, **own}


# Bind existing exact monitor and runtime implementation before loading it.
tool_pins()
from src.feedback.runtime import canonical, digest
from src.obligation.machine import need
from derive import derive, assess, AUTH, same


def load_model():
    pins = tool_pins()
    blobs = {k: decode(fixed(FIXTURE+k, h)) for k, h in INPUTS.items()}
    need(pins == tool_pins(), "RESPONSE_TOOL_DRIFT")
    return blobs


def issue():
    pins = tool_pins()
    b = load_model()
    # NO oracle read, old verdict, real source or source verifier here.
    relation = derive(b["CATALOGUE.json"], b["LEFT.json"], b["RIGHT.json"])
    report = assess(relation, b["GOALS.json"])
    body = {"format": "sbs.synthetic-joint-response-proof/1", "authority": AUTH,
            "fixturePins": INPUTS, "toolPins": pins, "relation": relation, "assessment": report,
            "actualRminus": [], "actualRplus": "OPEN", "newActualRows": 0,
            "actualRuntime": "UNKNOWN", "mayPromoteLive": False,
            "sourceQualifierInvocations": 0, "actualProbeExecuted": False}
    need(pins == tool_pins(), "RESPONSE_TOOL_DRIFT")
    for k, h in INPUTS.items():
        fixed(FIXTURE+k, h)
    return {**body, "seal": digest(body)}


def adjudicate(proof):
    """Compare the separately frozen oracle only after deriving the receipt."""
    oracle = decode(fixed(FIXTURE+"ORACLE.json", ORACLE_SHA))
    r, a = proof["relation"], proof["assessment"]
    need(oracle["authority"] == r["authority"] == AUTH
         and oracle["inputPointOrder"] == [p["pointId"] for p in r["points"]]
         and oracle["memberOrder"] == [m["memberId"] for m in r["members"]]
         and oracle["commandWord"] == r["word"] and oracle["clock"] == r["clock"]
         and r["actualRuntime"] == a["actualRuntime"] == "UNKNOWN",
         "RESPONSE_ORACLE_SCOPE")
    for m, e in zip(r["members"], oracle["members"]):
        need(m["pointId"] == e["point"] and m["memberId"] == e["id"]
             and m["evidenceClass"] == e["kind"] and same(m["modelCompletionClock"], e["modelClock"])
             and same(m["knownPrefixClock"], e["knownPrefixClock"])
             and same(m["firstOpenOrdinal"], e.get("firstOpenOrdinal")),
             "RESPONSE_ORACLE_MEMBER_CLOCK")
        if e["kind"] == "O":
            need(m["outcome"] is None and m["jointRelationRef"] is None
                 and e["firstOpenOrdinal"] == len(m["knownPrefixJournal"]) + 1
                 and ("p" not in e or m["fragments"][0]["outcome"]["p"] is e["p"]),
                 "RESPONSE_ORACLE_OPEN")
        else:
            exit = {"kind": e["exit"], "p": e["p"]}
            if e["exit"] == "RETURN":
                exit["q"] = e["q"]
            else:
                exit["exception"] = {"kind": e["exceptionKind"]}
            need(same(m["outcome"], exit) and m["jointRelationRef"]
                 and len(m["modelOrderedJournal"]) == 2, "RESPONSE_ORACLE_OUTCOME")
    for p, e in zip(r["points"], oracle["independentRoster"]):
        em = next((m for m in r["members"] if m["memberId"] == e["nonemptyLowerWitness"]), None)
        need(p["pointId"] == e["point"] and p["memberIds"] == e["responseSlots"]
             and p["syntheticRplus"]["carrierClosed"] is e["carrierClosed"]
             and p["nonemptyLowerWitnessRef"] == (None if em is None else em["jointRelationRef"]),
             "RESPONSE_ORACLE_ROSTER")
    need(len(a["results"]) == len(oracle["expectedGoals"]) == 4, "RESPONSE_ORACLE_GOALS")
    goals = decode(fixed(FIXTURE+"GOALS.json", INPUTS["GOALS.json"]))["goals"]
    for q, g, e in zip(a["results"], goals, oracle["expectedGoals"]):
        need(q["id"] == g["id"] == e["id"] and same(g["forbidden"], e["forbidden"])
             and q["primaryStatus"] == e["primaryStatus"] and same(q["counts"], e["counts"])
             and q["knownBadMemberIds"] == e["knownBadMemberIds"]
             and [m["label"] for m in q["classifiedMembers"]] == e["memberLabels"]
             and [p["status"] for p in q["points"]] == e["pointStatus"]
             and [m["memberRef"] for m in q["classifiedMembers"]] == [m["memberRef"] for m in r["members"]]
             and [p["pointRef"] for p in q["points"]] == [p["pointRef"] for p in r["points"]]
             and all(m["predicateEvaluated"] is (m["evidenceClass"] != "O") for m in q["classifiedMembers"]),
             "RESPONSE_ORACLE_GOAL_LABELS")
    need(a["monitorModelMemberEvaluations"] == 56 and len(r["members"]) == 16 and len(r["points"]) == 8,
         "RESPONSE_ORACLE_CARDINALITY")
    return {"checked": True, "oracleSHA": ORACLE_SHA, "memberClassifications": 64,
            "pointClassifications": 32, "modelMemberMonitorEvaluations": 56,
            "skippedOpenPredicates": 8, "actualRuntime": "UNKNOWN", "actualRminus": [],
            "actualRplus": "OPEN", "newActualRows": 0}


def verify(proof):
    need(type(proof) is dict and proof.get("seal") == digest(
        {k: v for k, v in proof.items() if k != "seal"}), "RESPONSE_PROOF_SEAL")
    expected = issue()
    need(same(proof, expected), "RESPONSE_PROOF_REPLAY")
    return {"proofSeal": proof["seal"], **adjudicate(expected)}


if __name__ == "__main__":
    need(__debug__, "RESPONSE_OPTIMIZED_DISABLED")
    if sys.argv[1:] == ["--issue"]:
        proof = issue()
        adjudicate(proof)
        print(canonical(proof))
    elif sys.argv[1:] == ["--check"]:
        print(canonical(verify(decode(raw(FIXTURE+"PROOF.json")))))
    else:
        raise ValueError("RESPONSE_FIXED_MODE")
