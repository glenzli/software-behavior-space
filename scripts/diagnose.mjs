import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseContract } from '../src/compile/constraints.mjs';
import { presets } from '../experiments/diagnosis/questions.mjs';
import { consult, issue, loadData, named, verifyEnvelope } from '../experiments/diagnosis/workflow.mjs';

const fromFile = path => parseContract(readFileSync(path === '-' ? 0 : path, 'utf8'), 5_000_000);

async function main([op, ...args]) {
  if (op === '--list' && !args.length) return presets;
  if (['--verify', '--measure', '--replay'].includes(op) && !args.length) {
    const suite = await import('../experiments/diagnosis/measure.mjs');
    if (op === '--measure') return suite.measure();
    if (op === '--replay') return suite.replay();
    return suite.verify();
  }
  assert(op, '使用 --list 查看预设');
  const saved = op === '--check' ? fromFile(args.shift()) : null;
  const request = saved ? saved.request : op === '--request' ? fromFile(args.shift()) : named(op);
  const data = await loadData(request.source);
  const output = saved ? verifyEnvelope(saved, data) : issue(request, data);
  if (args[0] === '--issue' && args.length === 1 && !saved) return output.envelope;
  const readings = args[0] === '--read' && args.length === 2 ? parseContract(args[1], 32_768) : [];
  assert(!args.length || (args.length === 2 && args[0] === '--read'), '只接受 --issue 或 --read JSON');
  return { request, binding: output.envelope.binding, ...consult(output, readings) };
}

try {
  console.log(JSON.stringify(await main(process.argv.slice(2)), null, 2));
} catch (error) {
  const rejected = error.code === 'SBS_DIAGNOSE_BUDGET';
  console.error(JSON.stringify({ status: rejected ? 'budget-exceeded' : 'rejected', reason: error.message }));
  process.exitCode = 1;
}
