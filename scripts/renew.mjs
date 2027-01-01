import { main } from '../experiments/renew/cli.mjs';

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error('SBS 已停止维护，当前输入未发放证书。' + error.message);
  process.exitCode = 1;
}
