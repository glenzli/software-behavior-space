import { main } from '../experiments/region/cli.mjs';

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error('SBS 未发放区域证书。' + error.message);
  process.exitCode = 1;
}
