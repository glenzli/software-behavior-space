"""Compile-only extension of Stage15's guarded integer table AST checker.

No application import, exec, eval, bytecode generation, or original function
invocation. Loading the independently pinned checker module is the only import
from the repository; its AST template and inspection functions are reused.
"""
import ast
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
OLD = ROOT / "experiments/compile/python/frontend.py"
OLD_SHA = "5f459b2c20337cb51826d0747824f2bd3c305874fbe6f3692b747ffa9b983c60"
VERSION = "3.14.2"
EXPECTED_PARSER = {
    "implementation": "cpython", "version": VERSION, "cacheTag": "cpython-314",
    "fullVersion": "3.14.2 (v3.14.2:df793163d58, Dec  5 2025, 12:18:06) [Clang 16.0.0 (clang-1600.0.26.6)]",
    "astModuleSHA": "5ea9a796353544bea0d706153516f04ef3d92be305d15a73238403837d77e34c",
    "executableSHA": "4fce274f0e60574ada0b53f17bceb49bbd804125ddae972c7674b8eb13d9e49d",
    "optimize": 0, "parseMode": "exec", "featureVersion": [3, 14], "typeComments": False,
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load_checker():
    if sha(OLD.read_bytes()) != OLD_SHA:
        raise RuntimeError("PYQUAL_OLD_FRONTEND_DRIFT")
    spec = importlib.util.spec_from_file_location("_sbs_stage15_pinned", OLD)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def inspect(request):
    source = request["source"]
    raw = source.encode("utf-8")
    if len(raw) > 262144 or sha(raw) != request["sourceSHA"]:
        raise ValueError("PYQUAL_SOURCE_BYTES")
    version = ".".join(str(x) for x in sys.version_info[:3])
    parser = {"implementation": sys.implementation.name, "version": version,
              "cacheTag": sys.implementation.cache_tag, "fullVersion": sys.version,
              "astModuleSHA": sha(Path(ast.__file__).read_bytes()),
              "executableSHA": sha(Path(sys.executable).read_bytes()),
              "optimize": sys.flags.optimize, "parseMode": "exec",
              "featureVersion": [3, 14], "typeComments": False}
    base = {"python": version, "frontendSHA": OLD_SHA, "parserConfig": parser,
            "execution": "AST_ONLY_NO_APPLICATION_EXECUTION",
            "sourceRoster": {"completeness": "OPEN_NO_SEMANTIC_ROSTER", "branches": [],
                             "syntaxSites": [], "syntaxTruncated": False}}
    if parser != EXPECTED_PARSER:
        return {**base, "ok": False, "reason": "python-semantic-configuration-unqualified",
                "anchors": {}, "analysis": None}
    if raw.startswith(b"\xef\xbb\xbf") or b"\r" in raw.replace(b"\r\n", b""):
        return {**base, "ok": False, "reason": "source-newline-or-encoding-outside-anchor-subset",
                "anchors": {}, "analysis": None}
    entry = request["entry"]
    if entry in {"int", "ValueError", "bool", "__proto__", "prototype", "constructor"}:
        # The original template assumes an unshadowed error builtin; a function
        # itself named ValueError would invalidate that binding when installed.
        return {**base, "ok": False, "reason": "sensitive-entry-builtin-binding",
                "anchors": {}, "analysis": None}
    try:
        module = ast.parse(source, filename="declared-source.py", mode="exec",
                           feature_version=(3, 14), type_comments=False, optimize=0)
    except (SyntaxError, RecursionError):
        return {**base, "ok": False, "reason": "python-source-parse-error",
                "anchors": {}, "analysis": None}
    starts = [0]
    for i, b in enumerate(raw):
        if b == 10:
            starts.append(i + 1)

    def span(node):
        s = starts[node.lineno - 1] + node.col_offset
        e = starts[node.end_lineno - 1] + node.end_col_offset
        if not (0 <= s < e <= len(raw)):
            raise ValueError("PYQUAL_INVALID_SOURCE_SPAN")
        text = raw[s:e].decode("utf-8")
        if ast.get_source_segment(source, node) != text:
            raise ValueError("PYQUAL_AST_SPAN_DISAGREEMENT")
        return {"start": s, "end": e, "startLine": node.lineno,
                "endLine": node.end_lineno, "sha256": sha(raw[s:e])}

    nodes = [n for n in module.body if isinstance(n, ast.FunctionDef) and n.name == entry]
    if len(nodes) != 1:
        return {**base, "ok": False, "reason": "unbound-or-ambiguous-ordinary-function",
                "anchors": {}, "analysis": None}
    node = nodes[0]
    checker = load_checker()
    analysis = checker.analysis(node)
    try:
        result = checker.template(node, module)
    except checker.OutsideSubset as exc:
        # Inventory only the syntactic candidates. Unsupported control remains
        # OPEN; an AST walk is not a complete semantic CFG or reachability proof.
        control_types = (ast.If, ast.IfExp, ast.Return, ast.Raise, ast.Try,
                         ast.Match, ast.For, ast.While, ast.With, ast.AsyncWith,
                         ast.Call, ast.Yield, ast.Await, ast.Break, ast.Continue)
        sites = sorted((n for n in ast.walk(node) if isinstance(n, control_types)),
                       key=lambda n: (n.lineno, n.col_offset, n.end_lineno, n.end_col_offset, type(n).__name__))
        unknown_anchors = {"entry": span(node)}
        syntax = []
        for i, n in enumerate(sites[:64]):
            name = f"syntax{i}"
            unknown_anchors[name] = span(n)
            syntax.append({"nodeKind": type(n).__name__, "anchor": name,
                           "status": "OPEN_UNQUALIFIED_SYNTAX_ONLY"})
        return {**base, "ok": False, "reason": str(exc),
                "anchors": unknown_anchors, "analysis": analysis,
                "sourceRoster": {"completeness": "OPEN_NO_SEMANTIC_ROSTER",
                                 "branches": [], "syntaxSites": syntax,
                                 "syntaxTruncated": len(sites) > len(syntax)}}
    assignment, guard, returned = node.body
    raised = guard.body[0]
    # All shapes below are already qualified by the pinned old AST template.
    anchors = {
        "entry": span(node),
        "parameter": span(node.args.args[0]),
        "tableAssignment": span(assignment),
        "tableLiteral": span(assignment.value),
        "guard": span(guard.test),
        "raise": span(raised),
        "errorConstruct": span(raised.exc),
        "errorMessage": span(raised.exc.args[0]),
        "return": span(returned),
        "lookup": span(returned.value),
    }
    for i, (k, v) in enumerate(zip(assignment.value.keys, assignment.value.values, strict=True)):
        anchors[f"key{i}"] = span(k)
        anchors[f"value{i}"] = span(v)
    # The pinned AST template has independently established the complete
    # three-statement function body and exactly one If with no else; true raises,
    # false falls through to the single return. This is the trusted source roster,
    # not a description supplied by a relation candidate.
    if (sum(isinstance(n, ast.If) for n in ast.walk(node)),
        sum(isinstance(n, ast.Raise) for n in ast.walk(node)),
        sum(isinstance(n, ast.Return) for n in ast.walk(node))) != (1, 1, 1):
        raise ValueError("PYQUAL_UNEXPECTED_CONTROL_ROSTER")
    roster = {"completeness": "EXACT_CONDITIONAL_AST_TEMPLATE_ROSTER",
              "branches": [
                  {"id": "not-member", "test": "guard", "when": True,
                   "exitAnchor": "raise", "exitKind": "RAISE_TO_CALLER",
                   "events": ["parameter", "tableAssignment", "guard", "errorConstruct", "raise"]},
                  {"id": "member", "test": "guard", "when": False,
                   "exitAnchor": "return", "exitKind": "RETURN_TO_CALLER",
                   "events": ["parameter", "tableAssignment", "guard", "lookup", "return"]}
              ], "syntaxSites": [], "syntaxTruncated": False}
    return {**base, "ok": True, "anchors": anchors, "sourceRoster": roster,
            "analysis": {**analysis, "table": result["table"], "rejection": result["rejection"]},
            "parameter": result["argument"], "ir": result["ir"]}


if __name__ == "__main__":
    # Exactly one compile-only operation. Do not accept an operation field.
    request = json.loads(sys.stdin.buffer.read(524288 + 1))
    if type(request) is not dict or set(request) != {"source", "sourceSHA", "entry"}:
        raise ValueError("PYQUAL_COMPILE_ONLY_REQUEST")
    print(json.dumps(inspect(request), sort_keys=True, separators=(",", ":"),
                     ensure_ascii=True, allow_nan=False))
