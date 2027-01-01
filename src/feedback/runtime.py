"""Canonical JSON and the pinned finite-graph rule, independent of source language."""
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "experiments/observation-certificates/python-vertical-slice"
THEORY = BASE / "theory"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def digest(value):
    return sha(canonical(value).encode())


def files(*names):
    return {name: sha((ROOT / name).read_bytes()) for name in names}


def checked(folder, filename, expected, names):
    content = (folder / filename).read_bytes()
    if sha(content) != expected:
        raise ValueError("DEPENDENCY_MANIFEST_CHANGED")
    pins = {file: key for key, file in (line.split() for line in content.decode().splitlines())}
    if any(sha((folder / file).read_bytes()) != pins[file] for file in names):
        raise ValueError("DEPENDENCY_BYTES_CHANGED")
    return {file: pins[file] for file in names}


def dependencies():
    return checked(THEORY, "SHA256SUMS",
                   "6afa7934b6605b31c57475669bf39153e47744c1aa57ebc684dee7bfaa6df0a5",
                   ["pins.py", "registry.py"])


PINS = dependencies()
sys.path.insert(0, str(THEORY))
try:
    from registry import Registry
finally:
    sys.path.pop(0)
