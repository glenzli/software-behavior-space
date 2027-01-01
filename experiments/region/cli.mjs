import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { parseContract } from '../../src/compile/constraints.mjs';
import { assess, build, presets, readRequest, receipt, sample } from './workflow.mjs';
import { horizonProfile, inspectReading } from './readings.mjs';

const usage = `node scripts/region.mjs [${presets.join('|')} | --request FILE]
  [--horizon N] [--raw] [--at '{"canUndo":true,"canRedo":true}' | --curve]
  [--budget 0..20] [--fresh [--audit]] [--json | --receipt]
node scripts/region.mjs --verify
默认只用 SBS 证据。--raw 关掉历史动作派生观察。--at 只限制起点读数。
--curve 在同一份历史图上由距离重判 0 至 N 步，合并计数不变的时限。
探针按全域选取。--fresh 需本地固定源码，--audit 额外运行预热的完整布尔表。
--receipt 输出本次证据摘要和可选原件记录，--json 还包括完整模型证书。`;

const literal = value => JSON.stringify(value);
const word = actions => {
  const runs = [];
  for (const action of actions) {
    if (runs.at(-1)?.action === action) runs.at(-1).count++;
    else runs.push({ action, count: 1 });
  }
  return runs.map(({ action, count }) => action + (count > 1 ? '×' + count : '')).join(' → ');
};
const showTerms = terms => terms.map(([key, value]) => key + '=' + literal(value)).join(' 且 ') || '无需额外条件';
const names = { safe: '满足', mixed: '有不同答案', bad: '有反例', unknown: '未知' };
const count = row => `${row.safe} 满足，${row.bad} 有反例，${row.unknown} 未知`;

function printResult({ source, reason, certificate, plan, reading, proof, native, receipt, curve, allBlockedSafe, skipped }) {
  if (source) console.log(`${source.repo} ${source.revision.slice(0, 10)} ${source.entry ?? 'ProjectHistory'}`);
  if (!certificate) { console.log('无法声明，' + reason); return; }
  const { counts, coverage, local, projections, query } = certificate;
  console.log(`模型中每个起点的全部 ≤${query.horizon} 步前缀，共 ${counts.states} 个起点，${count(counts)}`);
  if (proof) {
    console.log(`上面的输入格共代表 ${proof.admittedInputs} 个输入，逐格检查一条合同轨迹。`);
    if (proof.counts.contractConflicts) console.log('其中合同自身冲突的格数', proof.counts.contractConflicts);
  }
  if (allBlockedSafe !== null) console.log('满足的起点中，所有命令都被拒绝的有', allBlockedSafe);
  if (skipped.length) console.log('部分普通动作会提前终止，未据此派生观察', skipped.join(', '));
  for (const row of curve ?? []) {
    const span = row.from === row.through ? row.from : row.from + '–' + row.through;
    console.log(`  ${span} 步  ${count(row)}，另计可达未知边的起点 ${row.withUnknownPath}`);
  }
  console.log(`仅读 ${query.observe.join(', ') || '空集'}，能保证 ${coverage.safe} 个起点，${coverage.mixed} 个落在答案混合的组`);
  receipt.basis.forEach((name, index) => console.log(`stable${index} 表示重复 ${name} 至多 ${query.horizon} 步未改变上述读数`));
  console.log('全域判定的最低成本字段组合', projections.leastCost.map(item => item.fields.join(' + ') || '空集').join(' 或 ') || '无解');
  console.log(`局部充分条件共 ${local.conditions.length} 条，满足任一条即可，覆盖 ${local.covered} 个起点`);
  const sorted = [...local.conditions].sort((a, b) => b.covered - a.covered || a.cost - b.cost);
  for (const guard of sorted.slice(0, 10)) console.log('  ' + showTerms(guard.terms) + '，覆盖 ' + guard.covered);
  if (sorted.length > 10) console.log('  其余条件及删除见证见 --json');
  if (reading) {
    console.log(`给定读数相容 ${reading.compatible} 个起点，${count(reading.counts)}，${names[reading.decision]}，可保证至第 ${reading.guaranteedThrough} 步`);
    for (const [kind, first] of Object.entries(reading.first)) {
      if (first) console.log(`  ${names[kind]}  ${first.id}  ${word(first.word)}`);
    }
    const alternatives = reading.possiblePermits.alternatives;
    if (alternatives.length) {
      console.log('  最低代价补充条件共', alternatives.length, '组，示例', alternatives.slice(0, 4).map(showTerms).join(' 或 '));
    }
  }
  console.log('依据全域模型选择的探针', plan.probes.length);
  for (const probe of plan.probes.slice(0, 4)) console.log('  ' + probe.id + '  ' + word(probe.word));
  if (counts.unknown || certificate.distances.some(row => row.unknown !== null && row.unknown <= query.horizon)) {
    const gap = plan.unresolved.unknown;
    console.log('能走到未知边的起点', gap.starts, '个，包含另有反例的起点。首个缺口', gap.examples[0]?.reason);
  }
  if (native) {
    console.log('本轮原件', native.status, native.reason ?? '', native.timing ?? native.preparation ?? '');
    if (native.excluded) console.log('缺少可执行的环境，未复采的探针数', native.excluded);
  }
  console.log('以上限于声明的模型和原件观察，完整应用仍未知。');
}

function integer(value) {
  assert(/^(0|[1-9][0-9]{0,2})$/.test(value), '需要非负整数');
  return Number(value);
}

export async function main(args) {
  const flag = { type: 'boolean' }, arg = { type: 'string' };
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    request: arg, horizon: arg, raw: flag, at: arg, budget: arg, fresh: flag, audit: flag,
    json: flag, receipt: flag, verify: flag, help: flag, curve: flag,
  } });
  if (values.help) { console.log(usage); return; }
  if (values.verify) {
    assert(args.length === 1, '复验单独运行');
    const { verify } = await import('./verify.mjs');
    return verify();
  }
  assert(positionals.length <= 1 && !(values.request && positionals.length), usage);
  assert(!(values.receipt && (values.json || values.at !== undefined || values.curve)), usage);
  assert(!(values.curve && values.at !== undefined), usage);
  const req = readRequest(positionals[0] ?? 'buttons', values.request);
  if (values.horizon !== undefined) req.query.horizon = integer(values.horizon);
  if (values.raw) {
    assert.equal(req.source, 'history', '仅历史图具有派生观察');
    req.basis = [];
  }
  if (values.audit) assert(values.fresh && req.source === 'compiled' && req.input.case === 'shadow_warmup', usage);
  const budget = integer(values.budget ?? '4');
  const ctx = await build(req);
  const result = assess(ctx, budget);
  const packet = { receipt: receipt(ctx, result, budget) };
  if (!values.receipt) {
    const blocked = new Set(ctx.entirelyBlocked);
    const allBlockedSafe = ctx.entirelyBlocked ?
      result.certificate.distances.filter(row => row.verdict === 'safe' && blocked.has(row.id)).length : null;
    Object.assign(packet, result, { request: req, source: ctx.source, proof: ctx.proof,
      skipped: ctx.skipped ?? [], allBlockedSafe });
    if (values.curve) packet.curve = horizonProfile(ctx, result.certificate);
    if (values.at !== undefined) packet.reading = inspectReading(ctx, result.certificate, parseContract(values.at, 4096));
  }
  if (values.fresh) {
    packet.native = await sample(ctx, result.plan, values.audit);
    if (!['verified', 'matched'].includes(packet.native.status)) process.exitCode = 2;
  }
  if (values.receipt || values.json) console.log(JSON.stringify(packet));
  else printResult(packet);
}
