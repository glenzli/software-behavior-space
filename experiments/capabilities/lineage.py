"""Optional local audit. Verify prior private records without executing their code or exporting source."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from scripts.evaluate import Parser, documents
from src.compatibility import certificate as joint
from src.environment import check, game
from src.feedback.runtime import canonical, files, sha
from src.obligation.machine import need

REPORTS = [
    "9764f5dd1b02f937986d2a1c2e7d09f962db216f1c8be9398ed1a81bf00fa0b6",
    "cf0bc917deb49d1afa5cd02ebd20f503c5a3aa4e0f6908a713ae72137f855b65",
    "bd72a791ad89ae7dbd07ff3d981474bfca0d074d1b154dc7d12426c9e50aa331",
]


def load(path, expected):
    need(sha(path.read_bytes()) == expected, "ARCHIVE_CHANGED")
    return documents(path, 2_097_152)


def anchors(path, index):
    blobs = {}
    for k, row in index["files"].items():
        data = (path / (k + ".source")).read_bytes()
        need(sha(data) == row["liveSHA"] and len(data) == row["bytes"], "SOURCE_DIFFERENCE")
        blobs[k] = data
    for a in index["anchors"].values():
        lo, hi = a["range"]
        x, y = a["lines"]
        data = blobs[a["file"]]
        part = data[lo:hi]
        need(sha(part) == a["sha"] and part.count(a["literal"].encode()) == 1
             and b"".join(data.splitlines(keepends=True)[x-1:y]) == part, "ANCHOR_DIFFERENCE")


def audit(ref, caller, link):
    for path, pin in zip((ref, caller, link), REPORTS):
        need(sha((path / "REPORT.md").read_bytes()) == pin, "REPORT_CHANGED")
    results = load(ref / "results.json", "def8235a0e0b2b700a87acecfdfac58c1cabebac845482d0e08a660f0daff079")
    for name, pin in results["archivePins"].items():
        need(sha((ROOT / "experiments/environment/receipts" / (name + ".json")).read_bytes()) == pin,
             "REQUIRED_VERSION_CHANGED")
    caller_ref = "169183a89cef906a6a1c068b5a843a6202fed935587a1ce181016148f8d4d2ff"
    index = load(caller / "source.json", caller_ref)
    anchors(caller, index)
    controls = {}
    hashes = {**results["callerPins"], "predispatch-guard": "f5825535cfd924db5bd170b2a5eae148602366b28749ca2f67af9d530241c2a8"}
    for name, pin in hashes.items():
        row = load(caller / (name + ".json"), pin)
        need(row["sourceSHA"] == caller_ref and row["solverPins"] == files(*row["solverPins"])
             and all(a == index["anchors"][k] for k, a in row["sourceAnchors"].items()), "CALLER_ANCHORS")
        need(check.verify(row["arena"], row["proof"]) and game.solve(row["arena"]) == row["proof"], "CALLER_GAME")
        controls[name] = {"arena": row["arena"], "status": row["proof"]["status"], "ref": pin}
    doc = load(link / "composition.json", "515818dfd991d5c4b53cc008adb0733d20697c8b82e53ff3e6d7be9a1bdce360")
    interface = load(link / "source.json", doc["sourceSHA"])
    frames = load(link / "frames.json", doc["frameSHA"])
    need(interface["cutSHA"] == caller_ref and frames["sourceSHA"] == doc["sourceSHA"]
         and all(v == index["anchors"][k] for k, v in interface["anchors"].items())
         and all(v == index["files"][k] for k, v in interface["files"].items()), "BOUNDARY_CHANGED")
    cases = {}
    for name, row in doc["cases"].items():
        design, rules = row["design"], row["rules"]
        for receipt, conditions in (("naiveLocalOnly", rules[:2]), ("composed", rules)):
            joint.check(design, conditions, row[receipt])
            need(joint.issue(design, conditions) == row[receipt], "LINK_REISSUE")
        cases[name] = {"design": design, "rules": rules,
                       "seals": [row[k]["seal"] for k in ("naiveLocalOnly", "composed")]}
    return {"reports": REPORTS, "runtime": "UNKNOWN", "authority": "DECLARED_CONTROLS",
            "callerRef": caller_ref, "linkRef": doc["sourceSHA"],
            "sourceCounts": {"files": len(index["files"]), "anchors": len(index["anchors"])},
            "anchors": {k: {f: a[f] for f in ("file", "lines", "sha")} for k, a in interface["anchors"].items()},
            "controls": controls, "links": cases, "frames": [{k: v for k, v in row.items() if k != "assumption"}
                                                             for row in frames["rows"]],
            "comparison": {"sensors": results["observation"]["minimumSets"],
                           "slots": [r["removableAt"] for r in results["mandatoryStorybook"]["minimumSets"]],
                           "counts": results["mandatoryStorybook"]["countsByCostStatus"]}}


if __name__ == "__main__":
    parser = Parser(description=__doc__, allow_abbrev=False)
    for name in ("refinement", "caller", "composition"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    print(canonical(audit(args.refinement, args.caller, args.composition)))
