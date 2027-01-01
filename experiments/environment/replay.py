"""Select distinguishing command words from the checked envelopes and run isolated TypeScript."""
import argparse
from collections import deque
from pathlib import Path
import sys

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))

from scripts.evaluate import documents
from experiments.obligation import replay as original
from src.feedback.runtime import canonical, digest, files
from src.obligation import bridge, pins
from src.obligation.machine import need
from src.environment import certificate


def shortest(model, primary, other):
    """Find a shortest word in the first language but not the second."""
    root = model["initial"]
    queue, paths = deque([root]), {root: []}
    while queue:
        sid = queue.popleft()
        for aid in primary[sid]:
            word = paths[sid] + [aid]
            if aid not in other.get(sid, []):
                return word
            target = model["rows"][sid][aid]["to"]
            if target not in paths:
                paths[target] = word
                queue.append(target)
    raise ValueError("NO_DISTINGUISHING_WORD")


def derive():
    request = documents(HERE / "service.json")
    need(request["H"] == "all" and request["due"] == 2, "REPLAY_DEADLINE_SCOPE")
    full = certificate.issue("storybook", request)
    prior = certificate.issue("storybook", request, stage=full["origin"]["stage"] - 1)
    model = full["arena"]
    group = full["memoryless"]["holders"]
    left, right = [{s: entry["enabled"].get(o, []) for s, o in group["observations"].items()}
                   for entry in group["maximal"]]
    one = next(w for w in full["windows"] if w["width"] == 1)
    strict = {s: x["allow"] for s, x in one["offeredFrom"].items()}
    lower = full["solution"]["lower"]["layers"][-1]
    old = prior["solution"]["lower"]["layers"][-1]
    # An equal state number is not generally an identity across stages.
    need(prior["product"]["states"] == full["product"]["states"]
         and prior["arena"]["actions"] == model["actions"], "UNBOUND_STATE_PAIR")
    for sid, actions in old.items():
        for aid in actions:
            need(prior["arena"]["rows"][sid][aid] == model["rows"][sid][aid], "PREVIOUS_STEP_DRIFT")
    added = shortest(model, lower, old)

    def step(word):
        sid = model["initial"]
        for aid in word:
            sid = model["rows"][sid][aid]["to"]
        return sid

    need(prior["arena"]["rows"][step(added[:-1])][added[-1]]["kind"] == "unknown", "EXPECTED_NEW_PROBE")
    words = {"unsafe-union": group["union"]["word"],
             "first-only": shortest(model, left, right), "second-only": shortest(model, right, left),
             "extra-slack": shortest(model, lower, strict), "probe-gain": added}
    return words, {"prior": prior["seal"], "full": full["seal"], "source": full["origin"]["ledger"]}


def episodes(data, words):
    table = bridge.snapshot(data, len(data["stages"]) - 1)
    paths = {}
    for name, word in words.items():
        points, state = original.walk(table, word)
        cleanup = ["finish-" + who for who in table[1][state]["values"]["held"]]
        tail, end = original.walk(table, cleanup, state)
        need(table[1][end]["values"] == {"held": []}, "REPLAY_DRAIN")
        paths[name] = {"word": word, "points": points, "cleanup": cleanup, "tail": tail}
    return paths


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--check")
    args = parser.parse_args()
    need(__debug__ and not sys.flags.optimize, "OPTIMIZED_RUNTIME")
    words, proofs = derive()
    data = documents(ROOT / "experiments/obligation/receipts/storybook-source.json", 1_048_576)
    need(data["seal"] == proofs["source"], "REPLAY_SOURCE_BINDING")
    bridge.validate("storybook", data)
    paths = episodes(data, words)
    actual = original.native(pins.read("storybook"), paths)
    observations = original.compare(data, paths, actual)
    # Reconstruct ages from Set mutations, including any intermediate delete.
    for name, path in observations.items():
        ages = {}
        for step in path["steps"]:
            ages = {k: v + 1 for k, v in ages.items()}
            for e in step["events"]:
                if e["kind"] == "set.add":
                    ages[e["job"]] = 0
                elif e["kind"] == "set.delete":
                    del ages[e["job"]]
            need(sorted(ages) == step["after"]["held"], "AGE_BINDING")
            step["ages"] = ages
            due = any(v >= 2 for v in ages.values())
            need(due == (name == "unsafe-union" and step is path["steps"][-1]), "OBSERVED_DEADLINE")
    body = {"format": "sbs.environment-words/1", "proofs": proofs, "source": data["seal"],
            "liveRuntime": "UNKNOWN", "scope": "Five finite controlled words. Cleanup excluded.",
            "paths": observations, "tools": files("experiments/environment/replay.py",
                "experiments/obligation/replay.py", "experiments/obligation/replay.mjs")}
    report = {**body, "seal": digest(body)}
    if args.check is not None:
        need(canonical(documents(args.check, 320_000)) == canonical(report), "STALE_REPLAY")
        report = {"checked": True, "seal": report["seal"]}
    print(canonical(report))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, AssertionError, StopIteration) as error:
        print(canonical({"status": "UNKNOWN", "checked": False, "reason": str(error) if
                         type(error) is ValueError and str(error).isupper() and str(error).isidentifier()
                         else "REPLAY_REFUSED"}))
        sys.exit(2)
