import assert from 'node:assert/strict';
import { checkRetry, verifyRetry } from '../../src/retry/contract.mjs';
import { checkConflict } from '../../src/retry/conflict.mjs';
import { refine } from '../../src/retry/refine.mjs';
import { checkRenaming } from '../../src/retry/rename.mjs';
import { readJSON, readProgram } from './verify.mjs';

const commands = { analyze: checkRetry, refine, rename: checkRenaming, conflict: checkConflict };
const help = 'node experiments/retry/cli.mjs <analyze|verify|refine|rename|conflict> <ir-or-extraction.json> <contract-or-query.json> [--check result.json]';

function main([command, input, query, flag, evidence, ...rest]) {
  if (command === undefined || command === '--help') { process.stdout.write(help + '\n'); return; }
  assert((Object.hasOwn(commands, command) || command === 'verify') && input && query && !rest.length
    && (command === 'verify' ? flag === '--check' && evidence : flag === undefined || flag === '--check' && evidence), help);
  const { ir, options, basis } = readProgram(input);
  const contract = readJSON(query);
  if (command === 'verify') {
    process.stdout.write(JSON.stringify({ basis, ...verifyRetry(ir, contract, readJSON(evidence), options) }) + '\n');
    return;
  }
  const result = commands[command](ir, contract, options);
  if (flag === '--check') assert.deepEqual(result, readJSON(evidence), '结论、反例或输入摘要复算不符');
  process.stdout.write(JSON.stringify(flag ? { seal: result.seal, verified: true, basis } : result, null, flag ? 0 : 2) + '\n');
}

try { main(process.argv.slice(2)); }
catch (error) {
  process.stderr.write('SBS retry: ' + error.message + '\n');
  process.exitCode = 1;
}
