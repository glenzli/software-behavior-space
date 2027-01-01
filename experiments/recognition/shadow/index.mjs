import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { controlsFor } from './controls.mjs';
import { qtObservations } from './observations.mjs';
import { recognize } from './scan.mjs';

const format = 'sbs.recognition.shadow/1';
const root = new URL('../../../', import.meta.url);
const previous = 'experiments/retry/shadow/';
const probe = previous + 'qt-probe.cpp';
const archive = new URL('./evidence.json', import.meta.url);
const revision = 'cbc18af56eeef1a584e92fabc4081fe6d8af2423';
const pins = {
  plan: { sha256: '10cc2d35d9adf83e3b1ff9d91c66b5a7fb72b8c997dd621bbcf9ddea08322323',
    seal: 'ad5d7e3a28c3409a22c7f66a76e192a1ef7908e34c839ee3bafe9875b6d2ebd6' },
  evidence: { sha256: '86566e35d1f9953b51d05693bc3df14a2d81eecfdf865b0d572fcf3c73538775',
    seal: '7d6459f66d4184e404574b631bba443e60f626aceff471fd58da58bd265cd74a' },
};

const bytes = path => readFileSync(new URL(path, root));
const sha = value => createHash('sha256').update(value).digest('hex');

function checkPrevious(phase, input) {
  const expected = pins[phase];
  assert.equal(sha(input), expected.sha256, '第16期档案文件指纹变化 ' + phase);
  const { seal, ...body } = JSON.parse(input);
  assert.equal(seal, expected.seal, '第16期公布的档案摘要变化 ' + phase);
  assert.equal(body.format, 'sbs.retry.shadow.' + phase + '/1');
  assert.equal(jsonDigest(body), seal);
  return { ...body, seal };
}

function meter(timing, key, action) {
  const start = performance.now();
  const result = action();
  timing[key] = performance.now() - start;
  return result;
}

export function capture() {
  const timing = {};
  const original = meter(timing, 'archiveIoMs', () => ({ plan: bytes(previous + 'plan.json'),
    evidence: bytes(previous + 'evidence.json'), probe: bytes(probe) }));
  const { plan, evidence } = meter(timing, 'pinCheckMs', () => {
    const plan = checkPrevious('plan', original.plan), evidence = checkPrevious('evidence', original.evidence);
    assert.equal(plan.static.revision, revision);
    assert.equal(evidence.plan, plan.seal);
    assert(Object.hasOwn(plan.program, probe));
    for (const [path, hash] of Object.entries(plan.program)) {
      assert.equal(sha(path === probe ? original.probe : bytes(path)), hash, '第16期提取或执行程序变化 ' + path);
    }
    return { plan, evidence };
  });

  const { syntax, storage, sources } = plan.static;
  const input = { syntax, storage };
  const record = meter(timing, 'premiseExtractionMs', () => {
    const match = recognize(input);
    assert.equal(match.status, 'matched');
    const file = match.acquire.at.file;
    const source = sources.find(row => row.file === file);
    const header = sources.find(row => row.file === match.slot.at.file);
    assert(source && header, '定义和方法都需要原件锚');
    return { id: 'shadow', repo: 'shadow', revision, file, sha256: source.sha256,
      sources: [source, header], ...match };
  });

  const observations = meter(timing, 'evidenceCheckMs', () => {
    assert.deepEqual(evidence.repositoryTest, { file: plan.test, exit: 0 });
    const observed = qtObservations(plan, evidence, record, original.probe.toString('utf8'));
    assert.deepEqual(evidence.qt, plan.predicted.qt, '第16期独立模型对照变化');
    return { ...observed, historicalOriginalTest: evidence.repositoryTest, historicalModelAgreement: true };
  });
  const controls = meter(timing, 'controlsMs', () => controlsFor(input, record));
  const body = {
    format, provenance: { archive: previous, pins, probe: { file: probe, sha256: plan.program[probe] } },
    record, controls, observations,
    timing: { ...timing, frontendMs: null, compileMs: null, nativeRunMs: null },
    historicalTiming: { sourceExtractionMs: plan.timing.sourceMs, syntaxCheckMs: plan.timing.syntaxMs,
      qtCompileMs: evidence.timing.compileQtMs, qtRunMs: evidence.timing.runQtMs },
  };
  return { ...body, seal: jsonDigest(body) };
}

export function verify() {
  const { seal, ...stored } = JSON.parse(readFileSync(archive, 'utf8'));
  assert.equal(stored.format, format);
  assert.equal(jsonDigest(stored), seal, '单槽研究档案摘要变化');
  const { timing, ...frozen } = stored;
  const { seal: freshSeal, timing: freshTiming, ...fresh } = capture();
  assert.deepEqual(frozen, fresh, '提取结论或回执未能重演');
  assert.deepEqual(Object.keys(timing).sort(), Object.keys(freshTiming).sort());
  for (const [phase, value] of Object.entries(timing)) {
    if (freshTiming[phase] === null) assert.equal(value, null);
    else assert(Number.isFinite(value) && value >= 0, '非负计时缺失 ' + phase);
  }
  return { ...stored, seal };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [op, ...rest] = process.argv.slice(2);
  assert(!rest.length && ['--capture', '--verify'].includes(op), '使用 --capture 或 --verify');
  console.log(JSON.stringify(op === '--capture' ? capture() : verify(), null, 2));
}
