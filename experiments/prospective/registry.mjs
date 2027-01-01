import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { jsonDigest } from '../../src/transfer/challenge.mjs';

const root = new URL('../../', import.meta.url);
const adapterIDs = ['typescript', 'deck'];
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const programFiles = [
  'src/prospective/plan.mjs', 'src/prospective/records.mjs',
  'experiments/prospective/core.mjs', 'experiments/prospective/registry.mjs', 'experiments/prospective/cli.mjs',
  'src/transfer/challenge.mjs', 'scripts/sbs.mjs', 'package.json',
];

async function adapterHashes(id) {
  assert(adapterIDs.includes(id), '未知适配器');
  const base = new URL(`experiments/prospective/${id}/`, root);
  const source = {};
  async function visit(path, prefix) {
    for (const entry of (await readdir(path, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const name = prefix + entry.name;
      assert(!entry.isSymbolicLink(), '适配器封存不接受符号链接');
      if (entry.isDirectory()) await visit(new URL(entry.name + '/', path), name + '/');
      else if (entry.isFile() && /\.(?:mjs|cjs|js|ts|tsx|rs|py|toml|lock|json|cpp|hpp|h|c)$/.test(entry.name)) {
        source[name] = sha256(await readFile(new URL(entry.name, path)));
      }
    }
  }
  await visit(base, '');
  assert(Object.hasOwn(source, 'adapter.mjs'), '适配器尚未提供冻结入口');
  return source;
}

export async function codeIdentity(config) {
  const program = Object.fromEntries(await Promise.all(programFiles.map(async (path) =>
    [path, sha256(await readFile(new URL(path, root)))])));
  const adapters = Object.fromEntries(await Promise.all([...new Set(config.pairs.map(({ adapter }) => adapter))]
    .map(async (id) => [id, await adapterHashes(id)])));
  const protocol = sha256(await readFile(new URL('./protocol.md', import.meta.url)));
  return { interpreter: jsonDigest(program), program, adapters, protocol };
}

export async function loadAdapter(id) {
  assert(adapterIDs.includes(id), '未知适配器');
  const adapter = await import(new URL(`./${id}/adapter.mjs`, import.meta.url));
  assert(typeof adapter.prepare === 'function', id + ' 缺少 prepare');
  return adapter;
}

export const project = fileURLToPath(root);
