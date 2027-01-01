"""Audit two earlier, private experiments without importing their code or retaining sources."""
import argparse
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
from scripts.evaluate import documents
from src.feedback.runtime import canonical, digest, files, sha
from src.obligation.machine import need


def review(case, folder):
    paths = {"paint": "source-and-contract.json", "vox": "bound.json"}
    bound = documents(folder / paths[case], 2_000_000)
    replay = documents(folder / "replay-receipt.json", 100_000)
    stamps = replay["outputs" if case == "paint" else "hashes"]
    need(len(stamps) == (12 if case == "paint" else 11), "LEGACY_REPLAY_SCOPE")
    for name, expected in stamps.items():
        need(name == Path(name).name and name.endswith(".json")
             and sha((folder / name).read_bytes()) == expected, "LEGACY_RESULT_DRIFT")
    pins = bound["pins"]
    need(len(pins) == 36 and all(Path(p).parts[:-1] in (("src", group) for group in
         ("feedback", "obligation", "commitment", "compatibility")) for p in pins), "LEGACY_DEPENDENCIES")
    need(files(*pins) == pins, "LEGACY_PROGRAM_DRIFT")
    manifest = documents(HERE / case / "manifest.json", 100_000)
    if case == "paint":
        old, new = bound["ast"]["events"], manifest["ast"]["anchors"]
        need(manifest["source"]["sha256"] == bound["ast"]["sourceSHA"]
             and manifest["sdk"]["sha256"] == bound["contract"]["headerSHA"]
             and manifest["sdk"]["spanSHA256"] == bound["contract"]["headerSpanSHA"], "SDK_OR_SOURCE_DRIFT")
    else:
        old, new = bound["anchors"], manifest["anchors"]
        for stamp in bound["files"].values():
            need("headSHA" not in stamp, "AMBIGUOUS_HEAD_DIGEST")
            stamp["headSHA"] = stamp.pop("HEADSHA")
        need(manifest["head"] == bound["head"] and set(manifest["files"]) == set(bound["files"])
             and all(item.items() <= manifest["files"][k].items() for k, item in bound["files"].items()),
             "RUST_REFERENCE_DRIFT")
        for name, item in old.items():
            need(digest(item.pop("needleTokens")) == new[name]["needleSHA"], "RUST_TOKENS")
    need(set(old) == set(new) and all(r.items() <= new[k].items() for k, r in old.items()), "LEGACY_ANCHOR_DRIFT")
    return {"report": sha((folder / "REPORT.md").read_bytes()), "outputPins": digest(stamps),
            "legacyBound": sha((folder / paths[case]).read_bytes()), "checkedOutputs": len(stamps),
            "replayReceipt": sha((folder / "replay-receipt.json").read_bytes()),
            "sharedProgram": digest(pins), "pinnedFiles": len(pins), "matchedAnchors": len(old),
            "newManifest": sha((HERE / case / "manifest.json").read_bytes())}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--paint", type=Path, required=True)
    parser.add_argument("--vox", type=Path, required=True)
    parser.add_argument("--check", type=Path)
    args = parser.parse_args()
    result = {case: review(case, directory) for case, directory in (("paint", args.paint), ("vox", args.vox))}
    need(result["paint"]["sharedProgram"] == result["vox"]["sharedProgram"], "DIFFERENT_PROGRAMS")
    if args.check:
        need(canonical(result) == canonical(documents(args.check)), "AUDIT_DRIFT")
    print(canonical(result))
