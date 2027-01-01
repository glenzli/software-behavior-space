"""Fixed finite batch to existing Stage52/55 monitor. No application imports."""
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

P = Path(__file__).resolve().parents[1] / "feedback" / "monitor.py"
assert hashlib.sha256(P.read_bytes()).hexdigest() ==     "ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4"
spec = importlib.util.spec_from_file_location("_sbs_pinned_monitor", P)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
items = json.load(sys.stdin)
assert isinstance(items, list) and len(items) <= 2048
result = []
for item in items:
    assert type(item) is dict and set(item) == {"forbidden", "environment"}
    module.validate(item["forbidden"])
    value, reason = module.evaluate(item["forbidden"], item["environment"])
    assert value is None or type(value) is bool
    result.append({"value": value, "reason": reason})
print(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
