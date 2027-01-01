import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { canonicalJSON, jsonDigest } from '../src/transfer/challenge.mjs';
import { original } from '../src/closure/source.mjs';
import { extract } from '../src/closure/frontend.mjs';
import { modes } from '../src/closure/domain.mjs';
import { parseGuard, project } from '../src/closure/project.mjs';
import { certify, check } from '../src/closure/certificate.mjs';

async function read(path, limit) {
  if (path === '-') {
    const chunks = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.length;
      assert(size <= limit, 'INPUT_SIZE');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  const stat = statSync(path);
  assert(stat.isFile() && stat.size <= limit, 'INVALID_INPUT');
  const bytes = readFileSync(path);
  assert(bytes.length <= limit, 'INPUT_SIZE');
  return bytes;
}

async function main() {
  const options = Object.fromEntries(['case', 'source', 'check', 'design', 'given', 'probe', 'budget'].map(k => [k, { type: 'string' }]));
  const { values: args, tokens } = parseArgs({ options, tokens: true });
  assert(tokens.length === Object.keys(args).length, 'REPEATED_OPTION');
  const has = key => Object.hasOwn(args, key);
  assert(has('source') !== has('case') && [has('check'), has('design'), has('probe')].filter(Boolean).length <= 1
    && (!has('given') || has('design')) && has('budget') === has('probe')
    && !(args.source === '-' && args.check === '-'), 'INVALID_ARGUMENTS');
  const bytes = has('source') ? await read(args.source, 100_000) : original(args.case);
  const ir = extract(bytes);
  if (has('check')) {
    const text = (await read(args.check, 2_000_000)).toString('utf8').trim();
    const receipt = JSON.parse(text);
    assert(text === canonicalJSON(receipt), 'NON_CANONICAL_CERTIFICATE');
    return check(ir, receipt);
  }

  const { partition } = await import('../src/closure/partition.mjs');
  const doc = certify(ir, Object.fromEntries(modes.map(mode => [mode, partition(ir, mode)])));
  if (has('design')) {
    assert(modes.includes(args.design), 'UNSUPPORTED_MODE');
    const table = doc.tables[args.design];
    const guard = has('given') ? parseGuard(args.given) : {};
    const projected = project(ir, table.contract, table.rows, guard);
    assert(table.regions.primes.some(p => Object.entries(p.when).every(([k, v]) => guard[k] === v)), 'UNPROVEN_REGION');
    if (!has('given')) assert(table.designRef === jsonDigest(projected), 'CHANGED_PROJECTION');
    return projected;
  }
  if (has('probe')) {
    assert(modes.includes(args.probe) && /^(?:[1-9]|1[0-6])$/.test(args.budget), 'INVALID_PROBE');
    const { probe } = await import('../experiments/closure/probe.mjs');
    return probe(bytes, doc, args.probe, Number(args.budget));
  }
  return doc;
}

try {
  console.log(canonicalJSON(await main()));
} catch (error) {
  const reason = [error.message, error.code].find(s => typeof s === 'string' && /^[A-Z][A-Z0-9_]{0,75}$/.test(s));
  console.log(canonicalJSON({ status: 'UNKNOWN', liveRuntime: 'UNKNOWN', checked: false,
    reason: reason ?? 'UNQUALIFIED_CLOSURE' }));
  process.exitCode = 2;
}
