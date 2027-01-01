import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const roots = ['libc', 'serde', 'serde_json'];

function selectedCrates(lock) {
  const packages = new Map();
  const versionByName = new Map();
  for (const stanza of lock.split('\n[[package]]\n').slice(1)) {
    const name = stanza.match(/^name = "([^"]+)"$/m)?.[1];
    const version = stanza.match(/^version = "([^"]+)"$/m)?.[1];
    const checksum = stanza.match(/^checksum = "([0-9a-f]{64})"$/m)?.[1];
    assert.ok(name && version, 'unrecognized Cargo.lock package');
    const dependencies = Array.from(stanza.matchAll(/^ "([^"]+)",$/gm), match => match[1]);
    packages.set(name + ' ' + version, { name, version, checksum, dependencies });
    const versions = versionByName.get(name) ?? [];
    versions.push(version);
    versionByName.set(name, versions);
  }
  const selected = new Map();
  function visit(spec) {
    const [name, pinned] = spec.split(' ');
    const versions = versionByName.get(name);
    assert.ok(pinned || versions?.length === 1, 'Cargo.lock needs a unique version of ' + name);
    const id = name + ' ' + (pinned ?? versions[0]);
    if (selected.has(id)) return;
    const entry = packages.get(id);
    assert.ok(entry?.checksum, 'expected crates.io archive for ' + id);
    selected.set(id, entry);
    entry.dependencies.forEach(visit);
  }
  roots.forEach(visit);
  return [...selected.values()];
}

function sparsePath(name) {
  if (name.length <= 2) return join(String(name.length), name);
  if (name.length === 3) return join('3', name[0], name);
  return join(name.slice(0, 2), name.slice(2, 4), name);
}

// Cargo's global cache is read only. Build and cache activity stay in the case directory.
export async function prepareOfflineCargo(lock, work) {
  const cargoHome = join(work, 'cargo-home');
  const globalRegistry = join(process.env.CARGO_HOME ?? join(homedir(), '.cargo'), 'registry');
  const registryIds = await readdir(join(globalRegistry, 'index'));
  const registryId = registryIds.find(id => id.startsWith('index.crates.io-'));
  assert.ok(registryId, 'capture needs a local crates.io sparse cache');
  const globalIndex = join(globalRegistry, 'index', registryId);
  const localIndex = join(cargoHome, 'registry', 'index', registryId);
  const localCache = join(cargoHome, 'registry', 'cache', registryId);
  await mkdir(localIndex, { recursive: true });
  await mkdir(localCache, { recursive: true });
  await copyFile(join(globalIndex, 'config.json'), join(localIndex, 'config.json'));
  const crates = selectedCrates(lock);
  for (const name of new Set(crates.map(crate => crate.name))) {
    const path = join('.cache', sparsePath(name));
    await mkdir(dirname(join(localIndex, path)), { recursive: true });
    await copyFile(join(globalIndex, path), join(localIndex, path));
  }
  for (const { name, version, checksum } of crates) {
    const filename = name + '-' + version + '.crate';
    const contents = await readFile(join(globalRegistry, 'cache', registryId, filename))
      .catch(error => {
        if (error.code !== 'ENOENT') throw error;
        // Cargo may resolve a platform-specific crate without compiling it here.
        return undefined;
      });
    if (!contents) continue;
    assert.equal(sha256(contents), checksum, 'cached archive checksum for ' + filename);
    await writeFile(join(localCache, filename), contents);
  }
  return { cargoHome, direct: crates.filter(crate => roots.includes(crate.name)) };
}
