import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parseContract } from '../../src/compile/constraints.mjs';
import { checkSimulation, prepareDesign } from '../../src/refinement/simulation.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { loadBudgetEvidence } from '../assurance/evaluate.mjs';
import { historyMachine } from './history.mjs';

const designSeal = '0562345fe810d9ee8dd0b6e8995cab4db0eed1a80cde156e78c942a55aa6b687';
const bridgeFile = new URL('./history.mjs', import.meta.url);
const designFile = new URL('./design.json', import.meta.url);
const requiredMoves = Object.entries({ undo: 'undo', redo: 'redo', edit: 'edit', metadata: 'refresh', keys: 'refresh' })
  .map(([name, action]) => ({ name, action }));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function checkRefinement(alternate) {
  const bytes = readFileSync(alternate ?? designFile);
  const hash = sha256(bytes);
  if (!alternate) assert.equal(hash, designSeal, '粗设计字节与事前封存不同');
  const design = parseContract(bytes.toString('utf8'), 64_000);
  prepareDesign(design);
  const { plan, run } = loadBudgetEvidence('history');
  const versions = plan.versions.map(({ revision, sources, ir }) => {
    let machine;
    let unavailableReason;
    try { machine = historyMachine(ir); }
    catch (error) { unavailableReason = redact(error.message); }
    return { revision, sources, irDigest: jsonDigest(ir), comparator: ir.comparator?.strategy ?? null,
      ...checkSimulation(design, machine, { requiredMoves, unavailableReason }) };
  });
  return {
    format: 'sbs.refinement-report/1',
    design: { sha256: hash, registered: hash === designSeal, scope: design.format },
    source: { plan: plan.seal, run: run.seal, bridge: sha256(readFileSync(bridgeFile)) },
    scope: '完整有限 History 模型。反例以正常可达前缀加一次登记动作计算。应用表现未知。',
    application: 'unknown',
    versions,
  };
}

export function redact(message) {
  return String(message).replace(/\/(?:Users|home|private|tmp|Volumes)\/\S+/g, '<work>');
}

async function addEvidence(report) {
  const { verifyNative } = await import('./native.mjs');
  let native;
  try { native = await verifyNative(); }
  catch (error) {
    if (error.code !== 'ENOENT' || error.path !== fileURLToPath(new URL('./native.json', import.meta.url))) throw error;
    native = { status: 'unknown', reason: '缺少只读原件轨迹，无法核验与模型的对应', versions: [], mismatches: [] };
  }
  const { retentionReport } = await import('./retention.mjs');
  const retention = retentionReport();
  const expected = report.versions.map(({ revision }) => revision);
  assert.equal(retention.plan, report.source.plan, '保留分析与模拟的来源计划不同');
  assert.deepEqual(retention.versions.map(({ revision }) => revision), expected, '保留分析修订集合不同');
  if (native.status !== 'unknown') {
    assert.equal(native.design, report.design.sha256, '原件记录与粗设计不同');
    assert.deepEqual(native.versions.map(({ revision }) => revision), expected, '原件修订集合不同');
  }
  for (const entry of report.versions) {
    const observed = native.versions.find(({ revision }) => revision === entry.revision);
    const mismatches = native.mismatches.filter(({ revision }) => revision === entry.revision).length;
    entry.implementation = { status: mismatches ? 'withdrawn' : observed ? 'matched-fixtures' : 'unknown',
      cases: observed?.cases ?? null, steps: observed?.steps ?? null, mismatches: observed ? mismatches : null };
  }
  return { ...report, native, retention };
}

const verdict = { safe: '成立', violation: '有反例', unknown: '未知' };
const deviation = { observation: '观察', exit: '退出', effects: '事件', disabledCall: '禁用调用' };
const show = value => JSON.stringify(value);

function replay(counterexample) {
  if (!counterexample.prefix) return '声明细态 ' + show(counterexample.state) + ' 执行 ' + counterexample.move;
  const runs = [];
  for (const { move } of [...counterexample.prefix, counterexample]) {
    const last = runs.at(-1);
    if (last?.move === move) last.count++;
    else runs.push({ move, count: 1 });
  }
  return runs.map(({ move, count }) => count === 1 ? move : `${move}×${count}`).join(' → ');
}

function readWitness(kind, example) {
  const { required, actual, observation } = example;
  const outcome = kind === 'effects' ? `事件 ${show(actual.events)}，要求 ${show(required.events)}`
    : kind === 'disabledCall' ? `调用 ${actual.calls} 次，要求 0 次`
    : `后态 ${observation.after} ${show(actual.state)}、退出 ${actual.exit}，要求 ${required.states.join('/')}、${required.exit}`;
  return `    ${deviation[kind]} ${replay(example)}，${outcome}`;
}

function textReport(report) {
  console.log(report.scope);
  for (const entry of report.versions) {
    const { revision, comparator, environments, progress } = entry;
    console.log(revision.slice(0, 8), comparator ?? '', '可达细态', entry.reach.states, '/', entry.declaredStates ?? '?',
      '可达安全', verdict[entry.reachStatus]);
    for (const env of environments) {
      const { safe, violation, unknown } = env.reachable;
      console.log('  ' + env.name, `${safe} 符合 / ${violation} 违反 / ${unknown} 未知`);
      for (const [kind, counterexample] of Object.entries(env.counterexamples)) {
        if (!counterexample) continue;
        console.log(readWitness(kind, counterexample));
      }
    }
    console.log('  持续执行 ' + (progress.rule?.action ?? '指定动作') + ' 的进度',
      progress.status === 'safe' ? `秩证书成立，至多 ${progress.maxSteps} 步`
      : progress.rankCertificate === 'rejected' ? '候选秩未获证，进度未知' : '未知');
    if (entry.implementation) {
      const observed = entry.implementation;
      console.log('  原件投影', observed.status === 'unknown' ? '未知'
        : `${observed.steps} 步，${observed.mismatches} 偏差${observed.status === 'withdrawn' ? '，撤回实现推断' : ''}`);
      const { profiles } = report.retention.versions.find(item => item.revision === revision);
      for (const [name, { initial, horizons, wordPartition, editBudget }] of Object.entries(profiles)) {
        console.log('  ' + name, initial.status === 'unbounded-in-model' ? '模型中任意有限步均保留'
          : `至多保证 ${initial.maximumSafeSteps} 步，第 ${initial.firstPossibleEviction} 步可淘汰`);
        console.log('    指定词稳定类', wordPartition.stableClasses, '全称时限判定类',
          horizons.map(({ horizon, guaranteed, exposed }) => `${horizon}步/${Number(guaranteed > 0) + Number(exposed > 0)}类`).join(' '));
        if (editBudget?.proved) console.log(`    保证 ${editBudget.guaranteedEdits} 次正文编辑，刷新和导航不限次数`);
      }
    }
  }
  if (report.native) console.log(report.native.status === 'unknown' ? report.native.reason
    : `原件合成夹具共 ${report.native.steps} 步，${report.native.mismatches.length} 偏差。应用表现未知。`);
}

const usage = 'node scripts/refine.mjs [--design FILE | --all] [--json]';

export async function main(args = process.argv.slice(2)) {
  const { values } = parseArgs({ args, options: { all: { type: 'boolean' }, json: { type: 'boolean' },
    design: { type: 'string' }, help: { type: 'boolean' } } });
  if (values.help) { console.log(usage); return; }
  assert(!(values.all && values.design), '--all 使用登记设计。' + usage);
  const result = checkRefinement(values.design);
  const report = values.all ? await addEvidence(result) : result;
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else textReport(report);
}
