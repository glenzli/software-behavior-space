"""Load only the reviewed frontend, fixture definitions and proof rule."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "experiments/observation-certificates/python-vertical-slice"
PY = BASE / "py"
THEORY = BASE / "theory"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def checked(folder, filename, expected, names):
    content = (folder / filename).read_bytes()
    if sha(content) != expected:
        raise ValueError("DEPENDENCY_MANIFEST_CHANGED")
    pins = {file: key for key, file in (line.split() for line in content.decode().splitlines())}
    if any(sha((folder / file).read_bytes()) != pins[file] for file in names):
        raise ValueError("DEPENDENCY_BYTES_CHANGED")
    return {file: pins[file] for file in names}


def dependencies():
    return {
        "frontend": checked(PY, "MANIFEST.sha256",
            "eb00f2bebec86db3b9a2b9f5f96bbf9d0a31a31ffbb85a3cc48250a7eee79610",
            ["adapter.py", "lifecycle-frontend.py", "fixtures.py", "verify.py", "cli.py"]),
        "rule": checked(THEORY, "SHA256SUMS",
            "6afa7934b6605b31c57475669bf39153e47744c1aa57ebc684dee7bfaa6df0a5",
            ["pins.py", "registry.py"]),
    }


PINS = dependencies()
sys.path[:0] = [str(PY), str(THEORY)]
try:
    import adapter
    import fixtures
    from adapter import canonical, digest
    from registry import Registry
finally:
    del sys.path[:2]


def cli(request):
    # Fixed launcher, no source file or request-provided directory on sys.path.
    launcher = ("import runpy,sys; sys.path.insert(0,sys.argv[1]);"
                "runpy.run_path(sys.argv[1]+'/cli.py',run_name='__main__')")
    if dependencies() != PINS:
        raise ValueError("DEPENDENCY_DRIFT")
    completed = subprocess.run(
        [sys.executable, "-I", "-S", "-B", "-c", launcher, str(PY)],
        input=canonical(request).encode(), capture_output=True, timeout=8, check=True)
    return json.loads(completed.stdout)
