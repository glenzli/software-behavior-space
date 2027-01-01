"""Independent raw AST shape proof for selected _orientation only.

The application module and function are never imported, compiled to bytecode,
evaluated or invoked. All checks concern syntax and source bytes. The widened
ideal integer/exception semantics remain an explicit separate contract.
"""
import ast
import hashlib
import json
from pathlib import Path
import sys

SHA = "19cfee436df2a68f8acf497e06f0a4ef5c43dc02ed84ab346c9505a0386d3ed4"


def sha(b):
    return hashlib.sha256(b).hexdigest()


def need(ok, why):
    if not ok:
        raise ValueError("SAFEINT_" + why)


def inspect(req):
    need(type(req) is dict and set(req) == {"source", "parserConfig"}, "REQUEST")
    raw = req["source"].encode("utf-8")
    need(sha(raw) == SHA, "SOURCE_DRIFT")
    parser = {"implementation": sys.implementation.name,
              "version": ".".join(map(str, sys.version_info[:3])),
              "cacheTag": sys.implementation.cache_tag, "fullVersion": sys.version,
              "astModuleSHA": sha(Path(ast.__file__).read_bytes()),
              "executableSHA": sha(Path(sys.executable).read_bytes()),
              "optimize": sys.flags.optimize, "parseMode": "exec",
              "featureVersion": [3, 14], "typeComments": False}
    need(parser == req["parserConfig"] and parser["version"] == "3.14.2" and
         parser["implementation"] == "cpython", "PARSER_CONFIG")
    text = raw.decode("utf-8")
    mod = ast.parse(text, filename="declared-source.py", mode="exec",
                    feature_version=(3, 14), type_comments=False, optimize=0)
    roots = [n for n in mod.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name == "_orientation"]
    need(len(roots) == 1 and type(roots[0]) is ast.FunctionDef, "FUNCTION_BINDING")
    f = roots[0]
    args = f.args
    need(not f.decorator_list and not f.type_params and f.type_comment is None and
         len(args.args) == 1 and not args.posonlyargs and not args.kwonlyargs and
         args.vararg is None and args.kwarg is None and not args.defaults and not args.kw_defaults and
         type(f.returns) is ast.Name and f.returns.id == "int" and len(f.body) == 3,
         "ORDINARY_FUNCTION")
    p = args.args[0]
    need(type(p) is ast.arg and type(p.annotation) is ast.Name and p.annotation.id == "int" and
         p.type_comment is None and p.arg == "libraw_orientation", "PARAMETER")
    assign, branch, ret = f.body
    need(type(assign) is ast.Assign and assign.type_comment is None and len(assign.targets) == 1 and
         type(assign.targets[0]) is ast.Name and type(assign.targets[0].ctx) is ast.Store and
         assign.targets[0].id == "mapping" and type(assign.value) is ast.Dict, "LITERAL_TABLE")
    table = assign.value
    pairs = []
    need(len(table.keys) == len(table.values) == 4, "TABLE_SIZE")
    for k, v in zip(table.keys, table.values, strict=True):
        need(type(k) is ast.Constant and type(k.value) is int and type(v) is ast.Constant and
             type(v.value) is int and max(abs(k.value), abs(v.value)) <= (2**53-1), "EXACT_INT_LITERALS")
        pairs.append({"input": k.value, "output": v.value})
    need(len({x["input"] for x in pairs}) == len(pairs), "DUPLICATE_KEY")
    need(type(branch) is ast.If and not branch.orelse and len(branch.body) == 1 and
         type(branch.test) is ast.Compare and len(branch.test.ops) == 1 and
         type(branch.test.ops[0]) is ast.NotIn and len(branch.test.comparators) == 1,
         "COMPLETE_GUARD")
    pred = branch.test
    def name(n, wanted):
        return type(n) is ast.Name and type(n.ctx) is ast.Load and n.id == wanted
    need(name(pred.left, p.arg) and name(pred.comparators[0], "mapping"), "MEMBERSHIP_BINDINGS")
    raised = branch.body[0]
    need(type(raised) is ast.Raise and raised.cause is None and type(raised.exc) is ast.Call and
         name(raised.exc.func, "ValueError") and len(raised.exc.args) == 1 and not raised.exc.keywords,
         "STANDARD_EXCEPTION_CONSTRUCTOR")
    message = raised.exc.args[0]
    need(type(message) is ast.JoinedStr and len(message.values) == 2 and type(message.values[0]) is ast.Constant and
         type(message.values[0].value) is str and type(message.values[1]) is ast.FormattedValue and
         message.values[1].conversion == -1 and message.values[1].format_spec is None and
         name(message.values[1].value, p.arg), "EXACT_DEFAULT_DECIMAL_MESSAGE")
    need(type(ret) is ast.Return and type(ret.value) is ast.Subscript and type(ret.value.ctx) is ast.Load and
         name(ret.value.value, "mapping") and name(ret.value.slice, p.arg), "RETURN_LOOKUP")
    need((sum(type(n) is ast.If for n in ast.walk(f)), sum(type(n) is ast.Raise for n in ast.walk(f)),
          sum(type(n) is ast.Return for n in ast.walk(f)), sum(type(n) is ast.Call for n in ast.walk(f))) == (1, 1, 1, 1),
         "CONTROL_AND_CALL_ROSTER")
    starts = [0] + [i+1 for i,b in enumerate(raw) if b == 10]
    def span(n):
        s = starts[n.lineno-1] + n.col_offset
        e = starts[n.end_lineno-1] + n.end_col_offset
        need(0 <= s < e <= len(raw) and raw[s:e].decode("utf-8") == ast.get_source_segment(text,n), "SOURCE_ANCHOR")
        return {"start":s,"end":e,"startLine":n.lineno,"endLine":n.end_lineno,"sha256":sha(raw[s:e])}
    anchors = {"entry":span(f), "parameter":span(p), "tableAssignment":span(assign), "tableLiteral":span(table),
               "guard":span(pred), "raise":span(raised), "errorConstruct":span(raised.exc), "errorMessage":span(message),
               "return":span(ret), "lookup":span(ret.value)}
    for i,(k,v) in enumerate(zip(table.keys,table.values,strict=True)):
        anchors[f"key{i}"]=span(k)
        anchors[f"value{i}"]=span(v)
    return {"status":"QUALIFIED_ABSTRACT_GUARDED_INT_TABLE_AST_GRAMMAR", "sourceSHA":SHA,"parserConfig":parser,
            "parameter":p.arg,"tableBinding":"mapping","table":pairs,"messagePrefix":message.values[0].value,
            "anchors":anchors,"annotationSpans":{"parameter":span(p.annotation),"return":span(f.returns)},
            "branches":[{"id":"not-member","guardValue":True,"exitKind":"RAISE_TO_CALLER",
                         "events":["parameter","tableAssignment","guard","errorConstruct","raise"]},
                        {"id":"member","guardValue":False,"exitKind":"RETURN_TO_CALLER",
                         "events":["parameter","tableAssignment","guard","lookup","return"]}],
            "grammar":"ordinary local integer literal dict, direct exact-int not-in, standard ValueError default int decimal f-string and RAISE, or direct table lookup RETURN",
            "moduleExecution":"NONE_AST_ONLY_NO_APPLICATION_EXECUTION_OR_BYTECODE"}


if __name__ == "__main__":
    print(json.dumps(inspect(json.loads(sys.stdin.buffer.read(524289))), sort_keys=True, separators=(",",":"), ensure_ascii=True))
