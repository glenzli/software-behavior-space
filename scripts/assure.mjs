import { main } from '../experiments/assurance/cli.mjs';

try { await main(); }
catch (error) {
  process.stderr.write('SBS assurance: ' + error.message.replace(/\/(?:Users|home|private|tmp|Volumes)\/\S+/g, '<work>') + '\n');
  process.exitCode = 1;
}
