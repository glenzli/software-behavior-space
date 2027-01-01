import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const direct = {
  blake3: '1.8.5',
  rusqlite: '0.40.1',
  serde: '1.0.229',
  serde_json: '1.0.151',
  thiserror: '2.0.19',
};
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function closure(lock) {
  const byName = new Map();
  const packages = new Map();
  for (const stanza of lock.split('\n[[package]]\n').slice(1)) {
    const name = stanza.match(/^name = "([^"]+)"$/m)[1];
    const version = stanza.match(/^version = "([^"]+)"$/m)[1];
    const checksum = stanza.match(/^checksum = "([0-9a-f]{64})"$/m)?.[1];
    const dependencies = Array.from(stanza.matchAll(/^ "([^"]+)",$/gm), match => match[1]);
    packages.set(name + ' ' + version, { name, version, checksum, dependencies });
    byName.set(name, [...(byName.get(name) ?? []), version]);
  }
  const selected = new Map();
  function visit(ref) {
    const [name, version, ...rest] = ref.split(' ');
    assert.deepEqual(rest, []);
    const alternatives = byName.get(name);
    assert.ok(version || alternatives?.length === 1, 'ambiguous local Cargo.lock entry: ' + ref);
    const id = name + ' ' + (version ?? alternatives[0]);
    if (selected.has(id)) return;
    const item = packages.get(id);
    assert.ok(item?.checksum, 'expected registry package: ' + id);
    selected.set(id, item);
    item.dependencies.forEach(visit);
  }
  Object.entries(direct).forEach(([name, version]) => visit(name + ' ' + version));
  return [...selected.values()];
}

function sparsePath(name) {
  if (name.length <= 2) return join(String(name.length), name);
  if (name.length === 3) return join('3', name[0], name);
  return join(name.slice(0, 2), name.slice(2, 4), name);
}

export async function configureCargo(work, lock) {
  const local = join(work, 'cargo-home');
  const global = join(process.env.CARGO_HOME ?? join(homedir(), '.cargo'), 'registry');
  const id = (await readdir(join(global, 'index'))).find(name => name.startsWith('index.crates.io-'));
  assert.ok(id, 'requires local Cargo sparse cache');
  const sourceIndex = join(global, 'index', id);
  const index = join(local, 'registry', 'index', id);
  const cache = join(local, 'registry', 'cache', id);
  await mkdir(index, { recursive: true });
  await mkdir(cache, { recursive: true });
  await copyFile(join(sourceIndex, 'config.json'), join(index, 'config.json'));
  const crates = closure(lock);
  for (const name of new Set(crates.map(crate => crate.name))) {
    const path = join('.cache', sparsePath(name));
    await mkdir(dirname(join(index, path)), { recursive: true });
    await copyFile(join(sourceIndex, path), join(index, path));
  }
  for (const { name, version, checksum } of crates) {
    const file = name + '-' + version + '.crate';
    const bytes = await readFile(join(global, 'cache', id, file)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null; // A foreign-target archive may be absent without being built.
    });
    if (bytes === null) continue;
    assert.equal(hash(bytes), checksum, 'archive checksum ' + file);
    await writeFile(join(cache, file), bytes);
  }
  return {
    ...process.env,
    TMPDIR: work,
    TMP: work,
    TEMP: work,
    CARGO_HOME: local,
    CARGO_TARGET_DIR: join(work, 'target'),
    CARGO_NET_OFFLINE: 'true',
    CARGO_BUILD_JOBS: '1',
    CARGO_INCREMENTAL: '0',
    RUST_TEST_THREADS: '1',
  };
}

export const manifest = [
  '[package]', 'name = "sbs-shadow-sqlite-slice"', 'version = "0.0.0"', 'edition = "2024"',
  '[features]', 'apply = []', 'undo = ["apply"]', 'mutants = ["undo"]',
  '[dependencies]',
  ...Object.entries(direct).map(([name, version]) => name === 'serde'
    ? 'serde = { version = "=' + version + '", features = ["derive"] }'
    : name + ' = "=' + version + '"'),
  '',
].join('\n');
