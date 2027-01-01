import { evidence, verify, fresh } from './archive.mjs';
const flags = new Set(process.argv.slice(2));
for (const flag of flags)
  if (!['--lean', '--source', '--capture'].includes(flag)) throw Error('unknown option ' + flag);
const dir = flags.has('--capture') ? fresh() : evidence;
const result = verify(dir, {
  lean: flags.has('--lean') && !flags.has('--capture'),
  source: flags.has('--source'),
});
console.log(result.audit);
console.log(
  '增量与完整建图一致，首次发现失效用了',
  result.update.attempt.evaluated,
  '次动作求值，修正后重算',
  result.update.work.evaluated,
  '/',
  result.update.total,
);
console.log('IR、投影、反例和前置条件复算通过。');
console.log(result.source ? '已重新编译并核对原件的翻译。' : '源码采用存档。');
console.log(
  result.lean || flags.has('--capture')
    ? '已复验 Lean 和两组证明负对照。'
    : '仅比对 Lean 生成片段、证明文件和存档摘要。',
);
if (flags.has('--capture')) console.log('新采集目录', dir);
