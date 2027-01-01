import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { performance } from 'node:perf_hooks';
import { extract } from './frontend.mjs';
import { captureNative } from './native.mjs';
import { assemble, verifyPlan } from './plan.mjs';
import { evaluatePlan, sealedEvidence } from './evidence.mjs';
import { sha256 } from './source.mjs';

const workspace = fileURLToPath(new URL('../../../', import.meta.url));
const folder = new URL('./', import.meta.url);
const planFile = new URL('plan.json', folder);
const evidenceFile = new URL('evidence.json', folder);
const protocolHash = '79a2a4530ffd526d2a249c62052fbeb0effa1ea7912c91eada7d3cc109a3bf60';
const prefixes = ['source.mjs', 'context.mjs', 'frontend.mjs', 'plan.mjs', 'native.mjs', 'evidence.mjs', 'cli.mjs']
  .map(name => 'experiments/retry/storybook/' + name);
const boundFiles = [...prefixes, 'experiments/retry/protocol.md', 'src/retry/ir.mjs', 'src/compile/ir.mjs', 'src/transfer/challenge.mjs'];

function program() {
  const record = Object.fromEntries(boundFiles.map(file => [file, sha256(readFileSync(resolve(workspace, file)))]));
  assert.equal(record['experiments/retry/protocol.md'], protocolHash, '第十六期协议与固定文本不同');
  return record;
}

function read(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function save(file, data) {
  writeFileSync(file, JSON.stringify(data) + '\n', { flag: 'wx' });
}

const { positionals, values } = parseArgs({ allowPositionals: true, options: { seal: { type: 'string' }, repo: { type: 'string' } } });
const [command] = positionals;
const emit = data => console.log(JSON.stringify(data));

try {
  assert(positionals.length === 1 && ['plan', 'run', 'verify'].includes(command), '用法 storybook/cli.mjs plan | run --seal SHA | verify --seal SHA');
  const repo = resolve(values.repo ?? join(process.env.SBS_REPO_ROOT ?? resolve(workspace, '..'), 'storybook-co-editor'));
  if (command === 'plan') {
    assert(!existsSync(planFile), '计划已存在，须保留');
    const start = performance.now();
    const { report } = extract(repo);
    const parsed = performance.now();
    const plan = assemble(report, program());
    const modeled = evaluatePlan(plan);
    const checks = modeled.reduce((total, row) => total + row.record.retry.length + row.record.baseline.length, 0);
    save(planFile, plan);
    emit({ status: 'sealed', seal: plan.seal, rows: plan.cases.length, stepModels: checks,
      sourceMs: parsed - start, modelMs: performance.now() - parsed });
  } else {
    const plan = verifyPlan(read(planFile), values.seal);
    assert.deepEqual(plan.program, program(), '已封存前端或解释器发生变化');
    if (command === 'run') {
      assert(!existsSync(evidenceFile), '原件已记录，须保留');
      const extraction = extract(repo);
      assert.deepEqual(extraction.report, plan.extraction, '固定 Git 源码或前端结果与计划不同');
      const scratch = resolve(workspace, 'runs/retry/storybook');
      mkdirSync(scratch, { recursive: true });
      const work = mkdtempSync(join(scratch, 'native-'));
      const started = performance.now();
      const native = captureNative(plan, extraction, work);
      const evidence = sealedEvidence(plan, native, performance.now() - started);
      save(evidenceFile, evidence);
      emit({ status: 'observed', plan: plan.seal, seal: evidence.seal, ...evidence.summary, nativeMs: evidence.nativeMs });
    } else {
      const recorded = read(evidenceFile);
      assert(Number.isFinite(recorded.nativeMs) && recorded.nativeMs >= 0);
      const recomputed = sealedEvidence(plan, recorded.native, recorded.nativeMs);
      assert.deepEqual(recorded, recomputed, '原件、时序或摘要不能由原记录复算');
      emit({ status: 'verified', plan: plan.seal, seal: recorded.seal, ...recorded.summary });
    }
  }
} catch (error) {
  process.stderr.write('Storybook retry: ' + error.message.split('\n')[0].replace(/\/(?:Users|home|private|tmp)\/\S+/g, '<work>') + '\n');
  process.exitCode = 1;
}
