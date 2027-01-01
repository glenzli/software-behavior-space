import assert from 'node:assert/strict';
import { jsonDigest } from '../../src/transfer/challenge.mjs';

const verdicts = ['QUALIFIED', 'UNKNOWN', 'BLOCKED'];
const roles = ['enqueue', 'promote'];
const readers = new Map([
  ['job.workspaceId', job => job.workspaceId],
  ['job.page.id', job => job.page?.id],
  ['job.region?.id', job => job.region?.id],
]);
const count = () => ({ QUALIFIED: 0, UNKNOWN: 0, BLOCKED: 0 });
const address = (record, line) => JSON.stringify([record, line]);

function align(records, certs, contract) {
  assert.equal(records.length, certs.length, 'TS 来源和证书数不同');
  const keyed = new Map();
  const scope = jsonDigest(contract);
  for (const [index, record] of records.entries()) {
    const certificate = certs[index];
    assert.equal(certificate.id, record.id, 'TS 证书来源标签不同');
    assert.equal(certificate.recordDigest, jsonDigest(record), 'TS 证书记录绑定不同');
    assert.equal(certificate.contractDigest, scope, 'TS 证书合同绑定不同');
    assert(!keyed.has(record.id), '重复 TS 来源');
    assert.equal(certificate.sites.length, record.sites.length, 'TS 局部结构和证书数不同');
    const sites = record.sites.map((site, position) => {
      const claim = certificate.sites[position];
      assert.equal(claim.line, site.line, 'TS 证书行号不同');
      assert(verdicts.includes(claim.verdict), '未登记的结构判定');
      return { site, claim };
    });
    keyed.set(record.id, { record, sites });
  }
  return keyed;
}

function manualComparison(sources, manual) {
  assert.equal(manual.format, 'sbs.recognition-manual/1');
  const denominator = Object.values(manual.inventory).reduce((sum, size) => sum + size, 0);
  assert.equal(denominator, 40, '人工库存分母不同');
  assert.equal(manual.selected.length, 9, '人工选择分母不同');
  assert.deepEqual([...sources.keys()].sort(), Object.keys(manual.inventory).sort(), 'TS 样本集合不同');
  const selected = new Map(manual.selected.map(item => [address(item.record, item.line), item]));
  const stops = new Map(manual.stops.map(item => [address(item.record, item.line), item.reason]));
  assert.equal(selected.size, manual.selected.length);
  assert.equal(stops.size, manual.stops.length);
  const ambiguity = new Set();
  const seen = new Set();
  const agreement = { selected: { ...count(), missing: 0 }, unselected: count() };
  const fields = [];
  const release = [];
  const extra = [];
  const misses = [];
  const blocked = [];
  const stopResults = [];
  const inventory = [];
  for (const [id, { sites }] of sources) {
    const totals = count();
    const multiplicity = new Map();
    for (const { site } of sites) multiplicity.set(site.line, (multiplicity.get(site.line) ?? 0) + 1);
    for (const { site, claim } of sites) {
      totals[claim.verdict]++;
      const key = address(id, site.line);
      const label = selected.get(key);
      const mark = { record: id, line: site.line, verdict: claim.verdict };
      if (claim.verdict === 'BLOCKED') blocked.push({ ...mark, guard: site.guard, sameStore: site.receiver,
        sameOperand: site.operand, gap: site.gap });
      if (multiplicity.get(site.line) > 1 && (label || stops.has(key))) { ambiguity.add(key); continue; }
      if (label) {
        seen.add(key);
        agreement.selected[claim.verdict]++;
        if (claim.verdict !== 'QUALIFIED') misses.push({ ...mark, role: label.role });
        if (JSON.stringify(site.fields) !== JSON.stringify(label.fields)) fields.push({ ...mark, manual: label.fields, automatic: site.fields });
        if (site.release !== label.release) release.push({ ...mark, manual: label.release, automatic: site.release });
      } else {
        agreement.unselected[claim.verdict]++;
        if (claim.verdict === 'QUALIFIED') extra.push(mark);
      }
      if (stops.has(key)) stopResults.push({ ...mark, reason: stops.get(key), sameStore: site.receiver, sameOperand: site.operand, gap: site.gap });
    }
    inventory.push({ id, expected: manual.inventory[id], scanned: sites.length, ...totals });
  }
  for (const [key, label] of selected) {
    if (seen.has(key)) continue;
    agreement.selected.missing++;
    misses.push({ record: label.record, line: label.line, role: label.role,
      verdict: ambiguity.has(key) ? 'ambiguous-site' : 'missing-site' });
  }
  for (const item of manual.stops) {
    if (!stopResults.some(row => row.record === item.record && row.line === item.line)) {
      stopResults.push({ ...item, verdict: ambiguity.has(address(item.record, item.line)) ? 'ambiguous-site' : 'missing-site' });
    }
  }
  return { denominator, scanned: inventory.reduce((sum, row) => sum + row.scanned, 0), inventory, agreement,
    differences: { misses, unlistedQualified: extra, fields, release }, blocked, stopResults };
}

function samePins(records, judge) {
  const bound = new Map();
  for (const pin of judge.sources) {
    assert(!bound.has(pin.id), '原件来源重复');
    const entry = records.get(pin.id);
    assert(entry, '原件缺相应 TS 来源');
    for (const key of ['repo', 'revision', 'file', 'sha256', 'blob']) {
      assert.equal(entry.record[key], pin[key], 'TS 与原件文件绑定不同 ' + pin.id + '/' + key);
    }
    bound.set(pin.id, { ...entry, pin });
  }
  assert.deepEqual([...bound.keys()], ['book0', 'book1', 'book2', 'midi'], '原件来源集合不同');
  return bound;
}

function inside(position, slice) {
  if (!position || !slice) return false;
  const { line, column } = position;
  return (line > slice.line || line === slice.line && column >= slice.column)
    && (line < slice.endLine || line === slice.endLine && column < slice.endColumn);
}

function siteWithin(entry, role) {
  const slice = entry.pin.slices[role];
  assert(slice && /^[a-f0-9]{64}$/.test(slice.sha256), `原件切片没有绑定 ${entry.pin.id}/${role}`);
  const candidates = entry.sites.filter(({ site }) => inside(site, slice));
  return { slice, candidates, candidate: candidates.length === 1 ? candidates[0] : null };
}

function projected(fields, job, domain) {
  if (!fields?.length || new Set(fields).size !== fields.length) return null;
  const result = [];
  for (const field of fields) {
    const type = domain.get(field);
    const reader = readers.get(field);
    if (!reader || !['string', 'optional-string'].includes(type)) return null;
    const value = reader(job);
    if (typeof value !== 'string' && (type !== 'optional-string' || value !== undefined)) return null;
    result.push(value);
  }
  return result;
}

function admits(fields, { first, second }, domain) {
  const a = projected(fields, first, domain);
  const b = projected(fields, second, domain);
  return a && b ? a.some((value, index) => value !== b[index]) : null;
}

function prediction(entry, role, pairs, domain) {
  const { slice, candidates, candidate } = siteWithin(entry, role);
  const site = candidate?.site, claim = candidate?.claim;
  let reason = null;
  if (!candidate) reason = candidates.length ? 'ambiguous-site' : 'missing-site';
  else if (claim.verdict !== 'QUALIFIED') reason = 'unqualified-site';
  else if (!inside(site.write, slice)) reason = 'registration-outside-slice';
  else if (!/^[a-f0-9]{64}$/.test(claim.identityDigest) || !site.fields?.length) reason = 'identity-open';
  const fields = reason ? null : site.fields;
  return {
    record: entry.record.id, role, slice, site: site ? { line: site.line, column: site.column,
      verdict: claim.verdict, fields: site.fields, release: site.release } : null,
    reason, fields, answers: pairs.map(pair => ({ id: pair.id, predicted: admits(fields, pair, domain) })),
  };
}

function observations(answers, judgeRows, role) {
  const observed = new Map();
  for (const row of judgeRows) {
    assert(!observed.has(row.id), '原件输入重复');
    const answer = role === 'enqueue' ? row.accepted[1] : row.secondEntered;
    assert.equal(typeof answer, 'boolean', '原件二次准入未决');
    observed.set(row.id, answer);
  }
  assert.deepEqual([...observed.keys()], answers.map(answer => answer.id), '原件夹具编号未对齐');
  return answers.map(answer => ({ ...answer, observed: observed.get(answer.id), verdict: answer.predicted === null
    ? 'UNKNOWN' : answer.predicted === observed.get(answer.id) ? 'MATCH' : 'MISMATCH' }));
}

function identifyFamilies(pairs, views, domain) {
  assert(pairs.length <= 12 && pairs.length > 0, '身份筛选只支持已登记的小型合成夹具');
  assert.deepEqual(views.map(view => view.id), ['page', 'target', 'workspace-target']);
  const predictions = pairs.map(pair => ({ id: pair.id,
    answers: Object.fromEntries(views.map(view => [view.id, admits(view.fields, pair, domain)])) }));
  assert(predictions.every(row => Object.values(row.answers).every(answer => typeof answer === 'boolean')),
    '候选家族未覆盖某个合成输入');
  let minimum = Infinity;
  let equivalent = [];
  for (let mask = 0; mask < 2 ** pairs.length; mask++) {
    const selected = predictions.filter((_, index) => mask & (1 << index));
    if (selected.length > minimum) continue;
    const profiles = views.map(({ id }) => JSON.stringify(selected.map(({ answers }) => answers[id])));
    if (new Set(profiles).size !== views.length) continue;
    if (selected.length < minimum) { minimum = selected.length; equivalent = []; }
    equivalent.push(selected.map(row => row.id));
  }
  assert(equivalent.length, '该夹具不能区分三个候选身份域');
  return { candidates: views.map(({ id }) => id), minimum, choices: equivalent, selected: equivalent[0], predictions,
    scope: '区分数以候选家族完备为条件。全部合成对均已独立执行。' };
}

function sameFields(a, b) {
  return a && a.length === b.length && b.every(field => a.includes(field));
}

function infer(answers, plan, views, sourceFields) {
  const chosen = new Set(plan.selected);
  const actual = new Map(answers.filter(row => chosen.has(row.id)).map(row => [row.id, row.observed]));
  const possible = plan.candidates.filter(id => plan.predictions.every(row => !chosen.has(row.id)
    || row.answers[id] === actual.get(row.id)));
  const inferred = possible.length === 1 ? possible[0] : null;
  const source = views.find(view => sameFields(sourceFields, view.fields))?.id ?? null;
  return { observed: [...actual].map(([id, answer]) => ({ id, answer })), inferred, source,
    verdict: inferred === null || source === null ? 'UNKNOWN' : inferred === source ? 'MATCH' : 'MISMATCH' };
}

function rhythmControls(entry, rhythm) {
  const slices = ['groupChords', 'simplifyOverlaps', 'splitGuard'].map(role => {
    const { slice, candidate } = siteWithin(entry, role);
    return { role, slice, site: candidate ? { line: candidate.site.line, verdict: candidate.claim.verdict,
      sameStore: candidate.site.receiver, fields: candidate.site.fields } : null };
  });
  assert.deepEqual(rhythm.groupChords.map(row => row.id), rhythm.simplifyOverlaps.map(row => row.id), 'Rhythm 两组夹具不同');
  const cases = rhythm.groupChords.map(({ id, output }, index) => ({ id, grouped: output.length,
    simplified: rhythm.simplifyOverlaps[index].output.length,
    groupRetainsInputVelocity: output[0].velocities[0] === rhythm.groupChords[index].input[0].velocity,
    simplifyRetainsInputVelocity: rhythm.simplifyOverlaps[index].output[0].velocities[0] === rhythm.simplifyOverlaps[index].input[0].velocities[0] }));
  const { double, afterHeard } = rhythm.splitStore;
  return { slices, cases, splitStore: { writesBeforeHeard: double.writes.length,
    writesAfterHeard: afterHeard.writes.length, warningsAfterHeard: afterHeard.warningCount },
  scope: '固定输入上的分组、改写和两套存储控制，范围限于已锚定的函数与声明片段。' };
}

export function compare(records, certs, judge, manual, contract) {
  const aligned = align(records, certs, contract);
  const bound = samePins(aligned, judge);
  const domain = new Map(contract.domain.map(({ path, type }) => [path, type]));
  const pairs = judge.fixtures.pairs;
  assert.equal(new Set(pairs.map(row => row.id)).size, pairs.length, '原件夹具编号重复');
  const plan = identifyFamilies(pairs, contract.views, domain);
  const predicted = ['book0', 'book1', 'book2'].flatMap(id => roles.map(role => prediction(bound.get(id), role, pairs, domain)));
  const original = predicted.map(row => {
    const answers = observations(row.answers, judge.storybook[row.record][row.role], row.role);
    return { ...row, answers, minimumRead: infer(answers, plan, contract.views, row.fields) };
  });
  const totals = { cases: 0, MATCH: 0, MISMATCH: 0, UNKNOWN: 0 };
  const differences = [];
  for (const { record, role, answers } of original) {
    for (const answer of answers) {
      totals.cases++;
      totals[answer.verdict]++;
      if (answer.verdict !== 'MATCH') differences.push({ record, role, ...answer });
    }
  }
  return { manual: manualComparison(aligned, manual), original: { roles: original, totals, differences },
    selection: plan, rhythm: rhythmControls(bound.get('midi'), judge.rhythm) };
}
