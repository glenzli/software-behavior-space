import { main } from '../experiments/assurance/evaluate.mjs';

try {
  if (!main()) process.exitCode = 1;
} catch (error) {
  process.stderr.write('SBS evaluate: ' + error.message.replace(/\/(?:Users|home|private|tmp|Volumes)\/\S+/g, '<work>') + '\n');
  process.exitCode = 1;
}
