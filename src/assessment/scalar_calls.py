"""Finite conditional ordinary scalar source intake, using the existing roster.

This separate contract does not register arbitrary source as an old provider.
Only immutable source snapshots are parsed; no source function is executed.
"""
from pathlib import Path
import json
import re
import subprocess
from ..feedback.runtime import ROOT, canonical, digest, files, sha
from ..obligation.machine import need
from scripts.evaluate import unique
from . import roster, current_batch

QUAL_REQUEST = 'sbs.scalar-call-request/1'
QUAL = 'sbs.scalar-call-qualification/1'
REQUEST = 'sbs.scalar-assessment-request/1'
PROOF = 'sbs.scalar-assessment-proof/1'
REPORT = 'sbs.scalar-assessment-report/1'
PROVIDER = 'ORDINARY_SCALAR_AST_CALL'
# Fixed local dispatch only; not a provider/registry extension. Old contracts
# retain their original formats, tool vectors and report scope.
QUALIFIERS = {
    'Python': {'contract': 'ISOLATED_PYTHON_EXACT_BUILTIN_SAFE_SCALARS_V1',
               'suffix': '.py', 'format': QUAL, 'extraTools': ()},
    'TypeScript': {'contract': 'ISOLATED_ES2022_PRIMITIVE_SAFE_SCALARS_V1',
                   'suffix': '.ts', 'format': QUAL, 'extraTools': ()},
    'C++': {'contract': 'ISOLATED_CPP20_CANONICAL_I32_BOOL_V1',
            'suffix': '.cpp', 'format': 'sbs.cpp-scalar-qualification/1',
            'extraTools': ('src/scalar_qualification/cpp_frontend.mjs',
                           'src/scalar_qualification/reached_i32.mjs'),
            'callerAuthority': 'CONDITIONAL_EXACT_CANONICAL_CXX_TYPES_ONLY',
            'sourceEvidenceRequired': 'PINNED_CLANG_TYPED_SOURCE_AST'},
    'Rust': {'contract': 'ISOLATED_RUST2024_CLOSED_I32_BOOL_V1',
             'suffix': '.rs', 'format': 'sbs.rust-scalar-qualification/1',
             'extraTools': ('src/scalar_qualification/rust_frontend.mjs',
                            'src/scalar_qualification/rust_toolchain_pin.json',
                            'src/scalar_qualification/reached_i32.mjs'),
             'callerAuthority': 'CONDITIONAL_EXACT_RUST_I32_BOOL_CLOSED_GRAMMAR_AND_COMPILER_ACCEPTANCE',
             'sourceEvidenceRequired': 'CLOSED_RUST_PRIMITIVE_GRAMMAR_AND_REAL_STABLE_RUSTC_ACCEPTANCE'},
}
CONTRACTS = {lang: spec['contract'] for lang, spec in QUALIFIERS.items()}
WIDTH_RULE = 'ALL_REACHED_SOURCE_EXPRESSION_INTEGERS_I32_V1'
LIMIT = 2_097_152
PROOF_LIMIT = 4_194_304
SAFE = 9007199254740991
CORE = {
    'src/compile/ir.mjs': '88579aa37087e1ddd178ef6465496ffebe90e9cfb517ac8fd57b8c456d7624b6',
    'src/transfer/challenge.mjs': '106f3ec7da43b766a65e3ff928ec9668c5abbb781c5648454cc2914920229719',
    'src/assessment/roster.py': '0a3ff5383fbb534ca5e8ab3eeca749c36102b1393b908b59f72385cdf36300db',
    'src/assessment/current_batch.py': '54fd0996aef66e274c0150a165976664fe5a534c22e94b1d779e313112fef5a8',
    'src/assessment/__init__.py': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    'src/feedback/runtime.py': '6ebf85f70c3b16df2cd40b2a7059ba7c05a412b85ea19e7a4a03efc00a9a4d27',
    'src/feedback/monitor.py': 'ac763722f4f174e20f053c9e573d0e6dbc7b97c082aef0e62c1df82bfabc1ff4',
    'src/feedback/__init__.py': '059215aa1c61d232425e9ccd4b34b5640a523320d45d04cccf49a6d67b1db5f1',
    'src/obligation/machine.py': '509cb547ca5281ca3bda3315533ccd0f3929f9365d9c0ca85541ab1092a855e8',
    'src/obligation/__init__.py': 'b036ab0626eb719c1fcf3da342bfe59a5ef1aca7779c399f103d74f7f95ca1d8',
    'scripts/evaluate.py': 'aae729bb933b4723fb1a361092d8c99d68798624869c17a640fe7d630cbd0727',
    # Existing runtime imports these fixed files; no graph operation is called.
    'experiments/observation-certificates/python-vertical-slice/theory/SHA256SUMS': '6afa7934b6605b31c57475669bf39153e47744c1aa57ebc684dee7bfaa6df0a5',
    'experiments/observation-certificates/python-vertical-slice/theory/pins.py': '2e077edcbf8d9f2302e3fd37b42ab627edd121bad3a90d115836135722be3372',
    'experiments/observation-certificates/python-vertical-slice/theory/registry.py': 'a01f0362c9982648b9cdef99b13090606eab0af6f7d42c87f8ebb2404cdde741',
}
NATIVE = 'src/scalar_qualification/compile.mjs'
NATIVE_TOOLS = (NATIVE, 'src/scalar_qualification/python_frontend.py',
                'src/scalar_qualification/typescript_frontend.mjs',
                'src/compile/ir.mjs', 'src/transfer/challenge.mjs')


def qualifier(q):
    return QUALIFIERS[q['source']['language']]


def native_tools(q=None):
    return NATIVE_TOOLS + (qualifier(q)['extraTools'] if q is not None else ())


def tools(q=None):
    need(files(*CORE) == CORE, 'SCALAR_CORE_DRIFT')
    return {**CORE, **files(*native_tools(q), 'src/assessment/scalar_calls.py')}


def exact_keys(value, keys):
    return type(value) is dict and set(value) == set(keys)


def valid_name(value):
    return type(value) is str and re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]{0,63}', value) is not None and value not in ('__proto__', 'prototype', 'constructor')


def read_bytes(path, limit):
    p = Path(path)
    need(p.is_file() and not p.is_symlink() and p.stat().st_size <= limit, 'SCALAR_FILE_LIMIT')
    with p.open('rb') as f:
        result = f.read(limit + 1)
    need(0 < len(result) <= limit, 'SCALAR_FILE_LIMIT')
    return result


def decode(raw):
    def reject(_):
        raise ValueError('SCALAR_NON_INTEGER_ENCODING')

    def integer(value):
        need(value != '-0' and len(value) <= 17, 'SCALAR_NON_INTEGER_ENCODING')
        return int(value)
    return json.loads(raw.decode('utf-8'), object_pairs_hook=unique,
                      parse_float=reject, parse_constant=reject, parse_int=integer)


def load(path, limit):
    raw = read_bytes(path, limit)
    return raw, decode(raw)


def root_binding(workspace):
    need(type(workspace) is str and bool(workspace.strip()), 'SCALAR_WORKSPACE_REQUIRED')
    p = Path(workspace).expanduser().resolve(strict=True)
    need(p.is_dir(), 'SCALAR_WORKSPACE_REQUIRED')
    return p


def request_shape(q):
    need(exact_keys(q, ('format', 'source', 'entry', 'caller')) and q['format'] == QUAL_REQUEST and valid_name(q['entry']), 'SCALAR_REQUEST')
    s, c = q['source'], q['caller']
    need(exact_keys(s, ('language', 'file', 'sha256')) and type(s['language']) is str and s['language'] in CONTRACTS
         and type(s['sha256']) is str and re.fullmatch('[a-f0-9]{64}', s['sha256']) is not None
         and type(s['file']) is str and len(s['file']) <= 200 and re.fullmatch(r'[A-Za-z0-9_.@/-]+', s['file']) is not None
         and all(t and t not in ('.', '..') for t in s['file'].split('/'))
         and s['file'].endswith(QUALIFIERS[s['language']]['suffix']), 'SCALAR_SOURCE_ID')
    need(exact_keys(c, ('id', 'contract', 'params', 'returnType', 'points')) and type(c['id']) is str
         and re.fullmatch(r'[A-Za-z0-9_.:-]{1,96}', c['id']) is not None and c['contract'] == CONTRACTS[s['language']]
         and c['returnType'] in ('int', 'bool') and type(c['params']) is list and 1 <= len(c['params']) <= 4, 'SCALAR_CALLER')
    need(all(exact_keys(p, ('name', 'type')) and valid_name(p['name']) and p['type'] in ('int', 'bool') for p in c['params']), 'SCALAR_PARAM_TYPES')
    fields = {p['name']: p['type'] for p in c['params']}
    need(len(fields) == len(c['params']), 'SCALAR_PARAM_TYPES')
    # Preserve exact caller types before JSON is handed to Node. A Python bool
    # must never be accepted as int; float is not a declared scalar integer.
    def qualified(v, kind):
        return type(v) is bool if kind == 'bool' else type(v) is int and -SAFE <= v <= SAFE
    need(type(c['points']) is list and 1 <= len(c['points']) <= 64
         and all(exact_keys(p, fields) and all(qualified(p[k], t) for k, t in fields.items()) for p in c['points'])
         and len({canonical(p) for p in c['points']}) == len(c['points']), 'SCALAR_POINT_DOMAIN')
    return q


def snapshot(root, q):
    s = q['source']
    p = root
    for part in s['file'].split('/'):
        p = p / part
        need(not p.is_symlink(), 'SCALAR_SOURCE_PATH')
    need(p.resolve(strict=True).is_relative_to(root), 'SCALAR_SOURCE_PATH')
    raw = read_bytes(p, 8192)
    need(sha(raw) == s['sha256'], 'SCALAR_SOURCE_DRIFT')
    return raw


def compiler_argument(q, path):
    # A user-supplied path is data, not a program selection: the Node adapter
    # checks the exact known compiler byte hash and loads only that identity.
    if q['source']['language'] == 'Python':
        need(path is None, 'SCALAR_PARSER_ARGUMENT')
    need(path is None or type(path) is str and Path(path).is_absolute(), 'SCALAR_PARSER_ARGUMENT')
    return path


def cli_compiler(q, args):
    ts, source = args.typescript_parser, getattr(args, 'source_compiler', None)
    # Select the route argument only. The original request/proof readers still
    # own their validation and reject invalid requests before any native call.
    s = q.get('source') if type(q) is dict else None
    language = s.get('language') if type(s) is dict else None
    # Preserve the existing TypeScript-specific flag; never reinterpret it as
    # a different compiler. Path selection is not authority; native pins are.
    if language in ('Python', 'TypeScript'):
        need(source is None, 'SCALAR_PARSER_ARGUMENT')
        return ts  # Python's existing compiler_argument check still owns its rejection.
    if language in ('C++', 'Rust'):
        need(ts is None, 'SCALAR_PARSER_ARGUMENT')
        return source
    return ts if source is None else source  # malformed request is rejected by its owner


def native(q, raw, compiler_path, pins):
    try:
        text = raw.decode('utf-8')
    except UnicodeDecodeError:
        raise ValueError('SCALAR_SOURCE_UTF8') from None
    data = canonical({'request': q, 'source': text, 'compilerPath': compiler_path}).encode('utf-8')
    r = subprocess.run(['node', str(ROOT / NATIVE)], input=data, cwd=ROOT,
                       capture_output=True, check=False, timeout=15)
    need(r.returncode == 0 and 0 < len(r.stdout) <= LIMIT, 'SCALAR_NATIVE_QUALIFICATION_FAILED')
    result = decode(r.stdout)
    need(type(result) is dict and canonical(result).encode('utf-8') + b'\n' == r.stdout, 'SCALAR_NATIVE_QUALIFICATION_FORMAT')
    spec = qualifier(q)
    need(result['format'] == spec['format'] and canonical(result['request']) == canonical(q) and result['requestRef'] == digest(q)
         and result['tools'] == {f: pins[f] for f in native_tools(q)}
         and result['actualRuntime'] == 'UNKNOWN' and result['mayPromoteLive'] is False and result['actualProbeExecuted'] is False
         and result['seal'] == digest({k: v for k, v in result.items() if k != 'seal'}), 'SCALAR_NATIVE_QUALIFICATION_BINDING')
    if 'callerAuthority' in spec:
        ss = result['scope']
        need(ss['contract'] == spec['contract'] and ss['integerDomain'] == [-2147483648, 2147483647]
             and ss['widthRule'] == WIDTH_RULE and ss['callerAuthority'] == spec['callerAuthority'],
             'SCALAR_NATIVE_WIDTH_SCOPE')
    return result


def qualify(workspace, q, compiler_path=None):
    request_shape(q)
    root = root_binding(workspace); pins = tools(q); raw = snapshot(root, q)
    parser = compiler_argument(q, compiler_path)
    result = native(q, raw, parser, pins)
    need(root_binding(workspace) == root and snapshot(root, q) == raw and tools(q) == pins, 'SCALAR_SOURCE_OR_TOOL_DRIFT')
    return result


def assessment_request(request):
    need(exact_keys(request, ('format', 'qualificationRequest', 'requirements')) and request['format'] == REQUEST,
         'SCALAR_ASSESSMENT_REQUEST')
    q = request_shape(request['qualificationRequest'])
    reqs = request['requirements']
    need(type(reqs) is list and 1 <= len(reqs) <= 8, 'SCALAR_REQUIREMENT_COUNT')
    reqs = [roster.requirement(req) for req in reqs]
    need(len({digest(req) for req in reqs}) == len(reqs), 'SCALAR_DUPLICATE_REQUIREMENT')
    return q, reqs


def issue(workspace, request, qualification_path, compiler_path=None):
    q, reqs = assessment_request(request)
    request_ref = digest(request); root = root_binding(workspace); pins = tools(q); raw = snapshot(root, q)
    parser = compiler_argument(q, compiler_path)
    receipt_raw, supplied = load(qualification_path, LIMIT)
    need(type(supplied) is dict and supplied.get('format') == qualifier(q)['format'] and supplied.get('requestRef') == digest(q)
         and supplied.get('seal') == digest({k: v for k, v in supplied.items() if k != 'seal'}), 'SCALAR_RECEIPT_SCOPE')
    checked = native(q, raw, parser, pins)
    # Exact independent reconstruction against current bytes. Self-sealing is
    # never sufficient to admit the externally supplied roster.
    need(canonical(checked) == canonical(supplied), 'SCALAR_QUALIFICATION_REPLAY')
    rr = checked['roster']; rr_ref = digest(rr)
    need(rr['declaredPoints'] == q['caller']['points'] and rr['clock'] == roster.CLOCK
         and rr['policyFiltered'] is False and rr['composition'] == 'NOT_QUALIFIED'
         and rr['actualRuntime'] == 'UNKNOWN' and rr['mayPromoteLive'] is False
         and all(r['historicalEvidence'] is None for r in rr['rows']), 'SCALAR_ROSTER_SCOPE')
    results = []
    for req in reqs:
        result = roster.assess(req, rr)
        need(digest(rr) == rr_ref, 'SCALAR_ROSTER_MUTATION')
        results.append({'requirementRef': digest(req), 'result': result})
    scope = {**{k: checked[k] for k in ('sourceRef', 'scopeRef', 'semanticRef', 'qualificationRef', 'actorRef', 'actionRef')},
             'provider': PROVIDER, 'scopeKind': 'FINITE_ORDINARY_SCALAR_CALL_COMPLETION',
             'workspaceRef': digest({'canonicalWorkspace': str(root)}), 'sourceFile': q['source']['file'],
             'sourceSHA': q['source']['sha256'], 'sourceRequestRef': digest(q),
             'qualificationReceiptSHA': sha(receipt_raw), 'qualificationReceiptSeal': checked['seal'],
             'callerContract': q['caller']['contract'], 'parameterType': 'DECLARED_EXACT_INT_BOOL_VECTOR',
             'goal': roster.GOAL, 'clock': roster.CLOCK, 'observation': roster.OBS,
             'authorityScope': 'CONDITIONAL_ISOLATED_SOURCE_ONLY', 'actualRuntime': 'UNKNOWN', 'mayPromoteLive': False}
    # Explicit new bounded-integer contract; a required evidence kind is not
    # a claim that an OPEN point, or even the source, was qualified.
    spec = qualifier(q)
    if 'callerAuthority' in spec:
        scope.update({'sourceLanguage': q['source']['language'], 'sourceQualificationFormat': spec['format'],
                      'sourceEvidenceRequired': spec['sourceEvidenceRequired'],
                      'callerAuthority': checked['scope']['callerAuthority'],
                      'integerDomain': checked['scope']['integerDomain'], 'widthRule': checked['scope']['widthRule'],
                      'sourceSyntaxQualified': checked['frontendStatus'] == 'QUALIFIED_NARROW_SYNTAX'})
    need(root_binding(workspace) == root and snapshot(root, q) == raw and tools(q) == pins
         and read_bytes(qualification_path, LIMIT) == receipt_raw and digest(request) == request_ref, 'SCALAR_SOURCE_OR_TOOL_DRIFT')
    body = {'format': PROOF, 'request': request, 'requestRef': request_ref,
            'typedScope': scope, 'tools': pins, 'sourceQualification': checked,
            'qualifierCheck': {'checkedByIndependentReconstruction': True, 'seal': checked['seal']},
            'qualifiedRoster': rr, 'qualifiedRosterRef': rr_ref, 'requirements': results,
            'qualificationRechecksInThisIssue': 1, 'rosterIngestsInThisIssue': 1,
            'independentMonitorEvaluations': len(reqs), 'crossTransactionReuse': False,
            'actualRuntime': 'UNKNOWN', 'mayPromoteLive': False, 'actualProbeExecuted': False}
    return current_batch.bounded_proof({**body, 'seal': digest(body)})


def summary(proof, replayed=False):
    # Exact existing report field producer; this scope has separate format and
    # an explicit replay flag, not the old language/provider display profile.
    return {**current_batch.summary(proof), 'format': REPORT, 'currentReplayChecked': replayed}


def check(workspace, request, qualification_path, proof, compiler_path=None):
    need(type(proof) is dict and proof.get('format') == PROOF and canonical(proof.get('request')) == canonical(request)
         and proof.get('seal') == digest({k: v for k, v in proof.items() if k != 'seal'}), 'SCALAR_PROOF_SCOPE')
    fresh = issue(workspace, request, qualification_path, compiler_path)
    need(canonical(fresh) == canonical(proof), 'SCALAR_PROOF_REPLAY')
    return summary(fresh, replayed=True)


def dispatch(args):
    if args.scalar_operation == 'qualify':
        _, q = load(args.source_request, 32768)
        return qualify(args.workspace, q, cli_compiler(q, args))
    _, request = load(args.request, 32768)
    q = request.get('qualificationRequest') if type(request) is dict else None
    parser = cli_compiler(q, args)
    if args.scalar_operation == 'assess':
        proof = issue(args.workspace, request, args.qualification, parser)
        return proof if args.proof else summary(proof)
    _, proof = load(args.proof, PROOF_LIMIT)
    return check(args.workspace, request, args.qualification, proof, parser)
