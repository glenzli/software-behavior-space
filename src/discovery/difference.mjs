import { score } from './rules.mjs';

const minus = (xs, ys) => Object.keys(xs).filter((x) => !Object.hasOwn(ys, x));
const status = (r, k) =>
  r.pre.enabled.includes(k) ? 'enabled' : r.pre.disabled.includes(k) ? 'disabled' : 'absent';
const key = (r) => JSON.stringify(r.path);

export function compare(old, next, a, b, audit) {
  const left = a.inventory.actions,
    right = b.inventory.actions;
  const common = Object.keys(left).filter((k) => Object.hasOwn(right, k));
  const edited = common.filter((k) => left[k].shape !== right[k].shape);
  const oldRows = new Map(old.rows.map((r) => [key(r), r]));
  const pairs = next.rows.filter((r) => oldRows.has(key(r))).map((r) => [oldRows.get(key(r)), r]);
  const changed = {},
    reused = {};
  for (const k of common) {
    reused[k] = score(a.access.rules[k]?.table, audit(next, k, 'access', false));
    for (const [x, y] of pairs) {
      const p = status(x, k),
        q = status(y, k);
      if (p !== q || x.effects[k]?.layers !== y.effects[k]?.layers) {
        changed[k] = {
          path: [...x.path, k],
          before: p,
          after: q,
          wroteBefore: x.effects[k]?.layers ?? null,
          wroteAfter: y.effects[k]?.layers ?? null,
        };
        break;
      }
    }
  }
  const fieldsAdded = minus(next.fields, old.fields),
    fieldsGone = minus(old.fields, next.fields);
  const transfer = Object.fromEntries(
    ['total', 'correct', 'wrong', 'unknown'].map((field) => [
      field,
      Object.values(reused).reduce((n, r) => n + r[field], 0),
    ]),
  );
  return {
    from: a.ref,
    to: b.ref,
    added: minus(right, left),
    gone: minus(left, right),
    fieldsAdded,
    fieldsGone,
    common: common.length,
    edited,
    commonPaths: pairs.length,
    changed,
    missed: Object.keys(changed).filter((k) => !edited.includes(k)),
    transfer,
    reused,
  };
}
