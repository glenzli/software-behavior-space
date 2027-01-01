const command = process.argv[2];
if (command === 'transfer') {
  await import('../experiments/transfer/cli.mjs');
} else if (command === 'maintain') {
  await import('../experiments/maintenance/cli.mjs');
} else if (command === 'prospective') {
  await import('../experiments/prospective/cli.mjs');
} else if (command === 'behavior') {
  await import('../experiments/behavior/show.mjs');
} else if (command === 'quotient') {
  await import('../experiments/async/quotient-cli.mjs');
} else if (command === 'interleave') {
  await import('../experiments/async/mixed-cli.mjs');
} else if (command === 'prove') {
  await import('../experiments/async/proof-cli.mjs');
} else if (command === 'compose') {
  await import('../experiments/async/compose-cli.mjs');
} else if (command === 'async') {
  await import('../experiments/async/show.mjs');
} else if (command === 'contract') {
  await import('../experiments/async/contract-cli.mjs');
} else if (command === 'propagation' && process.argv[4] === 'changes') {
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
  npm run sbs -- transfer list | verify [id] | explain <id> | ir <id> | capture <id> | law | frame
  npm run sbs -- maintain list | verify [id] | explain <id> | capture <id> | bench <id> | proof [--lean] | replay <id> <certificate.json> | policy | reach
  npm run sbs -- prospective list | freeze | plan --freeze <file> | run <dir> --seal <sha> | audit <dir> --seal <sha> | verify [dir] | archive <dir> --seal <sha> | all | proof [--lean]
  npm run sbs -- behavior [store [步数 [动作集合]] | diff | mask | proof | ir 对象 方法名]
  npm run sbs -- async [提交编号 [操作前缀]]
  npm run sbs -- interleave [353|493 [操作串]]
  npm run sbs -- quotient [353|493 [长度 [条件串]]]
  npm run sbs -- compose [353|493 [深度 [操作串]]]
  npm run sbs -- prove [验收策略 公开记录.json [记录编号]]
  npm run sbs -- contract latest|first|both|missing [提交编号 [操作串 [held|returned] | --export] | --file 记录.json]
  npm run sbs -- propagation [更新版号 [changes [--json] | path 路径编号 | edge 边编号]]
  npm run sbs -- blind [list | 目标编号 [动作.字段 | path 路径编号]]
  npm run sbs -- rolling [版本号 [layout | filter] [动作.字段 | path 路径编号]] [--finish]`);
} else {
  await import('./paint.mjs');
}
