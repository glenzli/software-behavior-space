import { isDeepStrictEqual as same } from 'node:util';
import assert from 'node:assert/strict';
import { carry } from '../../src/versions/impact.mjs';
import { advance, nodes } from './online.mjs';
import { read, get, digest, design } from './archive.mjs';
import { parents } from './lineage.mjs';

// Read only the selected arm's receipts, never audit files. The shared
// initial full graph is available once, before the first update.
export async function selected(dir, version) {
  const fixed = read(dir, 'protocol'),
    online = read(dir, 'online');
  assert.equal(online.protocol, digest(fixed));
  assert.deepEqual({ code: fixed.code, workload: fixed.workload }, design());
  let previous;
  for (const { n } of fixed.versions) {
    const { runs, initial, catalog, pool } = get(dir, 'run-' + n, online.receipts[n]);
    const policy = previous ? 'slice' : 'full';
    const run = runs[policy];
    let i = 0;
    const { model, queries, checks } = await advance(policy, previous, catalog, initial, n, async (jobs) =>
      jobs.map((job) => {
        assert.equal(job.id, run.checks[i]);
        return pool[run.receipts[i++]];
      }),
    );
    assert.equal(queries, run.queries);
    assert.deepEqual(checks, run.checks);
    if (n === version && previous) return { previous, model };
    previous = model;
  }
  throw Error('expected an update version');
}

export function classify(previous, model, id) {
  const { op, parent } = nodes[id],
    reason = model.reasons[id];
  const old = previous.edges[id],
    edge = model.edges[id];
  if (!reason) return { status: 'inferred', checked: edge.checked };
  const predicted = carry(model.states[parent], old.patch);
  const fields = Object.keys(predicted).filter((k) => predicted[k] !== model.states[id][k]);
  const reply = old.reply !== edge.reply,
    events = !same(old.events, edge.events);
  return {
    status: fields.length || reply || events ? 'expired' : 'confirmed',
    id,
    op,
    wasChecked: old.checked,
    checked: edge.checked,
    fields,
    reply,
    events,
    reason,
    parents: parents(id, previous, model),
  };
}

export function classifyAll(previous, model) {
  const counts = { expired: 0, confirmed: 0, inferred: 0 };
  const changes = [];
  for (let id = 1; id < nodes.length; id++) {
    const info = classify(previous, model, id);
    counts[info.status]++;
    if (info.status === 'expired') changes.push(info);
  }
  return { counts, changes };
}

export async function display(dir, version, json) {
  const { previous, model } = await selected(dir, version);
  const { counts, changes } = classifyAll(previous, model);
  if (json) {
    console.log(JSON.stringify({ version, counts, changes }));
    return;
  }
  console.log(
    '第',
    version,
    '个提交。实测确认失效',
    counts.expired,
    '条，复查后仍适用',
    counts.confirmed,
    '条，未复查沿用',
    counts.inferred,
    '条。',
  );
  const groups = new Map();
  for (const { op, id, reason } of changes) {
    if (!groups.has(op)) groups.set(op, { 操作: op, 源码: 0, 输入: 0, 示例边: id });
    groups.get(op)[reason.cause === 'input' ? '输入' : '源码']++;
  }
  if (groups.size) console.table([...groups.values()]);
}
