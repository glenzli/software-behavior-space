import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hash } from '../blind/native.mjs';
import { get, put, digest } from '../blind/ledger.mjs';
import { paths, calibration, held, suffix } from './cases.mjs';
import { contracts } from './external.mjs';
export const here = import.meta.dirname,
  evidence = join(here, 'evidence');
export const read = (dir, name) => JSON.parse(readFileSync(join(dir, name + '.json'), 'utf8'));
export const write = (dir, name, value) =>
  writeFileSync(join(dir, name + '.json'), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
export { put, get, digest };
const fixed = [
  'protocol.md',
  'native.mjs',
  'probe.cpp',
  'source.mjs',
  'cases.mjs',
  'external.mjs',
  'challenge.mjs',
  'update.mjs',
  'tape.mjs',
  'online.mjs',
  'capture.mjs',
  'archive.mjs',
  '../propagation/cases.mjs',
  '../blind/native.mjs',
  '../blind/ledger.mjs',
  '../../src/refinement/learn.mjs',
];
export function design() {
  return {
    code: Object.fromEntries(fixed.map((k) => [k, hash(readFileSync(join(here, k)))])),
    cases: digest({ paths, calibration, held, suffix, contracts }),
  };
}
