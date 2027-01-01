import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';
import { canonicalJSON } from '../src/transfer/challenge.mjs';
import { capture, audit, bindTools, probe } from '../experiments/commitment/capture.mjs';
import { problems, issue, check, summary } from '../src/commitment/certificate.mjs';

const base = new URL('../experiments/commitment/', import.meta.url);
function load(file, limit = 512000) {
  const stat = statSync(file);
  assert(stat.isFile() && stat.size <= limit, 'INVALID_INPUT');
  const bytes = readFileSync(file);
  const raw = bytes.toString('utf8');
  assert(bytes.length <= limit && Buffer.from(raw).equals(bytes), 'INVALID_ENCODING');
  const value = JSON.parse(raw);
  // Round-trip the small string/boolean/integer dialect, including key order.
  // This rejects duplicate keys before any values enter the evidence chain.
  const compact = raw.replace(/"(?:\\.|[^"\\])*"|\s+/g, s => s[0] === '"' ? s : '');
  assert.equal(compact, JSON.stringify(value), 'AMBIGUOUS_JSON');
  return value;
}

async function main() {
  const options = Object.fromEntries(['case', 'request', 'check', 'proof', 'live', 'archive', 'timing', 'probe']
    .map(k => [k, { type: ['case', 'request', 'check', 'probe'].includes(k) ? 'string' : 'boolean' }]));
  const { tokens, values: args } = parseArgs({ options, tokens: true });
  const version = args.case;
  assert(['book1', 'book2'].includes(version) && tokens.length === Object.keys(args).length
    && !(args.probe !== undefined && (args.live || args.proof || args.timing))
    && !(args.proof && args.check !== undefined)
    && (!args.archive || (args.live && !args.proof && args.check === undefined && args.request === undefined)),
  'INVALID_ARGUMENTS');
  const times = {};
  let start = performance.now();
  function mark(stage) {
    const end = performance.now();
    times[stage] = Number((end - start).toFixed(2));
    start = end;
  }
  const fresh = args.live ? await capture(version, mark) : null;
  if (args.archive) return fresh;
  const doc = audit(version, load(new URL('receipts/' + version + '.json', base)));
  if (fresh) assert.equal(fresh.seal, doc.seal, 'REPLAY_DIVERGED');
  mark('auditArchive');
  const tools = bindTools(['certificate', 'decision', 'check', 'observation']
    .map(name => 'src/commitment/' + name + '.mjs'));
  const request = load(args.request ?? new URL('recovery.json', base), 8192);
  let proof;
  if (args.check !== undefined) {
    proof = load(args.check);
    mark('readProof');
  } else {
    const { solve } = await import('../src/commitment/decision.mjs');
    const cases = problems(doc, request);
    mark('buildProblems');
    proof = issue(doc, request, tools, cases, solve);
    mark('solveAndIssue');
  }
  check(doc, request, tools, proof);
  mark('checkProof');
  if (args.timing) console.error(JSON.stringify({ version, runtime: process.version, ms: times }));
  if (args.proof) return proof;
  const report = summary(doc, proof);
  if (args.probe !== undefined) return probe(doc, proof, report.verdicts, args.probe);
  return { ...report, fresh: Boolean(fresh) };
}

try {
  console.log(canonicalJSON(await main()));
} catch (e) {
  // Node may append a multiline comparison to the supplied assertion label.
  const reason = [e.code, e.message?.split('\n', 1)[0]]
    .find(s => s !== 'ERR_ASSERTION' && /^[A-Z][A-Z0-9_]{0,80}$/.test(s));
  console.log(canonicalJSON({ checked: false, liveRuntime: 'UNKNOWN', status: 'UNKNOWN', reason: reason ?? 'UNQUALIFIED' }));
  process.exitCode = 2;
}
