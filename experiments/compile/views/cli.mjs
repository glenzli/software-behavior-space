import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseContract } from '../../../src/compile/constraints.mjs';
import { verifyDirectory } from '../verify.mjs';
import { analyzeViews } from './analyze.mjs';

function cli([archive, ...options]) {
  const usage = 'node experiments/compile/views/cli.mjs <archive> [--seal <plan SHA-256>] [--check <views.json>]';
  assert(archive && options.length % 2 === 0, usage);
  const flags = new Map();
  for (let index = 0; index < options.length; index += 2) {
    const flag = options[index];
    assert((flag === '--seal' || flag === '--check') && !flags.has(flag), usage);
    flags.set(flag, options[index + 1]);
  }
  const results = analyzeViews(verifyDirectory(archive, flags.get('--seal')));
  if (flags.has('--check')) {
    const previous = parseContract(readFileSync(flags.get('--check'), 'utf8'));
    assert.deepEqual(previous, results, '观察结论、见证或来源封存复算不符');
    process.stdout.write(JSON.stringify({ plan: results.plan, seal: results.seal, cases: results.cases.length }) + '\n');
  } else process.stdout.write(JSON.stringify(results, null, 2) + '\n');
}

try { cli(process.argv.slice(2)); }
catch (error) {
  process.stderr.write('SBS compile views: ' + error.message + '\n');
  process.exitCode = 1;
}
