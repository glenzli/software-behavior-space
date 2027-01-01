import { read, evidence } from './archive.mjs';
import { compactConflict, checkLength } from './quotients.mjs';
import { assignments } from '../../src/contracts/decision.mjs';
const n = Number(process.argv[3] ?? 353);
const length = process.argv[4] ?? '3';
const restrict = process.argv[5];
if (![353, 493].includes(n) || !/^\d{1,30}$/.test(length))
  throw Error('expected 353|493 and nonnegative length (up to 30 digits)');
const result = read(evidence, 'quotients');
const info = result.versions.find((r) => r.n === n);
console.log('第', n, '版 · 仅对学得的有限表求解。');
const names = {
  transaction: '整次请求，返回查询名',
  finished: '窗口结束时是否完成',
  results: '再看是否有结果',
  owner: '再看显示谁',
  public: '所有步骤的三个读数',
};
console.table(
  Object.entries(info.views).map(([name, v]) => ({
    视角: names[name],
    取商前: v.start,
    细化: v.sizes.join(' → '),
    与另一版共用: result.shared.views.includes(name) ? '是' : '否',
  })),
);
console.log('从初态出发，恰好', length, '个动作，含窗口，只收已结清的合法执行。');
const labels = {
  always: '全部符合',
  sometimes: '有反例也有正例',
  never: '必然失败',
  unreachable: '没有这种执行',
};
for (const [k, { certificate }] of Object.entries(info.claims)) {
  const v = checkLength(certificate, length);
  console.log(names[k], labels[v.kind], v.products, '次关系合成');
}
console.log(
  '连续提交，最后统一等待。模型归纳规则为',
  info.policy.fits === 'always'
    ? '显示最后一笔'
    : '显示末次提交前最近放行点之后的第一笔。此前未放行则显示第一笔',
);
if (BigInt(length) > 0 && BigInt(length) <= 1024n) {
  const count = Number(length);
  const model = read(evidence, 'mixed').find((r) => r.n === n).fits.active.model;
  const { graph } = compactConflict(model, count);
  const { total, matched } = assignments(graph, restrict);
  console.log(
    count,
    '次连续提交后再等一次。固定末次查询名，异常',
    matched,
    '/',
    total,
    '，布尔决策图内部节点',
    graph.nodes.length - 2,
  );
  if (info.patterns[count] && count <= 5) {
    console.log('每步两位，首位 1 表示与末次查询不同，次位 1 表示放行。最后一步只有放行位。* 不限。');
    console.log('未加额外限制的极小充分条件', info.patterns[count].patterns);
  }
} else if (restrict !== undefined) throw Error('condition bits require 1..1024 submissions');
