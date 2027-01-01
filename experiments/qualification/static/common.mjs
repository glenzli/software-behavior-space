import { createHash } from 'node:crypto';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';

export const format = 'sbs.qualification-static/1';
export const identifier = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
export const fileName = /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*\.ts$/;
export const validFile = file => typeof file === 'string' && file.length <= 512 && fileName.test(file)
  && file.split('/').every(part => part !== '.' && part !== '..');
export const sha = text => createHash('sha256').update(text).digest('hex');

export class Refusal extends Error {}

export function need(condition, reason) {
  if (!condition) throw new Refusal(reason);
}

export function fingerprint(declaration) {
  const { line, fingerprint: prior, ...definition } = declaration;
  return jsonDigest(definition);
}
