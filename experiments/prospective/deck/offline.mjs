import assert from 'node:assert/strict';
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { sha } from './source.mjs';

export const rustixVersion = '1.1.5';

function closure(lock) {
  const parsed = lock.split('\n[[package]]\n').slice(1).map(stanza => ({
    name: stanza.match(/^name = "([^"]+)"$/m)[1],
    version: stanza.match(/^version = "([^"]+)"$/m)[1],
    checksum: stanza.match(/^checksum = "([0-9a-f]{64})"$/m)?.[1],
    deps: [...stanza.matchAll(/^ "([^"]+)",$/gm)].map(match => match[1]),
  }));
  const selected = new Map();
  function visit(spec) {
    const [name, version] = spec.split(' ');
    const entries = parsed.filter(entry => entry.name === name && (!version || version === entry.version));
    assert.ok(entries.length === 1 && entries[0].checksum, 'unique cached lock entry: ' + spec);
    const entry = entries[0];
    const key = name + ' ' + entry.version;
    if (selected.has(key)) return;
    selected.set(key, entry);
    entry.deps.forEach(visit);
  }
  visit('rustix ' + rustixVersion);
  return [...selected.values()];
}

export function externalDependencies(lock) {
  return closure(lock).map(({ name, version, checksum }) => ({ name, version, checksum }));
}

function sparsePath(name) {
  if (name.length < 3) return join(String(name.length), name);
  if (name.length === 3) return join('3', name[0], name);
  return join(name.slice(0, 2), name.slice(2, 4), name);
}

export async function cargoHome(work, lock) {
  const root = join(process.env.CARGO_HOME ?? join(homedir(), '.cargo'), 'registry');
  const indexName = (await readdir(join(root, 'index'))).find(name => name.startsWith('index.crates.io-'));
  assert.ok(indexName, 'local sparse Cargo cache is required for the staging probe');
  const sourceIndex = join(root, 'index', indexName);
  const local = join(work, 'cargo-home');
  const index = join(local, 'registry', 'index', indexName);
  const cache = join(local, 'registry', 'cache', indexName);
  await mkdir(index, { recursive: true });
  await mkdir(cache, { recursive: true });
  await copyFile(join(sourceIndex, 'config.json'), join(index, 'config.json'));
  const packages = closure(lock);
  for (const name of new Set(packages.map(entry => entry.name))) {
    const path = join('.cache', sparsePath(name));
    await mkdir(dirname(join(index, path)), { recursive: true });
    await copyFile(join(sourceIndex, path), join(index, path));
  }
  for (const { name, version, checksum } of packages) {
    const file = name + '-' + version + '.crate';
    const body = await readFile(join(root, 'cache', indexName, file)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (!body) continue;
    assert.equal(sha(body), checksum, 'archive checksum for ' + file);
    await writeFile(join(cache, file), body);
  }
  return local;
}
