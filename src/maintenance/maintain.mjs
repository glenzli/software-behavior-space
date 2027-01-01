import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { cells, prepareModel } from './ir.mjs';
import { evaluateCell, interpreter, referenceCell, sourceBinding } from './evaluate.mjs';

const certificateFormat = 'sbs.maintenance-certificate/1';

function certificate(program, rows) {
  return {
    format: certificateFormat,
    interpreter,
    model: { id: program.id, revision: program.revision, kind: program.kind, sha256: program.digest },
    rows: [...rows.values()],
  };
}

function comparePairs(left, right, counted) {
  if (left.length !== right.length) return false;
  return left.every(([key, value], i) => {
    counted();
    return key === right[i][0] && value === right[i][1];
  });
}

function reason(program, target, oldProgram, oldRow, mode, work, compared) {
  if (!oldRow) return 'new-cell';
  const { id, signature } = target.claim;
  if (!compared.queries.has(id)) {
    work.queryChecks++;
    compared.queries.set(id, oldRow.query === signature);
  }
  if (!compared.queries.get(id)) return 'query-changed';
  if (mode === 'dynamic') {
    const checked = new Set();
    for (const { name, fingerprint } of oldRow.reads) {
      if (checked.has(name)) continue;
      checked.add(name);
      work.certificateFactLookups++;
      if (!compared.facts.has(name)) {
        work.factChecks++;
        compared.facts.set(name, program.facts.get(name)?.fingerprint === fingerprint);
      }
      if (!compared.facts.get(name)) return 'read-fact-changed';
    }
    return null;
  }
  if (!compared.static.has(id)) {
    const oldClaim = oldProgram.claims.find((claim) => claim.id === id);
    let cause = null;
    if (mode === 'file' && !comparePairs(oldClaim.staticFiles, target.claim.staticFiles, () => work.fileChecks++)) {
      cause = 'file-changed';
    } else if (!comparePairs(oldClaim.staticFacts, target.claim.staticFacts, () => work.factChecks++)) {
      // Required if the extracted meaning changes despite a retained source-file hash.
      cause = 'static-fact-changed';
    }
    compared.static.set(id, cause);
  }
  return compared.static.get(id);
}

function groupRows(rows) {
  const groups = new Map();
  for (const [key, row] of rows) {
    if (!groups.has(row.claim)) groups.set(row.claim, { entries: [], sources: new Map() });
    const group = groups.get(row.claim);
    group.entries.push([key, row]);
    for (const read of row.reads) group.sources.set(read.name, read);
  }
  return groups;
}

function wholeBlock(program, claim, previous, work, compared) {
  const old = previous?.groups.get(claim.id);
  if (!old) return null;
  const [, first] = old.entries[0];
  if (reason(program, { claim }, previous.program, first, 'static', work, compared)) return null;
  const replacements = new Map();
  for (const [name, read] of old.sources) {
    const { file, line, fileSha256 } = program.facts.get(name);
    work.sourceChecks++;
    if (read.file !== file || read.line !== line || read.fileSha256 !== fileSha256) {
      replacements.set(name, sourceBinding(program, name));
    }
  }
  work.wholeBlocks++;
  work.wholeBlockRows += old.entries.length;
  work.reused += old.entries.length;
  if (!replacements.size) {
    work.retainedSourceRows += old.entries.length;
    return old;
  }
  const entries = old.entries.map((entry) => {
    const [key, row] = entry;
    if (!row.reads.some(({ name }) => replacements.has(name))) {
      work.retainedSourceRows++;
      return entry;
    }
    work.sourceReboundRows++;
    work.sourceBindings += row.reads.length;
    return [key, { ...row, reads: row.reads.map((read) => replacements.get(read.name) ?? read) }];
  });
  return { entries, sources: new Map([...old.sources].map(([name, read]) => [name, replacements.get(name) ?? read])) };
}

function solve(program, previous, mode) {
  const work = {
    evaluated: 0, reused: 0, added: 0, retired: 0, expressionVisits: 0, evaluatedReads: 0,
    queryChecks: 0, factChecks: 0, fileChecks: 0, certificateFactLookups: 0, sourceBindings: 0,
    wholeBlocks: 0, wholeBlockRows: 0, retainedSourceRows: 0, sourceReboundRows: 0, sourceChecks: 0,
    invalidated: {},
  };
  const rows = new Map();
  const compared = { queries: new Map(), facts: new Map(), static: new Map() };
  const groups = mode === 'blocks' ? new Map() : null;
  const perCell = mode === 'blocks' ? 'dynamic' : mode;
  for (const claim of program.claims) {
    const block = groups ? wholeBlock(program, claim, previous, work, compared) : null;
    if (block) {
      groups.set(claim.id, block);
      for (const [key, row] of block.entries) rows.set(key, row);
      continue;
    }
    const group = groups ? { entries: [], sources: new Map() } : null;
    for (const cell of cells(program, claim)) {
      const old = previous?.rows.get(cell.key);
      const cause = reason(program, cell, previous?.program, old, perCell, work, compared);
      let row;
      if (cause === null) {
        work.reused++;
        work.sourceBindings += old.reads.length;
        row = { ...old, reads: old.reads.map(({ name }) => sourceBinding(program, name)) };
      } else {
        work.evaluated++;
        work.invalidated[cause] = (work.invalidated[cause] ?? 0) + 1;
        if (cause === 'new-cell') work.added++;
        row = evaluateCell(program, cell);
        work.expressionVisits += row.visits;
        work.evaluatedReads += row.reads.length;
        work.sourceBindings += row.reads.length;
      }
      rows.set(cell.key, row);
      if (group) {
        group.entries.push([cell.key, row]);
        for (const read of row.reads) group.sources.set(read.name, read);
      }
    }
    if (group) groups.set(claim.id, group);
  }
  if (previous) {
    for (const key of previous.rows.keys()) if (!rows.has(key)) work.retired++;
  }
  return { program, rows, groups, work, certificate: certificate(program, rows) };
}

function independentlyCold(program) {
  const rows = new Map();
  let expressionVisits = 0;
  let evaluatedReads = 0;
  for (const cell of cells(program)) {
    const row = referenceCell(program, cell);
    expressionVisits += row.visits;
    evaluatedReads += row.reads.length;
    rows.set(cell.key, row);
  }
  return {
    program, rows, certificate: certificate(program, rows),
    work: { evaluated: rows.size, expressionVisits, evaluatedReads },
  };
}

function sameCertificate(actual, expected) {
  const { rows: lhs, ...left } = actual;
  const { rows: rhs, ...right } = expected;
  assert.deepEqual(left, right, '证书的模型版本、来源或解释器不一致');
  assert.equal(lhs.length, rhs.length, '证书单元数与冷算不一致');
  for (let i = 0; i < lhs.length; i++) {
    assert.deepEqual(lhs[i], rhs[i], '证书单元 ' + i + ' 的结果或依赖轨迹与冷算不一致');
  }
}

export function checkCertificate(model, submitted) {
  const program = prepareModel(model);
  const trusted = independentlyCold(program);
  sameCertificate(submitted, trusted.certificate);
  return { certificate: trusted.certificate, replay: trusted.work };
}

export function refreshFromCertificate(previousModel, submitted, nextModel) {
  const previous = independentlyCold(prepareModel(previousModel));
  sameCertificate(submitted, previous.certificate);
  const next = prepareModel(nextModel);
  assert.equal(next.kind, previous.program.kind, '真实版本与控制分支须分别计算');
  const result = solve(next, previous, 'dynamic');
  const cold = independentlyCold(next);
  sameCertificate(result.certificate, cold.certificate);
  return { certificate: result.certificate, repair: result.work, importReplay: previous.work, finalCold: cold.work };
}

function byClaim(program, solved) {
  const counts = new Map(program.claims.map(({ id }) =>
    [id, { outside: 0, safe: 0, bad: 0, 'unknown-post': 0, 'unknown-domain': 0 }]));
  for (const row of solved.rows.values()) counts.get(row.claim)[row.outcome]++;
  return [...counts].map(([id, cells]) => {
    const legal = cells.safe + cells.bad + cells['unknown-post'];
    const unknown = cells['unknown-post'] + cells['unknown-domain'];
    const exists = legal ? 'yes' : cells['unknown-domain'] ? 'unknown' : 'no';
    const hasBad = cells.bad ? 'yes' : unknown ? 'unknown' : 'no';
    const verdict = cells.bad ? 'model-counterexample' : unknown ? 'unknown'
      : legal ? 'nonempty-model-pass' : 'no-available-assignment';
    return { id, cells, exists, hasBad, unknown, verdict };
  });
}

function changes(old, next) {
  if (!old) return null;
  const different = (left, right) => [...new Set([...left.keys(), ...right.keys()])].sort()
    .filter((key) => !isDeepStrictEqual(left.get(key), right.get(key)));
  const files = different(old.files, next.files);
  const facts = different(
    new Map([...old.facts].map(([name, { fingerprint }]) => [name, fingerprint])),
    new Map([...next.facts].map(([name, { fingerprint }]) => [name, fingerprint])),
  );
  const queries = (program) => new Map(program.claims.map(({ id, signature }) => [id, signature]));
  const claims = different(queries(old), queries(next));
  return { from: old.revision, to: next.revision, type: facts.length || claims.length ? 'semantic-change' : 'no-semantic-change',
    files, facts, claims };
}

export function maintainSeries(models) {
  assert(Array.isArray(models) && models.length > 0, '需要至少一个固定模型');
  const programs = models.map(prepareModel);
  const real = programs.filter(({ kind }) => kind === 'real');
  assert(real.length > 0 && new Set(real.map(({ revision }) => revision)).size === real.length,
    '真实版本轨道需要不同的固定修订');
  const strategies = ['file', 'static', 'dynamic', 'blocks'];
  const versions = [];
  const controls = [];
  let previous = {};
  for (const program of programs) {
    if (program.kind === 'control') {
      const cold = independentlyCold(program);
      const variant = solve(program, null, 'dynamic');
      sameCertificate(variant.certificate, cold.certificate);
      controls.push({
        id: program.id, revision: program.revision, claims: byClaim(program, variant),
        isolatedCold: cold.work, certificate: variant.certificate,
      });
      continue;
    }
    const cold = independentlyCold(program);
    const next = {};
    for (const mode of strategies) {
      const version = solve(program, previous[mode], mode);
      sameCertificate(version.certificate, cold.certificate);
      next[mode] = version;
    }
    versions.push({
      id: program.id, revision: program.revision,
      transition: changes(previous.dynamic?.program, program),
      claims: byClaim(program, next.dynamic),
      work: { cold: cold.work, ...Object.fromEntries(strategies.map((mode) => [mode, next[mode].work])) },
      certificate: next.dynamic.certificate,
    });
    previous = next;
  }
  return { interpreter, versions, controls };
}

function quantiles(values) {
  const ordered = [...values].sort((a, b) => a - b);
  const at = (q) => ordered[Math.round(q * (ordered.length - 1))];
  return { q1: at(0.25), median: at(0.5), q3: at(0.75) };
}

export function benchmarkTransition(previousModel, nextModel, { pairs = 21, warmups = 6 } = {}) {
  assert(Number.isInteger(pairs) && pairs >= 3 && pairs <= 63, '测量须有 3 至 63 组成对样本');
  assert(Number.isInteger(warmups) && warmups >= 1 && warmups <= 12, '无效的预热轮数');
  const previous = independentlyCold(prepareModel(previousModel));
  previous.groups = groupRows(previous.rows);
  const program = prepareModel(nextModel);
  assert(program.kind === 'real' && previous.program.kind === 'real', '基准仅比较真实版本轨道');
  const independent = independentlyCold(program);
  function paired(strategy) {
    const checked = {};
    const samples = { noReuse: [], reuse: [] };
    for (let i = -warmups; i < pairs; i++) {
      const order = (i + warmups) % 2 === 0 ? ['noReuse', 'reuse'] : ['reuse', 'noReuse'];
      for (const mode of order) {
        const start = process.hrtime.bigint();
        const result = mode === 'noReuse' ? solve(program, null, 'dynamic') : solve(program, previous, strategy);
        const nanos = Number(process.hrtime.bigint() - start);
        if (i >= 0) samples[mode].push(nanos);
        if (i === pairs - 1) checked[mode] = result;
      }
    }
    for (const run of Object.values(checked)) sameCertificate(run.certificate, independent.certificate);
    return {
      intervals: {
        noReuse: quantiles(samples.noReuse), reuse: quantiles(samples.reuse),
        pairedReuseMinusNoReuse: quantiles(samples.reuse.map((time, i) => time - samples.noReuse[i])),
      },
      samples, work: { noReuse: checked.noReuse.work, reuse: checked.reuse.work },
    };
  }
  return {
    transition: changes(previous.program, program), pairs, warmups, unit: 'nanoseconds',
    timed: ['新模型计算与结果/证书索引构造', '带复用时检查查询、依赖和来源，必要时重新绑定证书来源'],
    untimed: ['源码提取及模型校验和预索引', '上一版证书独立整版重放及整查询索引准备', '最终同冷算证书逐单元比较'],
    order: '动态与整查询复用各自和无复用成对比较，每组交替先后',
    quantileMethod: '对排序样本取四分位最近名次',
    comparisons: { dynamic: paired('dynamic'), blocks: paired('blocks') },
    verificationWork: { importCold: previous.work, independentNext: independent.work },
  };
}
