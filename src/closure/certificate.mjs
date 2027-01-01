import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha256 } from '../../experiments/recognition/judge/slices.mjs';
import { jsonDigest } from '../transfer/challenge.mjs';
import { modes, domains, contract, volume } from './domain.mjs';
import { verify } from './check.mjs';
import { project, regions } from './project.mjs';

const root = new URL('../../', import.meta.url);
const tools = [
  'scripts/closure.mjs', 'src/feedback/typescript/frontend.mjs', 'src/transfer/challenge.mjs',
  ...['bindings', 'index', 'scan'].map(name => 'experiments/recognition/ts/' + name + '.mjs'),
  ...['fixtures', 'slices'].map(name => 'experiments/recognition/judge/' + name + '.mjs'),
  ...['domain', 'partition', 'project', 'check', 'certificate', 'callers', 'frontend', 'source']
    .map(name => 'src/closure/' + name + '.mjs'),
];

function bindings() {
  return Object.fromEntries(tools.map(file => [file, sha256(readFileSync(new URL(file, root)))]));
}

function count(rows, restriction = {}) {
  const outcomes = {}, gaps = {};
  let total = 0, open = 0;
  for (const row of rows) {
    const size = Object.entries(domains).reduce((n, [key, all]) => {
      const values = restriction[key] ?? all;
      return n * (Object.hasOwn(row.when, key) ? Number(values.includes(row.when[key])) : values.length);
    }, 1);
    if (size === 0) continue;
    outcomes[row.result] = (outcomes[row.result] ?? 0) + size;
    total += size;
    if (row.gap) {
      open += size;
      gaps[row.gap] = (gaps[row.gap] ?? 0) + size;
    }
  }
  assert(total > 0);
  return { total, classified: total - open, open, outcomes, gaps, status: open ? 'UNKNOWN' : 'CLOSED_CONDITIONAL' };
}

// This is a restriction of already checked tables, not a reachability assertion.
// A plain existential search can only return a boolean under the recorded assumptions.
function callers(ir, tables) {
  const sites = ir.callers.sites.map(({ line, column, evidence, automatic }) => {
    const restriction = { automatic: [automatic], hasCurrent: [evidence !== 'ABSENT'] };
    const initial = count(tables['opaque-current'].rows, restriction);
    const mode = evidence === 'PLAIN_SOME' ? 'controlled' : 'opaque-current';
    if (evidence === 'PLAIN_SOME') restriction.current = ['yes', 'no'];
    return { line, column, evidence, initial, mode, restriction, narrowed: count(tables[mode].rows, restriction) };
  });
  return { sites, unclassifiedReferences: ir.callers.outside,
    assumption: 'Only under the once-calling stub. The some filter reads initialized plain matching records with a native array method.',
    callerReachability: 'UNKNOWN', actualCapability: 'UNKNOWN' };
}

// No partition generator is called here. Check the supplied cover, not a preferred split.
export function certify(ir, partitions) {
  const tables = {};
  for (const mode of modes) {
    const rows = partitions[mode];
    assert(Array.isArray(rows) && rows.length <= volume({}), 'INVALID_ROW_COUNT');
    verify(ir, mode, rows);
    const summary = count(rows);
    const assumptions = contract(mode);
    assert.equal(summary.total, volume({}));
    tables[mode] = { contract: assumptions, rows, summary, regions: regions(rows),
      designRef: summary.open ? null : jsonDigest(project(ir, assumptions, rows)) };
  }
  const payload = { format: 'sbs.response-cover/1', ir, tables, callers: callers(ir, tables),
    authority: 'CONDITIONAL_ON_CUT', liveRuntime: 'UNKNOWN', tools: bindings() };
  return { ...payload, seal: jsonDigest(payload) };
}

export function check(ir, receipt) {
  assert(jsonDigest(ir) === jsonDigest(receipt.ir), 'STALE_OR_DIFFERENT_SOURCE');
  const partitions = Object.fromEntries(modes.map(mode => [mode, receipt.tables[mode].rows]));
  const verified = certify(ir, partitions);
  assert(jsonDigest(receipt) === jsonDigest(verified), 'INVALID_OR_STALE_COVER');
  return { checked: true, seal: verified.seal, liveRuntime: verified.liveRuntime,
    summaries: Object.fromEntries(modes.map(mode => [mode, verified.tables[mode].summary])) };
}
