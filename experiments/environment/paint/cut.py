"""Conditional one-command Paint ownership cut, without executing Paint or its SDK."""

import json
import os
from pathlib import Path
import subprocess

from src.feedback.relation import Relation
from src.feedback.runtime import ROOT, digest, sha
from src.obligation.machine import need


MANIFEST = Path(__file__).with_name("manifest.json")
MANIFEST_SHA256 = "e8964061ebce955c3e85414b93c4de11d8212a4031238c5e6f84e75cb3b25c3e"
OWNER = "paint-separate-image"
PROVIDER = "cg-provider"


def _manifest():
    raw = MANIFEST.read_bytes()
    need(sha(raw) == MANIFEST_SHA256, "PAINT_MANIFEST_PIN")
    return json.loads(raw)


def _source_bytes(raw, manifest):
    need(sha(raw) == manifest["source"]["sha256"], "PAINT_SOURCE_PIN")
    for span in manifest["ast"]["anchors"].values():
        start, end = span["byteStart"], span["byteEnd"]
        need(0 <= start < end <= len(raw) and sha(raw[start:end]) == span["sha256"]
             and raw.count(b"\n", 0, start) + 1 == span["lineStart"]
             and raw.count(b"\n", 0, end) + 1 == span["lineEnd"], "PAINT_SOURCE_ANCHOR")


def _git(repo, *args):
    env = {**os.environ, "GIT_NO_REPLACE_OBJECTS": "1", "GIT_NO_LAZY_FETCH": "1", "GIT_OPTIONAL_LOCKS": "0",
           "GIT_TERMINAL_PROMPT": "0"}
    try:
        return subprocess.run(["git", "--no-replace-objects", "-C", str(repo), *args], check=True,
                              capture_output=True, timeout=8, env=env).stdout
    except (OSError, subprocess.SubprocessError) as error:
        raise ValueError("PAINT_GIT_UNAVAILABLE") from error


def _verify_header(header, sdk):
    first, last = sdk["lines"]
    raw = header.read_bytes()
    lines = raw.splitlines(keepends=True)
    need(sha(raw) == sdk["sha256"], "PAINT_SDK_HEADER_PIN")
    need(1 <= first <= last <= len(lines) and sha(b"".join(lines[first - 1:last])) == sdk["spanSHA256"],
         "PAINT_SDK_HEADER_SPAN")


def _live(manifest):
    source, sdk = manifest["source"], manifest["sdk"]
    parent = Path(os.environ.get("SBS_REPO_ROOT", ROOT.parent))
    repo = Path(os.environ.get("SBS_PAINT_REPO", parent / source["repo"]))
    sdk_root = Path(os.environ.get("SBS_PAINT_SDK", Path("/Library/Developer/CommandLineTools/SDKs") / sdk["rootName"]))
    need(repo.is_absolute() and sdk_root.is_absolute(), "PAINT_LOCATION_NOT_ABSOLUTE")
    revision, path, blob = (source[key] for key in ("revision", "file", "blob"))
    need(_git(repo, "rev-parse", "--verify", revision + "^{commit}").strip() == revision.encode(), "PAINT_GIT_REVISION")
    expected = f"100644 blob {blob}\t{path}\0".encode()
    need(_git(repo, "ls-tree", "-z", "--full-tree", revision, "--", path) == expected, "PAINT_GIT_BLOB")
    _source_bytes(_git(repo, "cat-file", "blob", blob), manifest)
    try:
        _verify_header(sdk_root / sdk["header"], sdk)
    except OSError as error:
        raise ValueError("PAINT_SDK_HEADER_UNAVAILABLE") from error


def _scenario(spec, manifest):
    prefix = spec["prefix"]
    anchors = manifest["ast"]["anchors"]
    journal = [{"anchor": name, "at": anchors[name]} for name in prefix]
    effects, grants = [], {}
    identity = {"owner": OWNER, "actor": OWNER, "resource": "ink", "version": manifest["source"]["sha256"],
                "ticket": spec["id"]}
    ownership = spec["ownership"]

    if ownership != "no-debt":
        effects.append({**identity, "op": "create", "at": prefix.index("malloc")})
    if ownership == "local-free":
        effects.append({**identity, "op": "fulfil", "at": prefix.index("local_free")})
    if ownership == "transfer":
        transfer = {**identity, "op": "transfer", "to": PROVIDER}
        grant = "sdk-nonnull:" + spec["id"]
        grants[grant] = {"subject": transfer, "verdict": "allow"}
        effects.append({**transfer, "evidence": grant, "at": prefix.index("provider_guard")})

    if ownership == "unknown":
        result = {"sourceOutcome": "unknown", "afterPrefix": {"phase": "provider-contract-open"}, "journal": journal,
                  "outcome": {"kind": "unknown", "reason": manifest["unknown"]["providerNull"]}}
    else:
        effects.append({**identity, "op": "close", "resource": "", "at": len(journal)})
        result = {"sourceOutcome": "normal-live", "afterPrefix": {"phase": "after-return"}, "journal": journal,
                  "outcome": {"kind": "return", "imageNonNull": spec["imageNonNull"]}}
    return result, effects, grants


def build(*, live=False):
    """Return source, exact effect rows, transfer grants, and the same evidence in either mode."""
    need(type(live) is bool, "PAINT_MODE")
    manifest = _manifest()
    if live:
        _live(manifest)
    evidence = {**manifest, "manifestSHA256": MANIFEST_SHA256}
    scenarios, grants, actions = {}, {}, []
    for spec in manifest["paths"]:
        name = spec["id"]
        result, events, permits = _scenario(spec, manifest)
        scenarios[name] = (result, events)
        grants.update(permits)
        actions.append({"id": name, "params": {}, "choices": {"declaredConditions": spec["conditions"]}})

    def step(state, action):
        if state["phase"] == "entry":
            return scenarios[action["id"]][0]
        return {"sourceOutcome": "unknown", "afterPrefix": state, "journal": [],
                "outcome": {"kind": "unknown", "reason": manifest["unknown"]["beyondCut"]}}

    source = Relation(digest(evidence), {"phase": "entry"}, actions, step,
                      environment=manifest["scope"]["environment"]).snapshot()
    effects = {(row["stateId"], row["actionId"]): scenarios[row["actionId"]][1] if row["stateId"] == "state_0" else []
               for row in source["rows"]}
    return source, effects, grants, evidence


def _walk(node):
    yield node
    for child in node.get("inner", []):
        yield from _walk(child)


def _documents(raw):
    decoder = json.JSONDecoder()
    remaining = raw.decode("utf-8")
    while (text := remaining.lstrip()):
        value, end = decoder.raw_decode(text)
        yield value
        remaining = text[end:]


def _find(nodes, **fields):
    matches = [node for node in nodes if all(node.get(key) == value for key, value in fields.items())]
    need(len(matches) == 1, "PAINT_AST_NODE")
    return matches[0]


def _body(node):
    return _find(node.get("inner", []), kind="CompoundStmt")


def _shape(node, kinds):
    children = node.get("inner", [])
    need([child["kind"] for child in children] == kinds.split(), "PAINT_AST_SHAPE")
    return children


def _offset(node, side):
    point = node.get("range", {}).get(side, {})
    point = point.get("expansionLoc", point)
    return point.get("offset", -1) + (point.get("tokLen", 0) if side == "end" else 0)


def _refs(node):
    return [child["referencedDecl"] for child in _walk(node) if child.get("kind") == "DeclRefExpr"]


def _calls(node, function):
    callee = node["inner"][0]
    refs = _refs(callee)
    need(node["kind"] == "CallExpr" and len(refs) == 1 and refs[0].get("kind") == "FunctionDecl"
         and refs[0].get("name") == function, "PAINT_AST_CALLEE")


def _bound(node, declaration):
    need(any(use["id"] == declaration["id"] and use.get("name") == declaration["name"] for use in _refs(node)),
         "PAINT_AST_DECLARATION")


def _check_local_ast(roots, anchors):
    separate = roots["separate_image"]
    top = _shape(_body(separate), "DeclStmt DeclStmt DeclStmt IfStmt CallExpr CallExpr ReturnStmt")
    guard, outer = _shape(top[3], "ImplicitCastExpr CompoundStmt")
    stride_stmt, ink_stmt, convert_if, free = _shape(outer, "DeclStmt DeclStmt IfStmt CallExpr")
    guard_convert, converted = _shape(convert_if, "BinaryOperator CompoundStmt")
    icc_stmt, space_stmt, provider_stmt, provider_if, release_data, _, _ = _shape(
        converted, "DeclStmt DeclStmt DeclStmt IfStmt CallExpr CallExpr CallExpr")
    guard_provider, present = _shape(provider_if, "ImplicitCastExpr CompoundStmt")
    assign_image, clear = _shape(present, "BinaryOperator BinaryOperator")
    anchored = {"conversion_guard": guard, "convert_guard": guard_convert, "provider_guard": guard_provider,
                "release_provider_ref": release_data, "clear_local_pointer": clear, "local_free": free, "return": top[6],
                "icc": _shape(icc_stmt, "VarDecl")[0], "space": _shape(space_stmt, "VarDecl")[0]}
    need(all(anchors[name] is node for name, node in anchored.items()) and guard_convert["opcode"] == "&&"
         and assign_image["opcode"] == clear["opcode"] == "=", "PAINT_AST_ORDER")
    for name, owner in (("malloc", ink_stmt), ("convert", guard_convert), ("provider", provider_stmt), ("image", assign_image)):
        need(any(node is anchors[name] for node in _walk(owner)), "PAINT_AST_CONTAINMENT")
    for name, function in {"malloc": "malloc", "convert": "ColorSyncTransformConvert", "provider": "CGDataProviderCreateWithData",
                           "image": "CGImageCreate", "release_provider_ref": "release", "local_free": "free",
                           "callback_free": "free", "caller_receive": "separate_image", "caller_release_image": "release",
                           "release_cfref": "CFRelease"}.items():
        _calls(anchors[name], function)

    ink = _shape(ink_stmt, "VarDecl")[0]
    data = _shape(provider_stmt, "VarDecl")[0]
    stride = _shape(stride_stmt, "VarDecl")[0]
    conversion = _shape(top[1], "VarDecl")[0]
    result = _shape(top[2], "VarDecl")[0]
    _bound(anchors["malloc"], stride)
    _bound(guard, conversion)
    _bound(anchors["convert"], conversion)
    for node in (guard_convert["inner"][0], anchors["convert"], anchors["provider"], clear["inner"][0], free):
        _bound(node, ink)
    for node in (guard_provider, anchors["image"], release_data):
        _bound(node, data)
    _bound(assign_image["inner"][0], result)
    _bound(top[6], result)
    need(any(ref.get("name") == "release_pixels" and ref.get("kind") == "FunctionDecl"
             for ref in _refs(anchors["provider"])) and not _refs(clear["inner"][1]), "PAINT_AST_TRANSFER_OPERANDS")

    callback = roots["release_pixels"]
    _, _, callback_free = _shape(_body(callback), "CStyleCastExpr CStyleCastExpr CallExpr")
    need(callback_free is anchors["callback_free"], "PAINT_AST_CALLBACK")
    _bound(callback_free, _find(callback["inner"], kind="ParmVarDecl", name="data"))

    caller = roots["paint_color_tiff"]
    tagged = _find(_walk(caller), kind="VarDecl", name="tagged")
    need(any(node is anchors["caller_receive"] for node in _walk(tagged))
         and _offset(anchors["caller_release_image"], "begin") > _offset(tagged, "end"), "PAINT_AST_CALLER")
    _bound(anchors["caller_release_image"], tagged)

    release = roots["release"]
    release_if, = _shape(_body(release), "IfStmt")
    nonnull, cf = _shape(release_if, "ImplicitCastExpr CallExpr")
    need(nonnull is anchors["release_nonnull_guard"] and cf is anchors["release_cfref"], "PAINT_AST_RELEASE")
    param = _find(release["inner"], kind="ParmVarDecl", name="object")
    _bound(nonnull, param)
    _bound(cf, param)


def review_ast(directory):
    """Recheck the pinned archived dumps and their source ranges without invoking Clang."""
    manifest = _manifest()
    directory = Path(directory)
    _source_bytes((directory / "macos.c").read_bytes(), manifest)
    roots = {}
    for name, entry in manifest["ast"]["archives"].items():
        raw = (directory / entry["file"]).read_bytes()
        need(sha(raw) == entry["sha256"], "PAINT_AST_CAPTURE_PIN")
        roots[name] = _find((node for node in _documents(raw) if any(
            child.get("kind") == "CompoundStmt" for child in node.get("inner", []))), kind="FunctionDecl", name=name)
    anchors = {}
    for name, entry in manifest["ast"]["anchors"].items():
        anchors[name] = _find((node for node in _walk(roots[entry["function"]])
                              if (_offset(node, "begin"), _offset(node, "end")) == (entry["byteStart"], entry["byteEnd"])),
                             kind=entry["kind"])
    _check_local_ast(roots, anchors)
    return {"archives": len(roots), "anchors": len(anchors), "sourceSHA": manifest["source"]["sha256"],
            "authority": "RECORDED_AST_SHAPE_ONLY"}
