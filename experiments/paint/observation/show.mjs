import { archive, raw, refs } from './study.mjs';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const r = raw(archive, refs[1]),
  s = JSON.parse(readFileSync(resolve(archive, 'summary.json'), 'utf8')).a506f02;
const pattern = (bits) => [0, 1, 2].map((i) => (bits & (1 << i) ? '■' : '·')).join(' ');
const log = console.log;
log('Paint a506f02   12 × 12   白色 ■   透明 ·');
const keys = ['now', 'clear', 'brush', 'undo', 'undoThenBrush'];
const headings = ['当前', '去蒙版', '补画', '撤销', '撤销后补画'];
for (const [i, j] of [
  [0, 64],
  [0, 8],
  [0, 1],
]) {
  const [a, b] = [i, j].map((k) => r.data.rows[k]);
  log();
  log('两条历史     底图    蒙版    旧蒙版');
  for (const [label, x] of [
    ['甲', a],
    ['乙', b],
  ])
    log(label, '        ', pattern(x.p), ' ', pattern(x.m), ' ', pattern(x.h));
  for (const [index, k] of keys.entries())
    log(headings[index], pattern(a[k]), a[k] === b[k] ? '=' : '≠', pattern(b[k]));
}
log();
log('512 条历史按所问结果区分');
for (const [k, title] of [
  ['display', '当前'],
  ['saved', '重开后继续编辑'],
  ['one', '加撤销'],
  ['two', '再加撤销后补画'],
])
  log(title, s.pixels.minimal[k].entries, '类');
const { prior, full } = r.data.capacity;
for (const v of [prior, full])
  log(
    '编辑记录',
    v.state.edits,
    '重开',
    pattern(v.loaded.view),
    '再减一笔',
    v.next.ok ? '接受' : '拒绝',
    pattern(v.after),
  );
log('同预算补测两张图后，未判断像素数的均值');
for (const [name, method] of Object.entries(s.acquisition.summary))
  log(name, method.find((x) => x.k === 2).unknown.toFixed(1), '/', s.acquisition.perTest);
