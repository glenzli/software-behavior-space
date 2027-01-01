import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  auditPlan, diagnosticsPath, freezeCohort, planCohort, runPlan, summarize,
} from './engine.mjs';
import { hashes, readArtifact, verifyDirectory } from './verify.mjs';
import { parseContract } from '../../src/compile/constraints.mjs';
import { solveContract } from '../../src/compile/obligations.mjs';

const usage = [
  'node experiments/compile/cli.mjs contract <contract.json>',
  'node experiments/compile/cli.mjs freeze <cohort.json>',
  'node experiments/compile/cli.mjs plan <cohort.json>',
  'node experiments/compile/cli.mjs plan --freeze <directory-or-freeze.json>',
  'node experiments/compile/cli.mjs run <directory> --seal <plan SHA-256>',
  'node experiments/compile/cli.mjs audit <directory> --seal <plan SHA-256>',
  'node experiments/compile/cli.mjs verify <directory> [--seal <plan SHA-256>]',
].join('\n');

function saveResult(output) { process.stdout.write(JSON.stringify(output, null, 2) + '\n'); }

function location(file) {
  return path.basename(file) === 'freeze.json' ? path.dirname(path.resolve(file)) : path.resolve(file);
}

async function cli([stage, name, ...rest]) {
  if (stage === undefined || stage === '--help') {
    process.stdout.write(usage + '\n');
    return;
  }
  assert(name && ['contract', 'freeze', 'plan', 'run', 'audit', 'verify'].includes(stage), usage);
  if (stage === 'contract') {
    assert(!rest.length, usage);
    const contract = parseContract(readFileSync(name, 'utf8'));
    saveResult(solveContract(contract, undefined, { cells: 4096, native: 0 }));
  } else if (stage === 'freeze') {
    assert(!rest.length, usage);
    const { directory, freeze } = await freezeCohort(name);
    saveResult({ directory: diagnosticsPath(directory), ...summarize({ freeze }) });
  } else if (stage === 'plan') {
    assert(name === '--freeze' ? rest.length === 1 : !rest.length, usage);
    const directory = name === '--freeze' ? location(rest[0]) : (await freezeCohort(name)).directory;
    const plan = await planCohort(directory);
    saveResult({ directory: diagnosticsPath(directory), ...summarize({ freeze: readArtifact(directory, 'freeze'), plan }) });
  } else {
    const expected = rest[1];
    assert((stage === 'verify' && !rest.length) || (rest.length === 2 && rest[0] === '--seal' && hashes.test(expected)), usage);
    const directory = path.resolve(name);
    if (stage === 'run') await runPlan(directory, expected);
    if (stage === 'audit') await auditPlan(directory, expected);
    saveResult({ directory: diagnosticsPath(directory), ...summarize(verifyDirectory(directory, expected)) });
  }
}

try { await cli(process.argv.slice(2)); }
catch (error) {
  process.stderr.write('SBS compile: ' + error.message + '\n');
  process.exitCode = 1;
}
