"""Serial CLI checks and a separate instrumented decomposition. Timings are not proof data."""
import argparse
import cProfile
import json
from pathlib import Path
import pstats
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))
from scripts.evaluate import documents
from src.environment import certificate, source
from src.feedback.runtime import canonical
from src.obligation.machine import need


def timed(case):
    label = "cut" if case in source.STATIC else "service"
    ref = HERE / "receipts" / f"{case}-{label}.json"
    request = HERE / (label + ".json")
    args = [sys.executable, "-I", "-S", "-B", "scripts/environment.py", "--case", case,
            "--request", str(request), "--check", str(ref), "--timing"]
    proof = documents(ref, 8_388_608)
    result = {"case": case, "seal": proof["seal"], "unit": "ms", "samplesPerMode": 1}
    for variant, flags in (("live", ["--live"]), ("archive", [])):
        run = subprocess.run([*args, *flags], cwd=ROOT, capture_output=True, timeout=20)
        answer = json.loads(run.stdout)
        need(run.returncode == 0 and answer["checked"] and answer["seal"] == result["seal"], "RECHECK_FAILED")
        result[variant] = json.loads(run.stderr)
    contract = documents(request)
    tracker = cProfile.Profile()
    with tracker:
        current = certificate.issue(case, contract, live=True)
        certificate.verify(current, proof)
    stats = pstats.Stats(tracker).stats

    def ms(module, name):
        values = [row[3] for (file, _, fn), row in stats.items() if file.endswith("/" + module + ".py") and fn == name]
        need(len(values) == 1, "PROFILE_DRIFT")
        return round(values[0] * 1000, 3)

    parts = {"productGraph": ms("obligation/product", "lift"), "kernel": ms("environment/game", "solve"),
             "certificateCompare": ms("environment/certificate", "verify")}
    parts["distancesAndWitnesses"] = round(ms("obligation/product", "evaluate") - parts["productGraph"], 3)
    if case in source.STATIC:
        parts.update(staticReadAndBinding=ms("environment/source", "read"), native=None)
    else:
        parts["admissionAndShutdown"] = ms("feedback/flow", "admitted")
        parts["native"] = (ms("feedback/promote", "native") if case == "storybook" else
                           round(ms("py/fixtures", "native") + ms("feedback/ocr", "_observe_exit"), 3))
    result["separateProfilePartial"] = parts
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", choices=source.CASES)
    need(__debug__ and not sys.flags.optimize, "OPTIMIZED_RUNTIME")
    print(canonical(timed(parser.parse_args().case)))
