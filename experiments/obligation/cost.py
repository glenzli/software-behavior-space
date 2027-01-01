"""One instrumented live acquisition and proof check. No timings enter certificates."""
from argparse import ArgumentParser
import cProfile
from pathlib import Path
import pstats
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
from scripts.evaluate import documents
from src.feedback.runtime import canonical
from src.obligation import bridge, certificate
from src.obligation.machine import need


def profile(case):
    reference = documents(HERE / "receipts" / (case + "-proof.json"), 8_388_608)
    request = documents(HERE / "safety.json")
    tracker = cProfile.Profile()
    with tracker:
        data = bridge.capture(case)
        result = certificate.issue(case, data, request)
        certificate.check(result, reference)
    stats = pstats.Stats(tracker).stats

    def elapsed(module, fn):
        times = [row[3] for (path, _, name), row in stats.items()
                 if path.endswith("/" + module + ".py") and name == fn]
        need(len(times) == 1, "PROFILE_FUNCTION_DRIFT")
        return times[0]

    source = elapsed("obligation/bridge", "capture")
    frontend = elapsed("feedback/flow", "admitted")
    if case == "ocr":
        native = elapsed("py/fixtures", "native") + elapsed("feedback/ocr", "_observe_exit")
    else:
        native = elapsed("feedback/promote", "native")
    lift = elapsed("obligation/product", "lift")
    totals = {
        "sourceAdmissionAndShutdown": frontend, "controlledNativeCalls": native,
        "remainingSourceWork": source - frontend - native,
        "allProductGraphs": lift, "solveAndWitness": elapsed("obligation/product", "evaluate") - lift,
        "balance": elapsed("obligation/balance", "balance"),
        "quotientAndCompatibility": elapsed("obligation/quotient", "inspect_relation"),
        "bound": elapsed("obligation/residence", "analyze"),
        "compare": elapsed("obligation/certificate", "check"),
    }
    need(all(x >= 0 for x in totals.values()), "PROFILE_DRIFT")
    return {"case": case, "checkedSeal": result["seal"], "partialCumulativeMs": {
        k: round(v * 1000, 3) for k, v in totals.items()}}


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("case", choices=("ocr", "storybook"))
    need(__debug__ and not sys.flags.optimize, "OPTIMIZED_RUNTIME")
    print(canonical(profile(parser.parse_args().case)))
