import assert from 'node:assert/strict';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { parseContract } from '../../src/compile/constraints.mjs';
import { createSession } from './session.mjs';
import { names, series } from './series.mjs';

const help = `node scripts/renew.mjs [${names.join('|')}] [--audit] [--json | --details]
node scripts/renew.mjs [序列] --inputs
node scripts/renew.mjs --stream [--audit] [--details]
node scripts/renew.mjs --verify | --measure
默认离线。--audit 每步用第十九期独立重建。--inputs 导出完整序列。
--stream 逐行读入 {id,request,at?,budget?}，逐行输出 JSON。
--json 给出来源、变更、失效和建议探针。--details 再给出完整请求及模型证书。
--verify 复核封存序列和计量。--measure 串行交替计时，输出新记录，不覆盖存档。`;

const modes = { build: '建立', update: '增量', retain: '沿用全域判断', replan: '重选探针', withdraw: '撤回' };
const changes = { 'initial-build': '首次', scope: '入口', revision: '版本', pin: '版本写法', actions: '动作', environment: '环境',
  requirement: '要求', basis: '派生观察', observation: '观测', prices: '代价', horizon: '步数', initial: '初态', budget: '预算' };
const verdict = { safe: '满足', bad: '存在反例', mixed: '结论不同', unknown: '未知' };

function print({ id, scope, receipt, work, reading, movement, gaps, allBlockedSafe, changes: delta }) {
  const { adapter, solver } = work;
  const mode = work.mode === 'withdraw' && !receipt.certificate ? '无可用证书' : modes[work.mode];
  console.log(id, scope.repo + '@' + scope.revision.slice(0, 7), delta.map(name => changes[name]).join('、') || '相同输入', mode);
  if (!receipt.certificate) {
    console.log('  未知，未签发证书。' + receipt.reason);
    return;
  }
  const { safe, bad, unknown, states } = receipt.counts;
  const blocked = allBlockedSafe === null ? '' : '，其中满足但全阻塞 ' + allBlockedSafe;
  console.log(`  ${states} 个起点，满足 ${safe}，有反例 ${bad}，未知 ${unknown}${blocked}。另计可达未知 ${gaps.unknown.starts}`);
  if (movement) console.log(`  对齐 ${movement.joined}，失去保证 ${movement.lost}，取得保证 ${movement.gained}，` +
    `新增未知路径的起点 ${movement.newGap}，不再可达未知 ${movement.closedGap}`);
  if (adapter?.transitions) {
    const t = adapter.transitions, m = adapter.monitor;
    console.log(`  转移复用 ${t.reused}、重算 ${t.computed}，要求复用 ${m.reused}、重算 ${m.computed}`);
  }
  if (adapter?.native) {
    const n = adapter.native, m = adapter.model;
    console.log(`  模型复用 ${m.reusedCells} 格、重算 ${m.computedCells} 格。归档双轮观察 ${n.targetPaired}，上版可引用 ${n.priorEligible}，撤回 ${n.priorRejected}`);
  }
  if (solver) {
    const { bad, unknown } = solver.distances;
    console.log(`  距离行未重查，反例 ${bad.reused}，未知 ${unknown.reused}。条件搜索` +
      (solver.projection.reused ? '沿用' : '计算 ' + solver.projection.masksEvaluated + ' 种字段组合'));
  }
  if (reading) console.log(`  限定初态后，${reading.compatible} 个相容起点，${verdict[reading.decision]}，保证至 ${reading.guaranteedThrough} 步`);
}

export async function main(args) {
  const flags = ['audit', 'json', 'details', 'inputs', 'stream', 'verify', 'measure', 'help'];
  const { values, positionals } = parseArgs({ args, allowPositionals: true,
    options: Object.fromEntries(flags.map(name => [name, { type: 'boolean' }])) });
  if (values.help) { console.log(help); return; }
  if (values.verify || values.measure) {
    assert.equal(args.length, 1, help);
    const { verify, measure } = await import('./audit.mjs');
    if (values.verify) return verify();
    console.log(JSON.stringify(await measure(), null, 2));
    return;
  }
  assert(!(values.json && values.details) && positionals.length <= 1, help);
  const advance = createSession({ audit: values.audit, details: values.details });
  if (values.stream) {
    assert(!positionals.length && !values.inputs, help);
    const reader = createInterface({ input: process.stdin, crlfDelay: Infinity });
    let rows = 0;
    try {
      for await (const line of reader) {
        if (line.trim() === '') continue;
        console.log(JSON.stringify(await advance(parseContract(line, 128_000))));
        rows++;
      }
    } finally { reader.close(); }
    assert(rows > 0, '维护输入为空');
    return;
  }
  const steps = series(positionals[0] ?? 'history');
  if (values.inputs) {
    assert(!(values.audit || values.json || values.details), help);
    for (const step of steps) console.log(JSON.stringify(step));
    return;
  }
  const results = [];
  for (const step of steps) {
    const row = await advance(step);
    if (values.json || values.details) results.push(row);
    else print(row);
  }
  if (results.length) console.log(JSON.stringify(results));
  else {
    if (values.audit) console.log('逐步全量对照一致，共 ' + steps.length + ' 次。');
    console.log('判断限于已登记的模型和环境。本轮只查封存证据，没有新执行原件。');
  }
}
