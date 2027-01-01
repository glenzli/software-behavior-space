"""Fixed disposable Python source / certified pre-entry domain experiment.
Uses the extant independent raw source owner and native completion monitor.
No application execution, public assessment-proof issuance or runtime gate.
"""
from collections import Counter
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import json
import re
import sys

if not __debug__ or len(sys.argv) != 1:
    raise ValueError('ORIENTATION_FIXED_ENTRY')
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
REL = 'experiments/python-orientation-entry/'
PLAN_SHA = '52960fb7250cd5d267ecc1143b4e4c13fcf2eb4c95253879e3cf5a6de78631bd'
PIN_SHA = '9f44103a2dbdfce2c6dacfc37c97605053d525fd64b04b52ae87d7a96ffa7dae'
EMPTY = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
EXTRA = {'experiments/observation-certificates/python-vertical-slice/theory/SHA256SUMS':
         '6afa7934b6605b31c57475669bf39153e47744c1aa57ebc684dee7bfaa6df0a5'}
LIMIT = 8 * 1024 * 1024
VERSIONS = ('original', 'edited')
PARAMETER = 'libraw_orientation'
PROVIDER = 'PYTHON_CURRENT_RAW_CALL'
IDENTITY = ('sourceRef', 'scopeRef', 'semanticRef', 'qualificationRef', 'actorRef', 'actionRef')
H = lambda b: sha256(b).hexdigest()


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def read(path, limit=LIMIT):
    need(type(path) is str and re.fullmatch(r'[A-Za-z0-9_./-]+', path)
         and all(x and x not in ('.', '..') for x in path.split('/')), 'ORIENTATION_FIXED_PATH')
    p = ROOT / path
    need(p.is_file() and all(not q.is_symlink() for q in (p, *p.parents)
                            if q.is_relative_to(ROOT)), 'ORIENTATION_FIXED_PATH')
    with p.open('rb') as f:
        b = f.read(limit + 1)
    need(len(b) <= limit, 'ORIENTATION_FIXED_SIZE')
    return b


def fixed(path, expected):
    b = read(path)
    need(H(b) == expected and (bool(b) or expected == EMPTY), 'ORIENTATION_FIXED_SHA:' + path)
    return b


def manifest(raw, count, prefix=''):
    out = {}
    for line in raw.decode().splitlines():
        m = re.fullmatch(r'([0-9a-f]{64})  ([A-Za-z0-9_./-]+)', line)
        need(m is not None and prefix + m[2] not in out, 'ORIENTATION_PIN_FORMAT')
        path = prefix + m[2]
        fixed(path, m[1])
        out[path] = m[1]
    need(len(out) == count, 'ORIENTATION_PIN_COUNT')
    return out


def pins():
    archive = manifest(fixed(REL + 'PLAN_MANIFEST.sha256', PLAN_SHA), 6, REL)
    prior = manifest(fixed(REL + 'READ_PINS.sha256', PIN_SHA), 51)
    for p, h in EXTRA.items():
        fixed(p, h)
    need(not set(archive) & set(prior) and not set(EXTRA) & set(prior), 'ORIENTATION_PIN_OVERLAP')
    return {**archive, **prior, **EXTRA, REL + 'PLAN_MANIFEST.sha256': PLAN_SHA}


def parse(b):
    def unique(items):
        out = {}
        for k, v in items:
            need(k not in out, 'ORIENTATION_DUPLICATE_JSON')
            out[k] = v
        return out
    def invalid(_):
        raise ValueError('ORIENTATION_NONINTEGER_JSON')
    return json.loads(b, object_pairs_hook=unique, parse_float=invalid, parse_constant=invalid)


def canonical_check(a, b, reason):
    need(canonical(a) == canonical(b), reason)


def input_of(p):
    need(type(p) is dict and set(p) == {PARAMETER} and type(p[PARAMETER]) is int, 'ORIENTATION_INPUT')
    return p[PARAMETER]


def indexed(rows, X):
    by = {input_of(r['params']): r for r in rows}
    need(len(by) == len(rows) == len(X) and set(by) == set(X), 'ORIENTATION_COMPLETE_DOMAIN')
    return by


def root_binding(root, source_relative):
    # The caller passes the exact resolved string of a freshly created root.
    # Even a byte-identical alias is not a rebind of that declared path.
    p = Path(root)
    need(type(root) is str and p.is_absolute() and str(p.resolve(strict=True)) == root
         and p.is_dir() and not p.is_symlink(), 'ORIENTATION_CANONICAL_ROOT')
    source = p / source_relative
    need(source.is_file() and source.resolve(strict=True) == source
         and source.is_relative_to(p), 'ORIENTATION_CANONICAL_SOURCE')
    a, b = p.stat(), source.stat()
    return {'root': root, 'rootIdentity': [a.st_dev, a.st_ino], 'sourceRelative': source_relative,
            'resolvedSource': str(source), 'sourceIdentity': [b.st_dev, b.st_ino],
            'ephemeralDisposableRoot': True}


def root_rebind(expected, owner, receipt_file, source_bytes, receipt_bytes):
    root = expected['root']
    need(root_binding(root, owner.SOURCE) == expected and owner.snapshot(root) == source_bytes
         and receipt_file.resolve(strict=True) == receipt_file
         and owner.bounded(receipt_file, 2_097_152) == receipt_bytes, 'ORIENTATION_ROOT_OR_BYTES_DRIFT')


def pair_requests(original, edited, expected):
    canonical_check(original, expected['original'], 'ORIENTATION_ORIGINAL_REQUEST')
    canonical_check(edited, expected['edited'], 'ORIENTATION_EDITED_REQUEST')
    q = deepcopy(original)
    q['qualificationRequest']['source']['sha256'] = edited['qualificationRequest']['source']['sha256']
    canonical_check(q, edited, 'ORIENTATION_ONLY_SOURCE_VERSION_CHANGED')
    need(original['provider'] == PROVIDER and edited['provider'] == PROVIDER, 'ORIENTATION_PROVIDER')
    return [batch.request_shape(request) for request in (original, edited)]


def cover(relation, rr, X):
    """Consume only the successful checked_roster transaction, not wire proof flags.
    Retain each exact conditional singleton c/e and the independent AST roster.
    """
    r = relation
    need(r['authority'] == 'CONDITIONAL_ISOLATED_SOURCE_ONLY' and r['status'] == 'QUALIFIED_CONDITIONAL'
         and r['actualRuntime'] == rr['actualRuntime'] == 'UNKNOWN'
         and r['mayPromoteLive'] is rr['mayPromoteLive'] is False
         and r['policyFiltered'] is rr['policyFiltered'] is False
         and r['composition'] == rr['composition'] == 'NOT_QUALIFIED'
         and r['scope']['clockKind'] == rr['clock'] == roster.CLOCK
         and rr['semanticRosterClosed'] is True, 'ORIENTATION_SCOPE')
    need(all(r[k] == rr[k] for k in IDENTITY), 'ORIENTATION_ROSTER_ID')
    canonical_check(rr['declaredPoints'], [{PARAMETER: x} for x in X], 'ORIENTATION_DECLARED_DOMAIN')
    rows, ports = indexed(r['rows'], X), indexed(rr['rows'], X)
    c = r['controlCoverage']
    need(c['kind'] == 'EXACT_CONDITIONAL_AST_BRANCH_ROSTER_ON_DECLARED_DOMAIN'
         and c['sourceRoster']['completeness'] == 'EXACT_CONDITIONAL_AST_TEMPLATE_ROSTER'
         and len(c['sourceRoster']['branches']) == len(c['branches']) == 2,
         'ORIENTATION_BRANCH_ROSTER')
    branches = {}
    for b in c['branches']:
        ids = b['pointRefs']
        need(b['status'] == 'QUALIFIED_ALL_MATCHING_DECLARED_POINTS' and len(ids) == 3
             and len(set(ids)) == 3 and b['id'] not in branches, 'ORIENTATION_BRANCH_COVER')
        branches[b['id']] = ids
    allrefs = [x for ids in branches.values() for x in ids]
    need(len(set(allrefs)) == 6 and set(allrefs) == {p['pointRef'] for p in rows.values()},
         'ORIENTATION_BRANCH_COVER')
    result = {}
    for x in X:
        p, a = rows[x], ports[x]
        need(p['status'] == 'QUALIFIED_CONDITIONAL_EXACT' and a['status'] == 'EXACT_CONDITIONAL_COMPLETION'
             and p['Rplus'] == {'kind': 'EXACT_ONLY_ON_DECLARED_CONDITIONAL_POINT', 'carrierClosed': True,
                                'rows': [p['relationRef']]}
             and p['Rminus'] == [p['relationRef']] and bool(p['relationRef'])
             and p['exit']['completedBoundary'] is True and a['completedClock'] == 1
             and a['evidenceClass'] == 'CONDITIONAL_SOURCE_ONLY' and a['historicalEvidence'] is None
             and p['pointRef'] in branches[p['branch']], 'ORIENTATION_LOCAL_C_E')
        keys = tuple(k for k in IDENTITY if k != 'semanticRef') + ('pointRef', 'relationRef')
        need(all(p[k] == r[k] for k in IDENTITY if k != 'semanticRef')
             and all(p[k] == a[k] for k in keys), 'ORIENTATION_LOCAL_ID')
        canonical_check(a['outcome'], p['outcome'], 'ORIENTATION_LOCAL_OUTCOME')
        need(a['journalRef'] == digest(p['journal']) and a['branch'] == p['branch']
             and a['sourceAnchors'] == [e['anchor'] for e in p['journal']], 'ORIENTATION_LOCAL_JOURNAL')
        table = [e for e in p['journal'] if e['kind'] == 'LOCAL_LITERAL_TABLE_BUILD']
        need(len(table) == 1, 'ORIENTATION_LOCAL_TABLE_EVENT')
        out = a['outcome']; fields = [['outcome', 'kind']]
        if out['kind'] == 'RETURN':
            need(set(out) == {'kind', 'type', 'value'} and out['type'] == 'int' and type(out['value']) is int
                 and p['exit']['kind'] == 'RETURN_TO_CALLER', 'ORIENTATION_RETURN_PORT')
            fields += [['outcome', 'type'], ['outcome', 'value']]
        else:
            need(out['kind'] == 'RAISE' and set(out) == {'kind', 'exception'}
                 and set(out['exception']) == {'type', 'message'}
                 and p['exit']['kind'] == 'RAISE_TO_CALLER', 'ORIENTATION_RAISE_PORT')
            fields += [['outcome', 'exception', 'type'], ['outcome', 'exception', 'message']]
        result[x] = {'outcome': out, 'branch': p['branch'], 'completedClock': a['completedClock'],
                     'exit': p['exit'], 'sourceStatus': p['status'], 'sourceLocalUpperClosed': True,
                     'sourceLocalCoherentLower': True, 'qualifiedObservationFields': fields,
                     'sourceTableEntries': table[0]['entries'], 'qualifiedIdentity': {**{k: a[k] for k in keys},
                                                                                'journalRef': a['journalRef']}}
    counts = Counter(z['outcome']['kind'] for z in result.values())
    return result, {'declaredPoints': len(X), 'qualifiedComplete': len(result), 'returned': counts['RETURN'],
                    'raised': counts['RAISE'], 'sourceOpen': 0, 'globalBranchRosterClosed': True,
                    'localSingletonCover': len(result), 'localNonemptyConditionalLower': len(result)}


def audit_goal(req, rr):
    """Forward all evaluation to the original monitor; only record READ attempts.
    No expression evaluation, path lookup or outcome inference is duplicated.
    """
    traces = {}
    native_evaluate, native_expr = roster.evaluate, monitor._evaluate
    def evaluate(expr, env):
        x = input_of(env['params'])
        need(x not in traces, 'ORIENTATION_MONITOR_DUPLICATE_POINT')
        trace = {'reads': [], 'missing': []}
        traces[x] = trace
        def expr_forward(node, actual_env):
            if node[0] != 'read':
                return native_expr(node, actual_env)
            path = node[1:]
            trace['reads'].append(path)
            try:
                return native_expr(node, actual_env)
            except monitor._Unresolved:
                trace['missing'].append(path)
                raise
        with patch.object(monitor, '_evaluate', expr_forward):
            return native_evaluate(expr, env)
    with patch.object(roster, 'evaluate', evaluate):
        result = roster.assess(req, rr)
    return result, traces


def goal_entries(result, traces, rr, local, X):
    classified = indexed(result['classified'], X)
    ports = indexed(rr['rows'], X)
    need(set(traces) == set(X) and result['nonemptyDeclaredDomain'] is True
         and result['semanticRosterClosed'] is result['allDeclaredCompletionsQualified'] is True,
         'ORIENTATION_GOAL_COVER')
    entries, S, V, J = {}, [], [], []
    witnesses = {input_of(w['params']): w for w in result['qualifiedBadWitnesses']}
    gaps = {input_of(g['params']): g for g in result['frontier']}
    need(len(witnesses) == len(result['qualifiedBadWitnesses']) and len(gaps) == len(result['frontier']),
         'ORIENTATION_GOAL_UNIQUE_EVIDENCE')
    for x in X:
        c, p, z = classified[x], ports[x], local[x]
        need(c['pointRef'] == p['pointRef'] and c['rowRef'] == p['relationRef']
             and c['journalRef'] == p['journalRef'] and c['completedClock'] == p['completedClock'] == 1
             and c['evidenceClass'] == 'CONDITIONAL_SOURCE_ONLY' and c['branch'] == p['branch'],
             'ORIENTATION_GOAL_POINT_ID')
        canonical_check(c['outcome'], p['outcome'], 'ORIENTATION_GOAL_OUTCOME')
        label = c['classification']; trace = traces[x]
        entries[x] = {'label': label, 'reason': c['reason'], **trace}
        closed = z['sourceLocalUpperClosed'] is True and z['sourceLocalCoherentLower'] is True
        need(closed, 'ORIENTATION_GOAL_LOCAL_C_E')
        if label == 'PASS':
            need(c['reason'] is None and not trace['missing'], 'ORIENTATION_FALSE_GOOD')
            S.append(x)
        elif label == 'BAD':
            w = witnesses[x]
            need(w['pointRef'] == p['pointRef'] and w['rowRef'] == p['relationRef']
                 and w['journalRef'] == p['journalRef'] and w['completedClock'] == 1
                 and w['sourceAnchors'] == p['sourceAnchors']
                 and w['qualification'] == 'CONDITIONAL_SINGLE_INVOCATION_WITNESS'
                 and w['classification'] == 'BAD' and c['reason'] is None and not trace['missing'],
                 'ORIENTATION_COHERENT_BAD')
            canonical_check(w['outcome'], p['outcome'], 'ORIENTATION_BAD_OUTCOME')
            V.append(x)
        else:
            g = gaps[x]
            need(label == 'UNKNOWN_OBSERVATION' and trace['missing']
                 and c['reason'] == g['reason'] == 'missing or unqualified monitor read'
                 and g['kind'] == 'MONITOR_READ_GAP' and g['pointRef'] == p['pointRef']
                 and g['rowRef'] == p['relationRef'] and g['qualifiedClockConsumed'] == 1
                 and g['actualProbeAuthorized'] is False, 'ORIENTATION_UNKNOWN_NOT_SOURCE_OPEN')
            canonical_check(g['knownCompletion'], p['outcome'], 'ORIENTATION_UNKNOWN_COMPLETION')
            J.append(x)
    need(set(witnesses) == set(V) and set(gaps) == set(J)
         and result['counts'] == dict(Counter(e['label'] for e in entries.values())), 'ORIENTATION_GOAL_EVIDENCE_ROSTER')
    expected = 'UNSAT' if V else ('SAT' if len(S) == len(X) else 'UNKNOWN')
    need(result['primaryStatus'] == expected, 'ORIENTATION_GOAL_AGGREGATE')
    return entries, S, V, J


def preentry_label(menu_id, x):
    # Fixed analyzable functions of the independent input, not the exit kind.
    need(type(x) is int, 'ORIENTATION_ENTRY_INPUT')
    if menu_id == 'constant': return ['all']
    if menu_id == 'inputMember': return [x in (0, 5, 6)]
    if menu_id == 'inputMemberAndZero': return [x in (0, 5, 6), x == 0]
    if menu_id == 'exactInput': return [x]
    raise ValueError('ORIENTATION_NOT_PREENTRY_OBSERVATION')


def entry_domains(version, goal, X, S, V, J, result):
    need(set(S) | set(V) | set(J) == set(X) and len(S) + len(V) + len(J) == len(X)
         and not (set(S) & set(V) or set(S) & set(J) or set(V) & set(J)), 'ORIENTATION_ENTRY_PARTITION')
    observations = []
    for menu_id in ('constant', 'inputMember', 'inputMemberAndZero', 'exactInput'):
        by = {}
        for x in X:
            by.setdefault(tuple(preentry_label(menu_id, x)), []).append(x)
        fibers, admitted = [], []
        for label, xs in sorted(by.items()):
            good = [x for x in xs if x in S]; bad = [x for x in xs if x in V]; unknown = [x for x in xs if x in J]
            state = ('HARD_BLOCK_CURRENT_QUALIFIED_BAD' if bad else
                     'BLOCKED_PROOF_UNKNOWN' if unknown else 'CERTIFIED_SAFE')
            if state == 'CERTIFIED_SAFE': admitted.extend(xs)
            fibers.append({'label': list(label), 'inputs': xs, 'state': state,
                           'good': good, 'bad': bad, 'unknown': unknown})
        # Complete fibers give the maximum union contained in S, not the actual
        # maximum safe domain, and not replacement for the original requirement.
        observations.append({'id': menu_id, 'fibers': fibers,
                             'admittedInputs': [x for x in X if x in admitted], 'runtimeGateAuthorized': False})
    return {'version': version, 'goal': goal, 'S': S, 'V': V, 'J': J,
            'globalStatus': result['primaryStatus'], 'observations': observations}


def compare_row(z, oracle_row, version):
    # The old identity references are comparison anchors only. Rechecked raw
    # row IDs are deterministic for identical source bytes and caller contract.
    expected = dict(oracle_row[version]); del expected['results']
    expected['qualifiedIdentity'] = expected.pop('priorIdentity')
    canonical_check(z, expected, 'ORIENTATION_SOURCE_ORACLE')


def compare_goal(entries, domains, oracle, version, goal, X):
    rows = {r['input']: r for r in oracle['rows']}
    canonical_check([entries[x] for x in X], [rows[x][version]['results'][goal] for x in X],
                    'ORIENTATION_MONITOR_ORACLE')
    expected = next(d for d in oracle['gates'] if d['version'] == version and d['goal'] == goal)
    canonical_check(domains, expected, 'ORIENTATION_ENTRY_ORACLE')


def rejected(fn):
    try: fn()
    except (ValueError, KeyError): return True
    return False


def main():
    prior = pins()
    checker_sha = H(read(REL + 'check.py'))
    sys.path.insert(0, str(ROOT))
    global canonical, digest, batch, roster, monitor
    from src.feedback.runtime import canonical, digest
    from src.feedback import monitor
    from src.assessment import current_batch as batch, roster, raw_python
    request_data = parse(read(REL + 'REQUESTS.json'))
    fixture = parse(read(REL + 'FIXTURES.json'))
    oracle = parse(read(REL + 'ORACLE.json'))
    scope = parse(read(REL + 'SCOPE.json'))
    X = request_data['original']['qualificationRequest']['caller']['values']
    need(X == [-2, 0, 4, 5, 6, 9] and all(type(x) is int for x in X), 'ORIENTATION_EXACT_INPUT')
    reqs = pair_requests(request_data['original'], request_data['edited'], request_data)
    goals = request_data['requirementIds']
    need(len(goals) == len(reqs[0]) == len(reqs[1]) == 4
         and [m['id'] for m in request_data['preEntryObservationMenu']]
         == ['constant', 'inputMember', 'inputMemberAndZero', 'exactInput']
         and request_data['runtimeGateAuthorized'] is False, 'ORIENTATION_GOAL_MENU')
    canonical_check(reqs[0], reqs[1], 'ORIENTATION_SAME_DEMANDS')
    original = fixed(fixture['sourceArchivePath'], fixture['original']['sha256'])
    f = fixture['edited']; old, new = f['uniqueOldFragment'].encode(), f['newFragment'].encode()
    need(original.count(old) == f['replacementCount'] == 1, 'ORIENTATION_UNIQUE_EDIT')
    edited = original.replace(old, new, 1)
    need(len(original) == fixture['original']['bytes'] and len(edited) == f['bytes']
         and H(edited) == f['sha256'], 'ORIENTATION_EXACT_SOURCE_EDIT')
    source_bytes = dict(zip(VERSIONS, (original, edited)))
    owner, rawpins, ownerpins = batch.owner_and_pins(PROVIDER)
    need(owner is raw_python and owner.SOURCE == fixture['sourceRelativePath'], 'ORIENTATION_OWNER')
    need(all(prior.get(k) == v for k, v in ownerpins.items()), 'ORIENTATION_OWNER_PINS')
    controls = {}
    per_version, transactions = {}, {}
    observed_native_calls = []
    native_call = owner.native_call
    def native_forward(q, raw, receipt_bytes=None):
        observed_native_calls.append({'mode': 'QUALIFY' if receipt_bytes is None else 'CHECK',
                                      'sourceSHA': H(raw), 'sourceRequestRef': digest(q)})
        return native_call(q, raw, receipt_bytes)
    with TemporaryDirectory(prefix='sbs-orientation-entry-') as d:
        base = Path(d).resolve(strict=True)
        for i, version in enumerate(VERSIONS):
            root = base / version; target = root / owner.SOURCE
            target.parent.mkdir(parents=True)
            target.write_bytes(source_bytes[version]); root = str(root.resolve(strict=True))
            binding = root_binding(root, owner.SOURCE)
            request = request_data[version]; q = request['qualificationRequest']
            request_ref = digest(request)
            need(H(owner.snapshot(root)) == q['source']['sha256'], 'ORIENTATION_SOURCE_SCOPE')
            receipt_file = base / (version + '.qualification.json')
            with patch.object(owner, 'native_call', native_forward):
                qualification = owner.qualify(root, q)  # One fresh static qualification per version.
                b = canonical(qualification).encode('utf-8')
                receipt_file.write_bytes(b)
                p, r, c, srcsha, receiptsha, rr, paramtype = batch.checked_roster(
                    owner, root, q, receipt_file, rawpins)  # One independent static check per version.
            need(paramtype == owner.PARAM and c['checked'] is True and srcsha == H(source_bytes[version])
                 and receiptsha == H(b) and p['seal'] == c['seal'] and p['relation'] == r
                 and p['requestRef'] == digest(q), 'ORIENTATION_CHECKED_RECEIPT')
            canonical_check(p, qualification, 'ORIENTATION_CHECKED_RECEIPT')
            rr_ref = digest(rr)
            local, source_cov = cover(r, rr, X)
            canonical_check(source_cov, oracle['sourceCoverage'], 'ORIENTATION_COVER_ORACLE')
            for oracle_row in oracle['rows']:
                compare_row(local[oracle_row['input']], oracle_row, version)
            source_scope = scope[version + 'SourceScope']
            canonical_check({k: r[k] for k in source_scope}, source_scope, 'ORIENTATION_SCOPE_ORACLE')
            need(p['seal'] == scope[version + 'QualificationSeal'], 'ORIENTATION_QUALIFIER_CALIBRATION')
            assessments = []
            for goal, req in zip(goals, reqs[i]):
                result, traces = audit_goal(req, rr)
                entries, S, V, J = goal_entries(result, traces, rr, local, X)
                domains = entry_domains(version, goal, X, S, V, J, result)
                compare_goal(entries, domains, oracle, version, goal, X)
                need(digest(rr) == rr_ref and digest(request) == request_ref, 'ORIENTATION_MUTATED_INPUT')
                assessments.append({'goalId': goal, 'requirementRef': digest(req), 'result': result,
                                    'orderedReads': [{'input': x, **entries[x]} for x in X],
                                    'maximumCertifiedEntryDomains': domains,
                                    'allInputRequirementUnchanged': True,
                                    'scopeLimitedAdditionalDomainOnly': True})
            root_rebind(binding, owner, receipt_file, source_bytes[version], b)
            t = {'rootBinding': binding, 'qualificationReceiptSHA': receiptsha, 'sourceRequestRef': digest(q),
                 'qualificationReceiptSeal': p['seal'], 'qualifiedRosterRef': rr_ref,
                 'requestRef': request_ref, 'sourceSHA': srcsha, 'ownerPins': ownerpins}
            per_version[version] = {'transaction': t, 'transactionRef': digest(t), 'sourceQualification': p,
                                    'nativeQualifierCheck': c, 'qualifiedRoster': rr, 'coverage': source_cov,
                                    'localRows': [{'input': x, **local[x]} for x in X],
                                    'assessments': assessments}
            transactions[version] = (binding, receipt_file, b, local, r, rr, request_ref, request)
        a, b = (transactions[v] for v in VERSIONS)
        kdiff = ('sourceRef', 'qualificationRef', 'actionRef', 'pointRef', 'relationRef', 'journalRef')
        ksame = ('scopeRef', 'actorRef')
        changed = [x for x in X if a[3][x]['outcome'] != b[3][x]['outcome']]
        changed_tables = [x for x in X if a[3][x]['sourceTableEntries'] != b[3][x]['sourceTableEntries']]
        for x in X:
            old, new = a[3][x]['qualifiedIdentity'], b[3][x]['qualifiedIdentity']
            need(all(old[k] != new[k] for k in kdiff) and all(old[k] == new[k] for k in ksame),
                 'ORIENTATION_VERSION_IDENTITY')
        need(a[4]['semanticRef'] == b[4]['semanticRef'] and a[0]['root'] != b[0]['root']
             and a[0]['rootIdentity'] != b[0]['rootIdentity'] and changed == [0] and changed_tables == X,
             'ORIENTATION_VERSION_COMPARISON')
        # Data-only rejection controls. They do not qualify new source or run
        # more monitors; a real forged raw receipt still needs the owner check.
        mutated = deepcopy(request_data['edited']); mutated['qualificationRequest']['caller']['values'].append(3)
        controls['changedCaller'] = rejected(lambda: pair_requests(request_data['original'], mutated, request_data))
        mutated = deepcopy(request_data['edited']); mutated['requirements'][0]['forbidden'] = ['lit', False]
        controls['changedRequirement'] = rejected(lambda: pair_requests(request_data['original'], mutated, request_data))
        controls['sameBytesRootAlias'] = rejected(lambda: root_binding(b[0]['root'] + '/.', owner.SOURCE))
        controls['oldRootNotNewBinding'] = rejected(lambda: root_rebind(a[0], owner, b[1], source_bytes['edited'], b[2]))
        bad_r = deepcopy(b[4]); bad_r['rows'][0]['Rminus'] = []
        controls['missingLocalLower'] = rejected(lambda: cover(bad_r, b[5], X))
        bad_r = deepcopy(b[4]); bad_r['controlCoverage']['branches'][0]['pointRefs'].pop()
        controls['missingGlobalBranchPoint'] = rejected(lambda: cover(bad_r, b[5], X))
        bad_rr = deepcopy(b[5]); bad_rr['rows'][0] = deepcopy(a[5]['rows'][0])
        controls['oldPointCannotBeNewEvidence'] = rejected(lambda: cover(b[4], bad_rr, X))
        bad_rr = deepcopy(b[5]); bad_rr['rows'][0]['completedClock'] = None
        controls['typedRaiseIsComplete'] = rejected(lambda: cover(b[4], bad_rr, X))
        wrong_table = deepcopy(b[3][5]); wrong_table['sourceTableEntries'] = a[3][5]['sourceTableEntries']
        controls['sameOutcomeCannotTransportOldTablePayload'] = rejected(lambda: compare_row(wrong_table,
                                                        next(z for z in oracle['rows'] if z['input'] == 5), 'edited'))
        for field in request_data['forbiddenPreEntryLabels']:
            controls['cannotObserveBeforeEntry:' + field] = rejected(lambda: preentry_label(field, 0))
        q = per_version['edited']['assessments'][2]
        bad_result = deepcopy(q['result']); bad_result['classified'][0]['classification'] = 'OPEN_SOURCE'
        traces = {z['input']: {k: z[k] for k in ('reads', 'missing')} for z in q['orderedReads']}
        controls['observationUnknownNotSourceOpen'] = rejected(lambda: goal_entries(bad_result, traces, b[5], b[3], X))
        q = per_version['edited']['assessments'][1]
        bad_result = deepcopy(q['result'])
        bad_result['qualifiedBadWitnesses'][0] = per_version['original']['assessments'][1]['result']['qualifiedBadWitnesses'][0]
        traces = {z['input']: {k: z[k] for k in ('reads', 'missing')} for z in q['orderedReads']}
        controls['sameExceptionCannotTransportOldWitnessIdentity'] = rejected(lambda: goal_entries(bad_result, traces, b[5], b[3], X))
        q = per_version['edited']['assessments'][0]; d0 = q['maximumCertifiedEntryDomains']
        bad_domain = deepcopy(d0); bad_domain['observations'][1]['admittedInputs'] = [5, 6]
        entries = {z['input']: {k: z[k] for k in ('label', 'reason', 'reads', 'missing')} for z in q['orderedReads']}
        controls['partialFiberCannotBeCertified'] = rejected(lambda: compare_goal(entries, bad_domain, oracle, 'edited', goals[0], X))
        bad_domain = deepcopy(d0); bad_domain['observations'][1]['runtimeGateAuthorized'] = True
        controls['noRuntimeGateAuthority'] = rejected(lambda: compare_goal(entries, bad_domain, oracle, 'edited', goals[0], X))
        bad_domain = deepcopy(d0); bad_domain['globalStatus'] = 'SAT'
        controls['safeSubdomainNotAllInputProof'] = rejected(lambda: compare_goal(entries, bad_domain, oracle, 'edited', goals[0], X))
        need(all(controls.values()), 'ORIENTATION_NEGATIVE_CONTROL')
        # Rebind *both* declared roots and complete receipts after all consumers
        # and controls, not just the most recently qualified source.
        for version, tx in transactions.items():
            root_rebind(tx[0], owner, tx[1], source_bytes[version], tx[2])
            need(digest(tx[7]) == tx[6], 'ORIENTATION_REQUEST_DRIFT')
        need(batch.owner_and_pins(PROVIDER) == (owner, rawpins, ownerpins)
             and pins() == prior and H(read(REL + 'check.py')) == checker_sha, 'ORIENTATION_FINAL_TOOL_DRIFT')
        need(observed_native_calls == [{'mode': mode, 'sourceSHA': H(source_bytes[v]),
                                       'sourceRequestRef': digest(request_data[v]['qualificationRequest'])}
                                      for v in VERSIONS for mode in ('QUALIFY', 'CHECK')], 'ORIENTATION_EXACT_OWNER_CALLS')
    # Temporary roots are gone. Receipt attests a bounded transaction, never
    # persistent current-root authorization or a new public batch proof.
    readouts = [g for v in per_version.values() for g in v['assessments']]
    point_count = sum(len(g['orderedReads']) for g in readouts)
    menus = [m for g in readouts for m in g['maximumCertifiedEntryDomains']['observations']]
    fiber_count = sum(len(m['fibers']) for m in menus)
    need((len(readouts), point_count, len(menus), fiber_count) == (8, 48, 32, 96), 'ORIENTATION_READOUT_TOTAL')
    body = {'format': 'sbs.python-orientation-entry-experiment/1', 'checked': True, 'oracleMatched': True,
            'provider': PROVIDER, 'authority': 'CONDITIONAL_ISOLATED_SOURCE_ONLY_ON_DISPOSABLE_FIXTURES',
            'planManifestSHA': PLAN_SHA, 'checkerSHA': checker_sha, 'pins': prior, 'results': per_version,
            'versionComparison': {'changedTypedOutcomeInputs': changed, 'changedTablePayloadInputs': changed_tables,
                                  'wholeJournalTransportClaimed': False, 'semanticTransportImplemented': False,
                                  'freshSourceQualificationBeforeEachVersionReadout': True},
            'controls': controls, 'nativeQualifierCalls': observed_native_calls,
            'freshQualifierCalls': 2, 'independentQualificationChecks': 2, 'independentRequirementReadouts': len(readouts),
            'nativeCompletePointMonitorEvaluations': point_count, 'entryMenus': len(menus), 'entryFibers': fiber_count,
            'publicBatchProofIssued': False, 'priorQualificationAuthorityReused': False,
            'disposableRootsRetired': True, 'actualUserProjectSourceRead': False, 'actualApplicationExecuted': False,
            'actualRuntime': 'UNKNOWN', 'mayPromoteLive': False, 'runtimeGateAuthorized': False,
            'actualProbeExecuted': False}
    result = {**body, 'seal': digest(body)}
    print(canonical(result))


if __name__ == '__main__':
    main()
