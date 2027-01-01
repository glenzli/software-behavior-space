import { main, redact } from '../experiments/refinement/check.mjs';

try {
  await main();
} catch (error) {
  process.stderr.write('SBS refine: ' + redact(error.message) + '\n');
  process.exitCode = 1;
}
