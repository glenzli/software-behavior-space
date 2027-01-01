import { evidence, read, get } from './archive.mjs';
import { design } from './contract.mjs';
import { records } from './mixed.mjs';
import { orders } from './orders.mjs';
import { predict } from '../../src/contracts/continuations.mjs';
const n = Number(process.argv[3] ?? 353),
  script = process.argv[4] ?? 'ABA!';
if (![353, 493].includes(n) || !/^[ABX][ABX!]{0,99}!$/.test(script) || script.includes('!!'))
  throw Error('expected 353|493 and closed ABX! script');
const { fits } = read(evidence, 'mixed').find((r) => r.n === n);
const model = fits.active.model;
console.log(n, '只看公开记录，主动查询', fits.active.train, '条，推断状态', model.rows.length, '个。');
console.log('大写表示操作后保持，小写表示放行后台，! 处理回调。');
console.log('固定时序训练后缺少的操作', fits.fixed.model.missing);
console.log('模型对各时序的判断', orders(design(), model, script));
const audit = new Map();
for (const b of read(evidence, 'mixed-runs').batches.filter((b) => b.n === n)) {
  const rows = records(b.depth, get(evidence, 'mixed-' + n + '-' + b.depth, b.hash));
  for (const r of rows) if (r.word.toUpperCase() === script) audit.set(r.word, r.observations);
}
if (audit.size)
  console.table(
    [...audit].map(([word, obs]) => ({
      时序: word,
      推算: predict(model, word).at(-1)[2] || '空',
      原件: obs.at(-1)[2] || '空',
    })),
  );
else console.log('操作串超过实测范围。');
