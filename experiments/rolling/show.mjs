import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { get } from '../blind/ledger.mjs';
import { specs } from '../blind/cases.mjs';
import { codec } from '../../src/versions/space.mjs';
import { archive, loadBase } from './record.mjs';
import { first } from './shadow.mjs';
import { restore, simulate } from './history.mjs';
import { metrics } from './score.mjs';

const file = (name) => JSON.parse(readFileSync(join(archive, name + '.json')));
const manifest = file('manifest'),
  frozen = loadBase(archive, manifest.initial);
const ticks = get(archive, 'ticks', manifest.ticks),
  online = get(archive, 'online', manifest.online),
  audit = get(archive, 'audit', manifest.audit);
const args = process.argv.slice(3),
  finish = args.includes('--finish');
const [version, module = 'layout', item, idx] = args.filter((s) => s !== '--finish');
const t = Number(version) - first;
const follow = get(archive, 'followup', manifest.followup);
const method = finish ? 'finish-sbs' : 'sbs';
function overview() {
  const { all } = metrics({ frozen, entries: online.logs, audit }, ticks);
  const names = {
    sbs: 'SBS 原方案',
    triples: '三元',
    quads: '四元',
    'finish-sbs': '补充 · 当版复查',
    'finish-triples': '三元加复查（模拟）',
    'finish-quads': '四元加复查（模拟）',
  };
  console.log(
    'Shadow',
    first,
    '→',
    first + frozen.refs.length - 1,
    '每版筛选和排版各',
    frozen.paths.length,
    '条候选',
  );
  console.table(
    Object.keys(names).map((m) => {
      const x = all.methods[m];
      return {
        方法: names[m],
        回归路径: x.paths,
        当版失效: x.hits + '/' + all.events,
        额外报警: x.extra,
        新增条件格: x.unknownSolved + '/' + all.newCells,
        末版未复现: x.finalBadPaths,
      };
    }),
  );
  console.log('出现实际变化的版本');
  for (const x of ticks.filter((x) => x.different)) {
    const result = x.methods[method];
    console.log(
      first + x.t,
      x.ref.slice(0, 8),
      x.module,
      '新增失效',
      x.actual.invalid.length,
      '首轮',
      result.seed,
      '补未知',
      result.frontier,
      '复查',
      result.recheck,
      '未复现',
      result.wrongPaths + result.unknownPaths,
    );
  }
  console.log('指定版本查看增量，例 npm run sbs -- rolling 651 layout path 3731 --finish');
}
function inspect() {
  if (!Number.isInteger(t) || t < 0 || t >= frozen.refs.length || !Object.hasOwn(specs, module))
    throw Error('版本 551–651，组件 filter 或 layout');
  const c = codec(specs[module]);
  const log = finish ? follow.models[module] : get(archive, 'models', manifest.models)[module];
  const model = restore(log, t);
  const tick = ticks.find((r) => r.module === module && r.t === t);
  const alarm = finish
    ? follow.alarms.find((r) => r.module === module && r.t === t)
    : online.logs.find((r) => r.module === module && r.t === t)?.tests.sbs.report;
  console.log(first + t, frozen.refs[t], module, finish ? '揭盲后补充方案' : '原方案');
  console.log(
    '图内转移',
    model.edges.size,
    '条件规则',
    Object.keys(model.rules).length,
    '当版实测转移',
    [...model.checked.values()].filter((v) => v === t).length,
  );
  if (tick) {
    const r = tick.methods[method];
    console.log(
      '首轮',
      r.seed,
      '补未知',
      r.frontier,
      '同动作复查',
      r.recheck,
      '增/改/退',
      r.added,
      r.altered,
      r.retired,
    );
    console.log(
      '全查后发现图预测错误',
      r.wrongPaths,
      '缺边',
      r.unknownPaths,
      '未通过的规则',
      r.failedRules,
    );
    if (!item) {
      console.log('当版证伪', r.hits, '迟到或不吻合', r.stale, '漏报', r.missed);
      console.log('新条件格正确补齐', r.unknownSolved, '/', tick.actual.newCells);
    }
  }
  if (!item) return;
  if (item === 'path') {
    const k = Number(idx),
      path = frozen.paths[k];
    if (!path) throw Error('路径编号 0–4095');
    const check = audit.checks.find((x) => x.module === module && x.t === t);
    const actual = t ? get(archive, check.traces, check.traces)[k] : frozen.groups[module].old[k];
    console.log('路径', k, path);
    for (const [i, s] of simulate(c, model, path).entries()) {
      if (s.unknown) {
        console.log('第', i + 1, '步缺边', s.key);
        break;
      }
      const mismatches = [];
      for (const [j, f] of c.spec.fields.entries()) {
        const v = actual[(i + 1) * c.width + j];
        if (s.values[j] !== v) mismatches.push(f + ' 预测 ' + s.values[j] + '，实测 ' + v);
      }
      console.log(
        i + 1,
        s.action,
        '上次实测',
        first + s.checked,
        '上次写入',
        first + s.changed,
        mismatches.join(' / ') || '与全查一致',
      );
    }
    return;
  }
  const rule = model.rules[item];
  if (!rule) throw Error('规则名无效');
  const old = t ? restore(log, t - 1).rules[item] : null;
  for (const [label, r] of [
    ['上版', old],
    ['更新后', rule],
  ])
    if (r) console.log(label, item, '前置字段', r.features, '格数', Object.keys(r.entries).length);
  for (const [what, w] of [
    ['反例', alarm?.invalid[item]],
    ['未知', alarm?.unknown[item]],
  ])
    if (w) {
      const actions = [...frozen.paths[w.k].slice(0, w.step)].map((x) => c.spec.actions[x]);
      console.log(
        what,
        '路径',
        w.k,
        actions.join(' → '),
        '原预测',
        w.expected ?? '未覆盖',
        '实测',
        w.actual,
      );
      console.log(
        '前置状态',
        Object.fromEntries(c.spec.features.map((f, i) => [f, Number(w.pre.split(',')[i])])),
      );
    }
}
if (!version) overview();
else inspect();
