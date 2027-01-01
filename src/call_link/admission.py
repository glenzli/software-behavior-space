"""Trusted archived inputs are outside a candidate link certificate."""
import json
from pathlib import Path
from ..feedback.runtime import ROOT, sha
from ..obligation.machine import need
from scripts.evaluate import read, unique

PINS = {
    "experiments/capabilities/controls.json": "6304a544d76c67c15c0f0d3ddc1592a278e134c39076c136b4f99dfec3db9565",
    "experiments/call-link/archive/qualification.json": "907e9bb68cc9bad33838cff760c4bfb3ec5fefc1788a11e31ced4ea911995a1b",
    "experiments/call-link/archive/native.json": "b672b756fefa6cb484887885a4876cb01aa2d02a6f396b29cd94e10d25615dd9",
    "experiments/call-link/archive/composition.json": "ca27b0b8abd849a4f246c5379ab10f2df131bd46a72ca3392609eb763e4e3523",
}


def load(root=ROOT):
    result = []
    for name, expected in PINS.items():
        path = root / name
        raw = read(path, 262144)
        need(sha(raw) == expected, "STALE_REVIEWED_INPUT")
        def reject(value):
            raise ValueError("NON_INTEGER_NUMBER")
        result.append(json.loads(raw.decode("utf-8"), object_pairs_hook=unique,
                                 parse_float=reject, parse_constant=reject))
    vox, qual, native, composition = result
    need(vox["authority"] == "DECLARED_CONTROLS" and vox["runtime"] == "UNKNOWN",
         "VOX_AUTHORITY")
    need(qual["authority"] == "SOURCE_BOUND_ISOLATED_ADMISSION"
         and composition["authority"] == "ISOLATED_CUT_AND_CONDITIONAL_LINK"
         and qual["liveRuntime"] == composition["liveRuntime"] == "UNKNOWN"
         and composition["pinnedQualification"] == PINS["experiments/call-link/archive/qualification.json"]
         and composition["pinnedNative"] == PINS["experiments/call-link/archive/native.json"]
         and qual["inputs"] == native["sourceInputs"] and qual["generated"] == native["generated"],
         "UNBOUND_PAINT_ARCHIVE")
    return tuple(result)


def source_bytes(qual, source_root):
    """Optional current-byte rebind, never a claim that the actual call ran."""
    anchors = {"typescript": "ts", "intent": "ts", "rust": "rust", "rustPrefix": "rust",
               "profile": "rust", "rustSave": "rust", "cBounds": "c", "cBoundsReturn": "c",
               "cEncoder": "c", "cGate": "c", "cSize": "c"}
    root = Path(source_root).resolve()
    contents = {}
    for key, row in qual["inputs"].items():
        relative = Path(row["path"])
        need(not relative.is_absolute() and ".." not in relative.parts, "SOURCE_SCOPE")
        path = (root / relative).resolve()
        need(path.is_relative_to(root) and path.is_file(), "SOURCE_SCOPE")
        body = path.read_bytes()
        need(sha(body) == row["sha256"], "STALE_PAINT_SOURCE")
        contents[key] = body
    def bind(body, anchor):
        start, end = anchor["startByte"], anchor["endByte"]
        need(0 <= start < end <= len(body)
             and sha(body[start:end]) == anchor["sha256"]
             and body[:start].count(b"\n") + 1 == anchor["line"], "SOURCE_ANCHOR_DRIFT")
    need(set(anchors) == set(qual["anchors"]), "SOURCE_ANCHOR_DOMAIN")
    for key, kind in anchors.items():
        bind(contents[kind], qual["anchors"][key])
    for entry in qual["wire"]["typescript"]:
        bind(contents["ts"], entry["source"])
    return {"status": "EXACT_SOURCE_BYTES", "files": len(contents),
            "anchors": len(anchors) + len(qual["wire"]["typescript"]), "liveRuntime": "UNKNOWN"}
