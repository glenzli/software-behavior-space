import { evidence, read } from './archive.mjs';
import { nodes, routes } from './online.mjs';
import { history } from './replay.mjs';
import { business, differing, validity, errors } from './score.mjs';
import { parents } from './lineage.mjs';
import { paths } from './cases.mjs';

const [version, kind, index, ...extra] = process.argv.slice(3);
const summary = read(evidence, 'summary');
const actor = { s: '选择', c: '比较', d: '对决' };
const item = summary.rows.find((r) => r.n === Number(version));
const i = Number(index);
const label = (key) => key.replace(/^([scd])\./, (_, id) => actor[id] + '.');
const show = (x) => JSON.stringify(x);
if (
  extra.length ||
  (version && (!item || !item.flow)) ||
  (kind &&
    (!Number.isInteger(i) || i < 0 || !(kind === 'path' ? routes[i] : kind === 'edge' && i && nodes[i])))
) {
  throw Error('用法 npm run sbs -- propagation [更新版号 [path 0..255 | edge 1..2147]]');
}

if (!item) {
  const { sum, reused } = summary;
  console.table(
    summary.rows.slice(1).map((r) => ({
      版本: r.n,
      改动: r.changes.map((k) => actor[k]).join('、') || '无',
      失效: r.invalid,
      传播命中: r.flow.propagated,
      未改组件命中: r.flow.unchanged,
      复查: r.totals.slice.paid,
      合并后: r.reduced,
      仅按源码错边: r.totals.direct.bad,
      传播后错边: r.totals.slice.bad,
    })),
  );
  console.log(
    '十次更新共命中',
    sum.totals.slice.hit,
    '/',
    sum.invalid,
    '条失效证据。合并相同检查点和操作后实测',
    reused.slice.count,
    '步，同口径全查',
    reused.full.count,
    '步。',
  );
  console.log('查看一次跨组件传播  npm run sbs -- propagation 642 path 4');
} else if (!kind) {
  const { slice, direct } = item.totals;
  console.log(item.n, item.sha, '  文件变化', item.changes.map((k) => actor[k]).join('、') || '无');
  console.log(
    '方法或声明变化',
    slice.code,
    '条，命中',
    slice.codeHit,
    '条。输入变化另查',
    slice.input,
    '条，命中',
    slice.inputHit,
    '条。',
  );
  console.log(
    '只按源码滚动还剩',
    direct.bad,
    '条错边。字段传播后剩',
    slice.bad,
    '条。未改组件中有',
    item.flow.unchanged,
    '条由传播命中的失效证据。',
  );
  for (const [key, n] of Object.entries(item.flow.matrix))
    console.log(
      key.replace(/[scd]/g, (k) => actor[k]),
      n,
    );
  console.log('同版合并相同操作与检查点后实测', item.reduced, '步。');
} else {
  for await (const { prior, current } of history(evidence, { until: item.n })) {
    if (current.n !== item.n) continue;
    const model = current.models.slice,
      old = prior.models.slice;
    const path = kind === 'path' ? i : routes.findIndex((r) => r.includes(i));
    console.log(prior.n, '→', current.n, '  路径', path, paths[path].family);
    const steps = [];
    for (const id of routes[path]) {
      const { op } = nodes[id],
        why = model.reasons[id];
      const t = validity(prior, current, id);
      const before = business(prior.truth.states[id]),
        after = business(current.truth.states[id]);
      const fields = differing(before, after);
      const from = parents(id, old, model);
      steps.push({
        边: id,
        操作: label(op),
        原因: !why
          ? '沿用 ' + model.edges[id].checked
          : why.cause === 'code'
            ? '源码'
            : '来自 ' + from.map((v) => v.writer).join(','),
        旧证据: t.invalid ? '失效' : '适用',
        仅按源码: errors(current.models.direct, current.truth, id).wrong ? '有误' : '一致',
        更新后: errors(model, current.truth, id).wrong ? '有误' : '一致',
      });
      if (kind === 'edge' && i === id) {
        const view = (state) => Object.fromEntries(fields.map((k) => [k, state[k]]));
        console.log('实际调用与尝试入口', model.edges[id].calls.map(label).join('、'));
        if (why?.cause === 'code') console.log('改动', why.keys.map(label).join('、'));
        for (const { writer, fields } of from)
          console.log(
            '来源',
            writer,
            writer ? label(nodes[writer].op) : '初态',
            fields.map(label).join('、'),
          );
        console.log('全查业务差异', show(view(before)), '→', show(view(after)));
        console.log('返回', show(old.edges[id].reply), '→', show(model.edges[id].reply));
        console.log('同步事件', show(old.edges[id].events), '→', show(model.edges[id].events));
        console.log('照用旧补丁会写错的字段', t.wrong.map(label).join('、') || '无');
        break;
      }
    }
    console.table(steps);
    console.log('来源编号表示这些候选字段在新旧任一历史中的最近写入边。沿用后的数字是上次实测版。');
  }
}
