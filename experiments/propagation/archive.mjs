import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { hash } from '../blind/native.mjs';
import { get, put, digest } from '../blind/ledger.mjs';
import { paths, deck } from './cases.mjs';
import { nodes } from './online.mjs';

export const here = import.meta.dirname;
export const evidence = join(here, 'evidence');
const fixed = [
  'protocol.md',
  'cases.mjs',
  'source.mjs',
  'probe.cpp',
  'Harness.qml',
  'native.mjs',
  'online.mjs',
  'audit.mjs',
  'archive.mjs',
  'capture.mjs',
  '../blind/native.mjs',
  '../blind/ledger.mjs',
  '../../src/versions/impact.mjs',
];
export function design() {
  return {
    code: Object.fromEntries(fixed.map((file) => [file, hash(readFileSync(join(here, file)))])),
    workload: digest({ deck, paths, nodes }),
  };
}
export function write(dir, name, obj) {
  writeFileSync(join(dir, name + '.json'), JSON.stringify(obj, null, 2) + '\n', { flag: 'wx' });
}
export function read(dir, name) {
  return JSON.parse(readFileSync(join(dir, name + '.json'), 'utf8'));
}
export { get, put, digest };
