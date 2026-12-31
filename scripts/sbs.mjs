const command = process.argv[2];
if (command === 'shadow') {
  await import('../experiments/shadow/show.mjs');
} else if (command === '--help' || command === 'help') {
  console.log(`软件行为空间 · Software Behavior Space (SBS)
  npm run sbs -- mask | list | diff [--ref=a506f02]
  npm run sbs -- action <动作> | impact <字段> | replay <操作序列>
  npm run sbs -- shadow [路径编号 | bridge]`);
} else {
  await import('./paint.mjs');
}
