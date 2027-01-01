"""One serial CLI measurement per mode, then isolate the new fixture in a separate Node process."""
import json
from pathlib import Path
import subprocess
import sys
from time import perf_counter

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from scripts.evaluate import documents
from src.feedback.runtime import canonical
from src.obligation.machine import need

PIN = ROOT / "experiments/enforcement/receipts/proof.json"
PROBE = """
import { capture } from './experiments/enforcement/native.mjs';
import { jsonDigest } from './src/transfer/challenge.mjs';
import { readFileSync } from 'node:fs';
const options = JSON.parse(readFileSync(0, 'utf8'));
const ms = {};
let start = performance.now();
const trace = await capture(options, name => {
  const now = performance.now();
  ms[name] = +(now - start).toFixed(3);
  start = now;
});
console.log(JSON.stringify({ref:jsonDigest(trace), ms}));
"""


def record():
    proof = documents(PIN, 2_097_152)
    result = {"unit": "ms", "samplesPerMode": 1, "seal": proof["seal"]}
    for name, args in (("live", ["--live"]), ("archive", [])):
        command = [sys.executable, "-I", "-S", "-B", "scripts/enforcement.py", *args, "--check", str(PIN), "--timing"]
        start = perf_counter()
        run = subprocess.run(command, cwd=ROOT, check=True, timeout=30, capture_output=True)
        elapsed = round((perf_counter() - start) * 1000, 3)
        summary = json.loads(run.stdout)
        need(summary["checked"] and summary["seal"] == proof["seal"], "CLI_DIFFERENCE")
        result[name] = {**json.loads(run.stderr), "wallMs": elapsed}
    details = {}
    for name in ("manual", "intervention"):
        options = {"word": proof["manual"]["word"], "guard": proof["guard"] if name == "intervention" else None}
        run = subprocess.run(["node", "--max-old-space-size=192", "--input-type=module", "-e", PROBE],
                             input=canonical(options).encode(), cwd=ROOT, check=True, timeout=15, capture_output=True)
        data = json.loads(run.stdout)
        need(data["ref"] == proof[name]["ref"], "NATIVE_DIFFERENCE")
        details[name] = data["ms"]
    return {**result, "separateProbeProfile": details}


if __name__ == "__main__":
    print(canonical(record()))
