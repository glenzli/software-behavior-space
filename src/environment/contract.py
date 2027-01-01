"""A finite contract on command opportunities, never on wall time."""
from ..obligation.machine import named, need
from .source import STATIC

FORMAT = "sbs.environment/1"


def validate(case, contract):
    need(type(contract) is dict and set(contract) == {"format", "H", "due", "always", "windows"}
         and contract["format"] == FORMAT, "CONTRACT_FIELDS")
    h, d, keep, windows = (contract[k] for k in ("H", "due", "always", "windows"))
    need(h == "all" or type(h) is int and 1 <= h <= 100, "HORIZON")
    need(d is None or type(d) is int and 0 <= d <= 8, "DEADLINE")
    need(keep == "all" or type(keep) is list and len(keep) <= 16 and all(map(named, keep))
         and len(keep) == len(set(keep)), "MANDATORY_ACTIONS")
    need(type(windows) is list and all(w is None or type(w) is int and 1 <= w <= 8 for w in windows)
         and len(windows) == len(set(windows)), "SERVICE_WINDOWS")
    need(not windows or h == "all" and d is not None, "WINDOW_SCOPE")
    if case in STATIC:
        need(h == 1 and keep == "all" and d is None, "STATIC_ONE_STEP_ONLY")
    return {"format": "sbs.obligation/1", "property": "matched-close", "H": 100 if h == "all" else h, "due": d}
