import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { get } from './ledger.mjs';
import { archive, readStudy, cohorts, totals, compare } from './study.mjs';
import { firstDifferences } from './divergence.mjs';
import { specs, frame, unpack } from './cases.mjs';
import { lookup } from '../../src/refinement/table.mjs';

const manifest = JSON.parse(readFileSync(join(archive, 'manifest.json')));
const study = readStudy(archive, manifest.audit);
const [arg, ruleId] = process.argv.slice(3);
const names = { filter: '筛选', layout: '排版' };
const kinds = { history: '主组', terminal: '终点', control: '旧版', mutation: '变异' };
const subject = (t) =>
  [t.i, names[t.module], kinds[t.kind], t.ref.slice(0, 8), t.edit ? '第 ' + t.edit.line + ' 行' : '']
    .join(' ')
    .trim();
function overview() {
  const { history, mutation, distinct } = cohorts(study.cases);
  for (const [label, rows] of [
    ['历史主组', history],
    ['历史轨迹去重', distinct],
    ['单点变异，单列', mutation],
  ]) {
    const s = totals(rows);
    console.log(label, '可比', s.n, '有变化', s.positive, '失效规则', s.failures, '失效格', s.cells);
    console.table(
      Object.fromEntries(
        Object.entries(s.scores).map(([k, v]) => [
          k,
          {
            路径: v.paths,
            动作: v.paths * 6,
            报警目标: v.alerted,
            命中规则: v.hit,
            漏报: s.failures - v.hit,
            误报: v.fp,
            命中格: v.cells,
            含诊断毫秒: Math.round(v.totalMs),
          },
        ]),
      ),
    );
  }
  console.log('失效按组件、快照、动作和字段计。比较同一组旧约束，不判断设计对错。');
  console.log(
    '未判',
    study.cases
      .filter((t) => t.failure)
      .map(subject)
      .join(' / '),
  );
  console.log('列举目标用 npm run sbs -- blind list，查看规则用 npm run sbs -- blind 35 wide.overflow');
}
function explain(t, rows, k) {
  const path = study.frozen.paths[k];
  if (!path) throw Error('路径编号须在 0 到 4095 之间');
  const old = unpack(t.module, path, t.group.old[k]);
  const now = unpack(t.module, path, rows[k]);
  console.log(
    '全查路径',
    k,
    '选中它的方法',
    Object.keys(t.p.tests)
      .filter((m) => t.group.plans[0][m].includes(k))
      .join(' ') || '无',
  );
  for (const [j, { q, features, after }] of now.entries()) {
    console.log('第', j + 1, '步', q);
    for (const f of specs[t.module].fields) {
      const rule = t.group.rules[q + '.' + f],
        p = lookup(rule, features);
      const before = old[j].after[f];
      if (p.known && p.value === after[f] && before === after[f]) continue;
      console.log(
        ' ',
        f,
        '同路径旧值',
        before,
        '新值',
        after[f],
        !p.known ? '旧键未知' : p.value === after[f] ? '符合条件规则' : '旧规则失效，预测 ' + p.value,
      );
    }
  }
}
function details(t, id) {
  if (!t) throw Error('目标编号无效，使用 blind list 查看');
  console.log(subject(t), t.ref);
  if (t.failure) {
    console.log('原盲测不可判', t.failure);
    return;
  }
  const { summary } = t.a;
  const rows = get(archive, t.a.traces, t.a.traces);
  if (id === 'path') return explain(t, rows, Number(process.argv[5]));
  const first = firstDifferences(t.module, study.frozen.paths, t.group.old, rows);
  const direct = new Set(first.flatMap((x) => x.ids));
  const tests = t.p.tests;
  if (!id) {
    console.log(
      '已证伪',
      summary.broken.length,
      '失效格',
      summary.cells,
      '未知读数',
      summary.unknown,
      '初始差异',
      summary.initial,
    );
    for (const key of summary.broken) {
      const found = Object.keys(tests).filter((m) => tests[m].result.witnesses[key]);
      console.log(key, direct.has(key) ? '可为首次分歧' : '仅出现在后续', found.join(' ') || '仅全查');
    }
    console.log('未被 SBS 找到的规则', compare(t, 'sbs').miss);
    return;
  }
  const rule = t.group.rules[id];
  if (!rule) throw Error('旧版没有这条规则');
  const w = tests.sbs.result.witnesses[id] ?? summary.witnesses[id];
  console.log(id, '前置字段', rule.features, '已知格', Object.keys(rule.entries).length);
  if (!w) {
    console.log('全查没有已知键反例，存在未知键', summary.unknownIds.includes(id));
    return;
  }
  const { k, step, key, expected, actual } = w;
  const actions = [...study.frozen.paths[k]].map((x) => specs[t.module].actions[x]);
  console.log('见证来自', tests.sbs.result.witnesses[id] ? 'SBS' : '全查补获', '路径', k, '第', step, '步');
  console.log(actions.slice(0, step).join(' → '));
  console.log('前置状态', Object.fromEntries(rule.features.map((name, i) => [name, key[i]])));
  console.log(
    '旧规则预测',
    expected,
    '实测',
    actual,
    '同路径旧版实测',
    frame(t.module, t.group.old[k], step)[id.split('.')[1]],
  );
  console.log('此路径最早分歧在第', first[k].step, '步', first[k].ids.join(' '));
  console.log(
    '命中的方法',
    Object.keys(tests)
      .filter((m) => tests[m].result.witnesses[id])
      .join(' '),
  );
}
if (!arg) overview();
else if (arg === 'list')
  for (const t of study.cases.toSorted(
    (a, b) => a.module.localeCompare(b.module) || a.ordinal - b.ordinal,
  )) {
    console.log(
      subject(t),
      t.failure
        ? '不可判'
        : t.a.summary.broken.length
          ? 'SBS ' + compare(t, 'sbs').hit + '/' + t.a.summary.broken.length
          : '全查未见失效',
    );
  }
else details(study.cases[Number(arg)], ruleId);
