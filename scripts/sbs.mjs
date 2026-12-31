const command = process.argv[2];
if (command === 'propagation' && process.argv[4] === 'changes') {
  const { display } = await import('../experiments/propagation/changes.mjs');
  const { evidence } = await import('../experiments/propagation/archive.mjs');
  if (process.argv.length > 5 && (process.argv[5] !== '--json' || process.argv.length !== 6))
    throw Error('用法 npm run sbs -- propagation <更新版号> changes [--json]');
  await display(evidence, Number(process.argv[3]), process.argv[5] === '--json');
} else if (command === 'propagation') {
  await import('../experiments/propagation/show.mjs');
} else if (command === 'rolling') {
  await import('../experiments/rolling/show.mjs');
} else if (command === 'blind') {
  await import('../experiments/blind/show.mjs');
} else if (command === 'shadow') {
  await import('../experiments/shadow/show.mjs');
} else if (command === '--help' || command === 'help') {
  console.log(`软件行为空间 · Software Behavior Space (SBS)
  npm run sbs -- mask | list | diff [--ref=a506f02]
  npm run sbs -- action <动作> | impact <字段> | replay <操作序列>
  npm run sbs -- shadow [路径编号 | bridge]
  npm run sbs -- propagation [更新版号 [changes [--json] | path 路径编号 | edge 边编号]]
  npm run sbs -- blind [list | 目标编号 [动作.字段 | path 路径编号]]
  npm run sbs -- rolling [版本号 [layout | filter] [动作.字段 | path 路径编号]] [--finish]`);
} else {
  await import('./paint.mjs');
}
