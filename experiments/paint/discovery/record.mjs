import { snapshot } from './source.mjs';
import { driver } from './driver.mjs';
import { collect } from './collect.mjs';
import { deeper, extend, matrix } from './challenge.mjs';
import { rowButton } from './queries.mjs';
import { carry } from './persistence.mjs';
import assert from 'node:assert/strict';

export async function record(ref) {
  const repo = snapshot(ref),
    v = collect(repo);
  const d = driver(repo);
  if (v.sites.some((s) => s.bound[rowButton])) {
    v.extension = extend(d, v, rowButton);
    v.deeper = deeper(d);
  }
  v.matrix = matrix(d);
  v.carry = await carry(d, v);
  assert.deepEqual(repo.provenance(), v.source);
  return v;
}
