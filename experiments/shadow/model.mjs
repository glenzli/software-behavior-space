import { certify, train } from '../../src/versions/transfer.mjs';
import { collisions, distinguish } from '../../src/observation/separate.mjs';
import { cases, path, ids, target } from './cases.mjs';

const post = ['target', 'other', 'job', 'listed'];
const fields = { retry: [...post, 'offer', 'admit'], cancel: post, recover: post };
function features(c, before) {
  const { target, other, job, retryable } = before;
  // Never hand the rule the retry list or the code of the worker fixture.
  return { target, other, job, retryable, gap: c.gap, slot: c.slot, from: c.from, to: c.to };
}
export function project(data) {
  const inputs = cases.map((c, k) => ({
    k,
    q: c.query,
    path: path(c),
    features: features(c, data[k].before),
  }));
  const outputs = data.map((r) => ({ ...r.after, offer: r.before.listed, admit: r.accepted }));
  return { inputs, outputs };
}
export function fit(data) {
  const { inputs, outputs } = project(data);
  const { rules } = train(inputs, outputs, fields);
  return rules;
}
export function audit(rules, data) {
  const { inputs, outputs } = project(data);
  const result = certify(inputs, outputs, fields, rules);
  return {
    valid: Object.values(result).filter((r) => r.valid).length,
    total: Object.keys(result).length,
    result,
  };
}

export function separate(data) {
  const cohort = ids.filter((id) => cases[id].query === 'retry');
  const rows = cohort.map((id) => ({
    ...features(cases[id], data[id].before),
    admit: data[id].accepted,
    id,
  }));
  const conflict = {};
  for (const key of ['job', 'target', 'target+retryable']) {
    const result = collisions(rows, key.split('+'), ['admit']);
    conflict[key] = { ...result, witness: result.witness?.map((i) => rows[i].id) ?? null };
  }
  const train = rows.filter(({ id }) => {
    const c = cases[id];
    return c.slot === 0 && c.from === 80 && c.to === 92 && c.outcomes[1] === 'ok';
  });
  const test = rows.filter((r) => !train.includes(r));
  const candidates = Object.keys(features(cases[0], data[0].before));
  const rule = distinguish(train, test, [], candidates, ['admit']);
  const jobFirst = distinguish(
    train,
    test,
    [],
    ['job', ...candidates.filter((k) => k !== 'job')],
    ['admit'],
  );
  const noFlag = distinguish(
    train,
    test,
    [],
    candidates.filter((k) => k !== 'retryable'),
    ['admit'],
  );
  return { conflict, train: train.length, heldOut: test.length, rule, jobFirst, noFlag };
}

export function contract(data) {
  const violations = {};
  function check(id, key, predicate) {
    if (!predicate) (violations[key] ??= []).push(id);
  }
  let claims = 0,
    offered = 0,
    denied = 0,
    stale = 0,
    savedReceipts = 0;
  const cancellation = {};
  data.forEach((r, i) => {
    const c = cases[i],
      a = r.after,
      b = r.before;
    check(i, 'snapshot', r.same && a.frozen && b.frozen);
    check(i, 'receipts', r.receipts);
    savedReceipts += c.outcomes.filter((o) => o === 'ok').length;
    if (c.query !== 'retry') return;
    if (b.listed) offered++;
    if (r.accepted) claims++;
    else denied++;
    check(i, 'sameOffer', r.accepted === b.listed);
    check(i, 'sibling', r.untouched);
    check(
      i,
      'admission',
      r.accepted
        ? a.target === 'preparing' && a.attempt === b.attempt + 1 && !a.listed
        : r.noWrite && a.attempt === b.attempt,
    );
    if (
      (c.gap === 'cancel' && ['conflict', 'interrupt'].includes(target(c))) ||
      (c.gap === 'recover' && target(c) === 'interrupt')
    ) {
      stale++;
      check(i, 'stale', !r.accepted);
    }
    if (c.gap === 'cancel') {
      const entry = (cancellation[target(c)] ??= { total: 0, accepted: 0, offered: 0 });
      entry.total++;
      entry.accepted += Number(r.accepted);
      entry.offered += Number(b.listed);
    }
  });
  return { violations, claims, offered, denied, stale, savedReceipts, cancellation };
}
