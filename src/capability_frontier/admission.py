"""Externally fixed source receipts and the separate exhaustive experiment."""
from ..feedback.runtime import ROOT, sha, digest
from ..obligation.machine import need
from ..capabilities.certificate import _read
from scripts.evaluate import documents

PINS = {
    "experiments/environment/receipts/storybook-service.json": "5c9f7f693331216ea1528faa1b98b9a7d995c3eab88e2263a6a91b1bb1e05be2",
    "experiments/enforcement/receipts/proof.json": "f2f8fdfcd53fd974c2db820e71137258ad763160b79ec95bf4912ceb4bb8f789",
    "experiments/capabilities/receipts/requirements-proof.json": "ca5cbf83e033609137c861c08d55de89bbf87965f6c446ed04786c064185bb78",
    "experiments/capability-frontier/archive/oracle.json": "082f685c04351104d0da1cb22962a629271afe1ce0066a096271676f7065f133",
    "experiments/capability-frontier/archive/oracle.py": "ff0c0f3abf92c1088d703f7f8d85b812ed967963a300498ab625359657358765",
}


def load(root=ROOT):
    # The pins are not taken from the candidate proof.
    for name, expected in PINS.items():
        path = root / name
        need(path.stat().st_size <= 8_388_608 and sha(path.read_bytes()) == expected, "STALE_FRONTIER_INPUT")
    service, caller = (_read(k) for k in ("storybook-service", "caller"))
    cap = documents(root / "experiments/capabilities/receipts/requirements-proof.json", 131072)
    oracle = documents(root / "experiments/capability-frontier/archive/oracle.json", 131072)
    need(digest({k:v for k,v in cap.items() if k != "seal"}) == cap["seal"]
         and service["seal"] == caller["prior"] == cap["inputs"]["storybook-service"]
         and caller["seal"] == cap["inputs"]["caller"], "FRONTIER_SOURCE_CHAIN")
    # cap is a sealed historical input; its full solver is not rerun here.
    # Current source relation and manual authority are independently reissued
    # by _read above; the present finite proof does not assume cap's conclusions.
    return service, caller, cap, oracle
