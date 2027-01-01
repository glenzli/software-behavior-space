import { read, evidence } from './archive.mjs';
import { history } from './replay.mjs';
import { infer, specification, apply } from './operators.mjs';
import { countWords } from './compose.mjs';
import { automorphisms, weak } from './symmetry.mjs';
import { pattern } from '../../src/contracts/symmetry.mjs';
const n = Number(process.argv[3] ?? 493),
  depth = Number(process.argv[4] ?? 5);
if (![353, 493].includes(n) || !Number.isInteger(depth) || depth < 1 || depth > 100)
  throw Error('expected 353 or 493 and depth 1..100');
const actual = Array.from(history(evidence, { until: n })).at(-1).actual;
const machine = infer(actual.mapped),
  spec = specification();
const stats = read(evidence, 'benchmark').find((r) => r.n === n);
const calc = countWords(spec, machine, depth);
console.log('模型计算 · 第', n, '版，深度', depth, '，两种固定时序。未结请求在末尾补一次等待。');
console.log('实现动作表', machine.table.size, '条，忽略时序时冲突', machine.overlap.length, '处');
console.log('组合数', calc.total, '，与最新查询规则不符', calc.fail, '，计算的状态对转移', calc.visits);
const bench = stats.depths.find((d) => d.depth === depth);
if (bench) console.log('该深度实测核对', bench.size, '条，动作表预测错误', bench.diffs, '条。');
else console.log('超过原生实测的深度上限 5，不能推断真实实现已通过。');
const script = process.argv[5];
if (script) {
  const items = ['held', 'returned'].map((schedule) => ({ script, schedule }));
  if (!/^[ABCDX][ABCDX!]*!$/.test(script) || script.includes('!!') || script.length > 101)
    throw Error('expected a legal script ending with !');
  console.table(
    items.map((item) => ({
      时序: item.schedule,
      预期: apply(spec, [item])[0],
      推算: apply(machine, [item])[0],
    })),
  );
  for (const types of [weak, stats.types]) {
    console.log(
      '可互换对象',
      types.map((g) => g.join('')).join(' / '),
      ' · 对称变换',
      automorphisms(machine, types).length,
      '种 · 代表',
      pattern(script, types).value,
    );
  }
}
