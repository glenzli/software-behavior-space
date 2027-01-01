import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { predict } from '../../../src/contracts/continuations.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { design as protocolCode } from '../../async/archive.mjs';
import { paths } from '../../async/cases.mjs';
import { check, design as contract } from '../../async/contract.mjs';
import { contracts, expand } from '../../async/external.mjs';
import { mixed, requests } from '../../async/mixed.mjs';
import { readTape } from '../../async/tape.mjs';

const asyncRoot = new URL('../../async/', import.meta.url);
const evidence = new URL('./evidence/', asyncRoot);
const stored = new URL('./evidence.json', import.meta.url);
const script = 'ABA!';
const revisions = {
  353: '999fdcba69916493d353bfec39b098dc8702f786',
  493: '149cb254099706b12b07f97f4e0ace04b217dd11',
};
const anchors = {
  'mixed-runs.json': '8a3424a9b70c9479f35a1d062c42e28ba74f4a635c8fb98fc8ff6697579bd6f1',
  'protocol.json': '2f3169e7fc5cf5ff2cb97e290e1f744054d24b96c2a5f1fd11b49ae9b3fd16cb',
  'online.json': 'c8dfd145f4997998be250e6e9c69c7f2eb93c9b96f674c4a234ad045d9ad392f',
  'manifest.json': '790efc40cec5545baaf3d3868abf59399cd6d4b0ecfaee7c23a99a4ed06d733f',
  'mixed.json': '22ce8047d05a6fa8c07e70d8837640d139b086d136a55fe9f596d1ccd474f930',
};
const decoders = {
  'collect-mixed.mjs': 'e6802864afe03fbbc08abaae6d712b6793e95fc3d2becd8a376980b4b5062d8b',
  'mixed.mjs': 'efd82d9d9d6a9ff95405696d9e25be645a87a2d8e9612fef257472665660fffa',
  'tape.mjs': 'e7a9030477c37ae6b14e008e6b425bbec2963f7d27e091c4abb0916488a9937d',
  'external.mjs': '69656aabfbf6eaf3de6e3cc0a4405ead33393fdb0e0ae49a10b13d954020599e',
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const ledgerDigest = value => hash(JSON.stringify(value));
const ms = since => Math.round((performance.now() - since) * 1000) / 1000;
const poolFiles = Object.keys(revisions).flatMap(revision =>
  ['mixed-' + revision + '-3.json.gz', 'run-' + revision + '.json.gz', 'audit-' + revision + '.json.gz']);

function uiSnapshot([busy, results, query]) {
  assert(typeof busy === 'boolean' && typeof results === 'boolean' && typeof query === 'string',
    '公共观察不是已登记三元组');
  return { busy, results, query };
}

const triad = ({ busy, results, query }) => [busy, results, query];
const finalMatches = (word, frames) => {
  const last = frames.at(-1);
  return !last.busy && last.results && last.query === word.at(-2).toUpperCase();
};

function sampledRoute(revision, word, sourceRow, samples) {
  const batches = requests(word);
  assert.equal(samples.length, batches.length + 1);
  let offset = 0;
  const frames = samples.map((sample, point) => {
    const operations = batches[point - 1] ?? '';
    const action = word[point - 1] ?? null;
    offset += operations.length;
    return {
      point, offset, stage: point === 0 ? 'initial' : action === '!' ? 'drain' : 'request',
      action, operations, releaseRequested: point === 0 || action === '!' ? null : operations.endsWith('F'),
      ...uiSnapshot(sample), taskInput: null, running: null, returned: null, checkpoint: null,
      pending: null, discard: null, events: null, dispatch: null,
    };
  });
  return {
    revision, word, operations: batches.join(''), source: { depth: 3, row: sourceRow },
    frames, latest: finalMatches(word, frames), workers: null, dispatchStarted: null,
  };
}

function instrumentedRoute(revision, { schedule }, sourceRow, ops, route, schema) {
  const word = schedule === 'returned' ? script.toLowerCase() : script;
  assert.equal(route.length, ops.length + 1);
  let submissions = 0;
  let workers = 0;
  let dispatchStarted = false;
  const frames = route.map((raw, point) => {
    const action = ops[point - 1] ?? null;
    const final = point === ops.length;
    const stage = point === 0 ? 'initial' : final ? 'drain'
      : action === 'P' ? 'dispatch' : action === 'F' ? 'finish' : 'request';
    if (stage === 'request') submissions++;
    const { cp, task: { input, running, returned }, events, ui } = raw;
    assert(typeof events === 'string' && typeof input === 'string'
      && typeof running === 'boolean' && typeof returned === 'boolean' && !(running && returned)
      && Boolean(input) === (running || returned), '后台插桩值不一致');
    assert(Object.keys(cp).every(key => Object.hasOwn(schema.fields, key)), '检查点含未经登记的字段');
    const starts = [...events].filter(event => event === 'W').length;
    workers += starts;
    if (action === 'P' && starts > 0) dispatchStarted = true;
    const before = route[point - 1];
    return {
      point, offset: point, stage, action, submissions,
      ...uiSnapshot(triad(ui)), taskInput: input, running, returned, checkpoint: cp,
      pending: cp.pending_query_ ?? null, discard: cp.discard_result_ ?? null, events,
      dispatch: action === 'P' ? {
        returnedBefore: before.task.returned, startedWorker: starts > 0,
        published: ui.results && (!before.ui.results || ui.query !== before.ui.query),
      } : null,
    };
  });
  return { revision, word, schedule, operations: ops, source: { row: sourceRow },
    frames, workers, dispatchStarted, latest: finalMatches(word, frames) };
}

function decodeArchives(raw) {
  return Object.fromEntries(Object.entries(raw).map(([name, bytes]) => {
    const content = name.endsWith('.gz') ? gunzipSync(bytes) : bytes;
    return [name, { content, data: JSON.parse(content) }];
  }));
}

function verifySources(input) {
  for (const [file, expected] of Object.entries(anchors)) {
    assert.equal(hash(input[file].content), expected, '归档锚点改变 ' + file);
  }
  for (const [file, expected] of Object.entries(decoders)) {
    assert.equal(hash(readFileSync(new URL(file, asyncRoot))), expected, '解码程序改变 ' + file);
  }
  const { protocol, online, manifest, batches, models } = {
    protocol: input['protocol.json'].data, online: input['online.json'].data,
    manifest: input['manifest.json'].data, batches: input['mixed-runs.json'].data, models: input['mixed.json'].data,
  };
  assert.deepEqual(protocolCode(), { code: protocol.code, cases: protocol.cases });
  assert.equal(ledgerDigest(protocol), online.protocol);
  assert.equal(ledgerDigest(online), manifest.online);
  const words = mixed(3);
  const versionSources = {};
  for (const [revision, sha] of Object.entries(revisions)) {
    assert.deepEqual(protocol.versions.find(v => v.n === Number(revision)), { sha, n: Number(revision) });
    const candidates = batches.batches.filter(row => row.n === Number(revision) && row.depth === 3);
    assert.equal(candidates.length, 1);
    const [batch] = candidates;
    assert.equal(batch.sha, sha);
    assert.equal(batch.workload, ledgerDigest(words));
    assert.equal(input['mixed-' + revision + '-3.json.gz'].data.length, words.length);
    const files = {
      ['mixed-' + revision + '-3.json.gz']: batch.hash,
      ['run-' + revision + '.json.gz']: online.receipts[revision],
      ['audit-' + revision + '.json.gz']: manifest.audits[revision],
    };
    for (const [file, expected] of Object.entries(files)) {
      assert.equal(hash(input[file].content), expected, '压缩记录内容摘要改变 ' + file);
    }
    const { meta } = input['run-' + revision + '.json.gz'].data;
    versionSources[revision] = { sha, files, mixedWorkload: batch.workload, mixedBatchWorkers: batch.workers,
      controllerFiles: meta.files, checkpointSchema: meta.schema, controllerMethods: meta.methods };
  }
  return { protocol, batches, models, words, versionSources };
}

function projectRows(input, source) {
  const rows = [];
  const instrumentedRows = [];
  const originalRows = [];
  for (const revision of Object.keys(revisions)) {
    const samples = input['mixed-' + revision + '-3.json.gz'].data;
    for (const [index, word] of source.words.entries()) {
      if (word.toUpperCase() === script) rows.push(sampledRoute(revision, word, index, samples[index]));
    }
    const { values, plain } = input['audit-' + revision + '.json.gz'].data;
    const jobs = paths.map(ops => ({ ops }));
    const scripts = contracts.map(item => ({ ops: expand(item).ops }));
    const readMapped = readTape(values), readOriginal = readTape(plain);
    // The first batch is a required cursor prefix. No observations from it enter
    // these routes. Contract routes come wholly from the second audited batch.
    readMapped.run(jobs);
    readOriginal.run(jobs);
    const mapped = readMapped.run(scripts), originals = readOriginal.run(scripts);
    readOriginal.done();
    for (const [index, item] of contracts.entries()) {
      if (item.script !== script) continue;
      const { ops } = scripts[index];
      instrumentedRows.push(instrumentedRoute(revision, item, index, ops, mapped[index],
        source.versionSources[revision].checkpointSchema));
      originalRows.push({ revision, schedule: item.schedule, row: index,
        frames: originals[index].map(({ ui, events }, point) => ({ point, ...uiSnapshot(triad(ui)), events })) });
      assert.deepEqual(mapped[index].map(({ ui, events }) => ({ ui, events })), originals[index],
        '原件独立轮与插桩轮的公开字段不同');
    }
  }
  return { rows, instrumentedRows, originalRows };
}

function verifyProjection({ rows, instrumentedRows }, models) {
  assert.equal(rows.length, 16);
  assert.equal(instrumentedRows.length, 4);
  assert.equal(new Set(rows.map(({ revision, word }) => revision + word)).size, 16);
  const spec = contract('latest');
  const modelNames = [];
  for (const { revision, word, frames, latest } of rows) {
    assert.equal(frames.length, 5);
    const result = check(spec, { script, samples: frames.map(({ busy, results, query }) => ({ busy, results, query })) });
    assert.equal(result.verdict, latest ? 'pass' : 'fail', '最终查询与第十期验收语义不同 ' + word);
    const fit = models.find(row => row.n === Number(revision))?.fits.active.model;
    assert(fit);
    assert.deepEqual(predict(fit, word), frames.map(triad), '旧期主动学习模型与公共轨迹不同 ' + word);
    if (!modelNames.includes(revision)) modelNames.push(revision);
  }
  for (const row of instrumentedRows) {
    const cuts = [0];
    for (const part of requests(row.word)) cuts.push(cuts.at(-1) + part.length);
    const mixed = rows.find(other => other.revision === row.revision && other.word === row.word);
    assert.deepEqual(cuts.map(point => triad(row.frames[point])), mixed.frames.map(triad),
      '独立轮在共享的公共取样点发生分歧');
  }
  return { contract: 'latest', fullPublicTraceComparisons: rows.length,
    learnedModel: '第十期封存的主动黑盒表', modelRevisions: modelNames,
    instrumentedVersusPlainUiAndSignals: instrumentedRows.length,
    sharedPrefixCrossChecks: instrumentedRows.length, sourceSemanticsReexecuted: false };
}

export function capture() {
  let start = performance.now();
  const raw = Object.fromEntries([...Object.keys(anchors), ...poolFiles]
    .map(file => [file, readFileSync(new URL(file, evidence))]));
  const archiveIoMs = ms(start);
  start = performance.now();
  const input = decodeArchives(raw);
  const unpackMs = ms(start);
  start = performance.now();
  const authority = verifySources(input);
  const sourceCheckMs = ms(start);
  start = performance.now();
  const projected = projectRows(input, authority);
  const projectionMs = ms(start);
  start = performance.now();
  const crossChecks = verifyProjection(projected, authority.models);
  const evidenceCheckMs = ms(start);
  const body = {
    format: 'sbs.diagnosis-shadow/1',
    sources: { archives: anchors, decoders, protocolCode: authority.protocol.code, revisions: authority.versionSources,
      publicEnvironment: authority.batches.environment, instrumentedEnvironment: authority.protocol.environment },
    boundaries: {
      mixed: '每条是一个独立受控控制器运行的五个公共样本。分数和结果由合成排序服务提供。大小写和操作序列记录调度指令。内部帧未存档。',
      instrumented: '每条是一个独立受控控制器运行的私有字段插桩。只读公开字段的对照与混合采集来自其他运行。',
      checkpoint: '检查点只保存偏离构造默认的字段。null 保留为无记录，schema 列出声明范围。',
      delivery: 'P 表示请求处理 Qt FutureCallOut。W 表示屏障观察到 runner 进入工作。returned 是夹具的返回标记。',
      duration: '末尾 drain 是固定 PFPFP 窗口。采样之外的回调轨迹与时间未断言。',
    },
    ...projected,
    crossChecks,
  };
  return { ...body, digest: jsonDigest(body), timing: {
    archiveIoMs, unpackMs, projectionMs, sourceCheckMs, evidenceCheckMs,
    staticSourceSliceMs: null, nativeRunMs: null, compileMs: null, historicalNativeMs: null,
  } };
}

export function verify() {
  const expected = JSON.parse(readFileSync(stored, 'utf8'));
  const { timing, ...saved } = expected;
  const { timing: currentTiming, ...current } = capture();
  assert.deepEqual(current, saved, 'Shadow 离线投影与记录不同');
  assert.deepEqual(Object.keys(timing), Object.keys(currentTiming));
  for (const [field, value] of Object.entries(timing)) {
    if (currentTiming[field] === null) assert.equal(value, null);
    else assert(Number.isFinite(value) && value >= 0, '原记录计时值无效');
  }
  return expected;
}

if (import.meta.main) {
  const [, , flag] = process.argv;
  assert(process.argv.length === 3 && ['--capture', '--verify'].includes(flag), '用法为 --capture 或 --verify');
  const value = flag === '--capture' ? capture() : verify();
  console.log(JSON.stringify(value, null, 2));
}
