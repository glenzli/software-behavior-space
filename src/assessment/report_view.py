"""Presentation only for existing finite Python/TypeScript current-batch verify results.

No provider, source reader, solver, monitor, or proof verification is imported.
The current CLI passes the exact request/proof/report only after its owner check.
Direct rendering defaults to an unverified, archived-data view.
"""
import json
import re


MAX_VIEW_BYTES = 4_194_304

# Known report display profiles only. These are not provider registration or
# source qualification; the existing owner must already have verified the data.
_PROFILES = {
    'PYTHON_CURRENT_RAW_CALL': {
        'scopeKind': 'FINITE_SINGLE_PYTHON_CALL_COMPLETION',
        'language': 'Python',
        'requestFormat': 'sbs.python-raw-qualification-request/1',
        'qualificationFormat': 'sbs.python-raw-qualification/1',
        'relationFormat': 'sbs.python-qualified-call-relation/1',
        'callerContract': 'ISOLATED_STANDARD_PYTHON_3_14_EXACT_INT_CALL_V1',
        'parameterType': 'EXACT_BUILTIN_PYTHON_INT',
    },
    'TYPESCRIPT_CURRENT_RAW_CALL': {
        'scopeKind': 'FINITE_SINGLE_TS_CALL_COMPLETION',
        'language': 'TypeScript',
        'requestFormat': 'sbs.typescript-raw-qualification-request/1',
        'qualificationFormat': 'sbs.typescript-raw-qualification/1',
        'relationFormat': 'sbs.typescript-qualified-call-relation/1',
        'callerContract': 'ISOLATED_ES2022_EXACT_PRIMITIVE_STRING_OR_NULL_CALL_V1',
        'parameterType': 'EXACT_PRIMITIVE_JS_STRING_OR_NULL',
    },
}


def _json(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":"), allow_nan=False)


def _inline(value):
    # User-provided roles, reasons, messages, etc. are data, never Markdown.
    text = _json(value)
    width = 1 + max((len(run) for run in re.findall(r"`+", text)), default=0)
    fence = "`" * width
    return fence + " " + text + " " + fence


def _need(condition):
    if not condition:
        raise ValueError("REPORT_VIEW_INPUT")


def _same(left, right):
    # Exact JSON association for presentation, not evidence qualification.
    return _json(left) == _json(right)


def _fields(lines, data, names):
    for name in names:
        lines.append(f"- {name}: {_inline(data[name])}")


def _present_rows(lines, rows):
    """Keep every reported classification; do not impute optional row fields."""
    for row in rows:
        lines.append(f"- 参数 {_inline(row['params'])}；结论 {_inline(row['classification'])}；"
                     f"响应 {_inline(row['outcome'])}；完成钟 {_inline(row['completedClock'])}；"
                     f"原因 {_inline(row['reason'])}")
        evidence = {key: value for key, value in row.items()
                    if key not in ("params", "classification", "outcome", "completedClock", "reason")}
        if evidence:
            lines.append(f"  - 原证字段: {_inline(evidence)}")


def _present_items(lines, items):
    if not items:
        lines.append(f"- {_inline(items)}（原字段为空）")
    else:
        for item in items:
            lines.append(f"- {_inline(item)}")


def _render(report, request, proof, verified_in_this_call):
    _need(type(verified_in_this_call) is bool)
    _need(request['format'] == 'sbs.assessment-current-batch/1'
          and request['provider'] in _PROFILES
          and proof['format'] == 'sbs.assessment-current-batch-proof/1'
          and report['format'] == 'sbs.assessment-current-batch-report/1'
          and report['checked'] is True)
    for key in ('seal', 'typedScope', 'requestRef', 'qualifiedRosterRef', 'requirements'):
        _need(_same(report[key], proof[key]))
    _need(_same(request, proof['request']))
    scope = report['typedScope']
    profile = _PROFILES[request['provider']]
    _need(scope['provider'] == request['provider']
          and all(scope[key] == profile[key] for key in ('scopeKind', 'callerContract', 'parameterType')))
    q = request['qualificationRequest']
    qualification = proof['sourceQualification']
    relation = qualification['relation']
    source_scope = relation['scope']
    param = source_scope['paramIdentity']
    _need(q['format'] == profile['requestFormat']
          and qualification['format'] == profile['qualificationFormat']
          and relation['format'] == profile['relationFormat']
          and q['source']['language'] == profile['language']
          and q['caller']['contract'] == source_scope['contract'] == profile['callerContract']
          and param['kind'] == profile['parameterType']
          and param['name'] == q['caller']['parameter']
          and _same(param['values'], q['caller']['values']))
    _need(_same(q, relation['request'])
          and scope['sourceFile'] == q['source']['file']
          and scope['sourceSHA'] == q['source']['sha256']
          and scope['qualificationReceiptSeal'] == qualification['seal']
          and all(scope[key] == relation[key] for key in ('sourceRef', 'scopeRef', 'qualificationRef')))
    _need(len(request['requirements']) == len(report['requirements']))

    lines = ['# SBS 普通单次调用评估', '',
             '本次原 owner verify 已完成；以下仅重排其返回结果。' if verified_in_this_call else
             '归档输入的只读展示，本次未重验；checked 字段是输入记录，不是本展示层的验收。',
             '', '## 声明范围（原记录）', '']
    _fields(lines, q['source'], ('file', 'language', 'sha256'))
    _fields(lines, q, ('entry', 'caller'))
    _fields(lines, scope, ('provider', 'scopeKind', 'authorityScope', 'callerContract',
                           'parameterType', 'goal', 'clock', 'observation'))
    _fields(lines, relation, ('status', 'counts', 'authority', 'composition', 'policyFiltered'))
    lines.extend(['', '原来源作用域字段：'])
    _fields(lines, source_scope, ('actorKind', 'entryKind', 'clock', 'paramIdentity',
                                  'persistentStateProjection', 'persistentStateQualification'))
    lines.append('')
    lines.append('原作用域前提：')
    _present_items(lines, relation['scope']['assumptions'])
    lines.append('')
    lines.append('原作用域排除项：')
    _present_items(lines, relation['scope']['exclusions'])
    lines.extend(['', '## 各项独立需求', '',
                  '以下分别展示原结论与原计数；没有综合评分或额外保证。', ''])
    for index, entry in enumerate(report['requirements'], 1):
        result = entry['result']
        lines.append(f"- 需求 {index}: {_inline(result['primaryStatus'])}；原计数 {_inline(result['counts'])}")
    for index, (demand, entry) in enumerate(zip(request['requirements'], report['requirements']), 1):
        result = entry['result']
        lines.extend(['', f'### 需求 {index}', ''])
        _fields(lines, demand, ('role', 'forbidden'))
        _fields(lines, entry, ('requirementRef',))
        _fields(lines, result, ('primaryStatus', 'counts', 'nonemptyDeclaredDomain',
                                'semanticRosterClosed', 'allDeclaredCompletionsQualified',
                                'unknownDoesNotConsumeCompletionClock', 'multiInvocationHorizon'))
        lines.extend(['', '逐点分类（原报告顺序）：'])
        _present_rows(lines, result['classified'])
        lines.extend(['', '已获资格的坏见证（原 qualifiedBadWitnesses）：'])
        _present_items(lines, result['qualifiedBadWitnesses'])
        lines.extend(['', '缺口（原 frontier；不推断探针权限）：'])
        _present_items(lines, result['frontier'])

    lines.extend(['', '## 来源名册与回查', ''])
    roster = proof['qualifiedRoster']
    _fields(lines, roster, ('declaredPoints', 'semanticRosterClosed'))
    for row in roster['rows']:
        names = ('params', 'pointRef', 'relationRef', 'journalRef', 'sourceAnchors')
        lines.append(f"- {_inline({key: row[key] for key in names if key in row})}")
    lines.extend(['', '原证书与依赖标识：'])
    _fields(lines, report, ('seal', 'requestRef', 'qualifiedRosterRef', 'assessmentProofRef',
                           'qualificationReceiptRef', 'dependencyRef', 'checked'))
    _fields(lines, scope, ('sourceRef', 'scopeRef', 'semanticRef', 'qualificationRef',
                           'actionRef', 'actorRef', 'sourceRequestRef', 'providerDescriptorSHA',
                           'qualificationReceiptSHA', 'qualificationReceiptSeal'))
    lines.extend(['', '## 未获证事项与实际运行边界', ''])
    _fields(lines, report, ('actualRuntime', 'mayPromoteLive', 'actualProbeExecuted',
                           'crossTransactionReuse', 'qualificationRechecksInThisIssue',
                           'rosterIngestsInThisIssue', 'independentMonitorEvaluations'))
    lines.append('此视图不补充来源、调用者、观察、现场运行或多次调用的资格；完整原始 JSON 与证书保持不变。')
    rendered = "\n".join(lines)
    if len(rendered.encode('utf-8')) > MAX_VIEW_BYTES:
        raise ValueError('REPORT_VIEW_SIZE')
    return rendered


def render_current_batch(report, request, proof, *, verified_in_this_call=False):
    """Rearrange the supplied report; only the verified route may assert freshness."""
    try:
        return _render(report, request, proof, verified_in_this_call)
    except (KeyError, TypeError, IndexError) as exc:
        raise ValueError('REPORT_VIEW_INPUT') from exc


def render_python_batch(report, request, proof, *, verified_in_this_call=False):
    """Preserve the existing Python-only presentation function."""
    try:
        _need(request['provider'] == 'PYTHON_CURRENT_RAW_CALL')
    except (KeyError, TypeError) as exc:
        raise ValueError('REPORT_VIEW_INPUT') from exc
    return render_current_batch(report, request, proof, verified_in_this_call=verified_in_this_call)
