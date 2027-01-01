import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { digest, write } from '../source.mjs';

const manifest = new URL('../../../paint/native/Cargo.toml', import.meta.url);
const lock = new URL('../../../paint/native/Cargo.lock', import.meta.url);
const probe = new URL('./probe.rs', import.meta.url);
const scenarios = ['incomplete-prefix', 'head-directory', 'legacy-directory', 'success'];

function isolatedCargoCache(work, lockBytes) {
  const origin = process.env.CARGO_HOME ?? path.join(os.homedir(), '.cargo');
  const indexes = readdirSync(path.join(origin, 'registry', 'index'));
  const registry = indexes.find(name => name.startsWith('index.crates.io-')
    && existsSync(path.join(origin, 'registry', 'index', name, 'config.json')));
  assert(registry, 'missing cached crates.io sparse index');
  const copy = (relative, optional = false) => {
    const source = path.join(origin, relative);
    if (!optional || existsSync(source)) write(work, relative, readFileSync(source));
  };
  const index = path.join('registry', 'index', registry);
  copy(path.join(index, 'config.json'));
  for (const entry of lockBytes.toString().split('[[package]]')) {
    if (!entry.includes('source = "registry+https://github.com/rust-lang/crates.io-index"')) continue;
    const [, name] = /^name = "([a-z0-9_-]+)"$/m.exec(entry);
    const [, version] = /^version = "([a-zA-Z0-9.+-]+)"$/m.exec(entry);
    const shard = name.length < 3 ? [String(name.length)] :
      name.length === 3 ? ['3', name[0]] : [name.slice(0, 2), name.slice(2, 4)];
    copy(path.join(index, '.cache', ...shard, name), true);
    copy(path.join('registry', 'cache', registry, name + '-' + version + '.crate'), true);
  }
  return work;
}

export function capturePublication(work, sources, payload) {
  assert(path.isAbsolute(work));
  const prefix = Buffer.from(payload.prefixHex, 'hex');
  assert.equal(digest(prefix), payload.prefixSha256);
  const crate = path.join(work, 'crate');
  const lockBytes = readFileSync(lock);
  const rustSource = readFileSync(probe);
  const cargoHome = isolatedCargoCache(path.join(work, 'cargo-home'), lockBytes);
  write(crate, 'Cargo.toml', readFileSync(manifest));
  write(crate, 'Cargo.lock', lockBytes);
  write(crate, 'src/main.rs', rustSource);
  const prefixSha256 = payload.prefixSha256;
  const targets = [];
  for (const { id, revision, store } of sources) {
    const raw = write(crate, id + '/recovery_store.rs', store);
    const env = { ...process.env, CARGO_HOME: cargoHome, PAINT_MAINTENANCE_STORE_RS: raw, CARGO_TARGET_DIR: path.join(work, 'target') };
    const results = execFileSync('cargo', ['run', '--offline', '--locked', '--quiet', '-j1'], {
      cwd: crate, env, input: prefix, encoding: 'utf8', timeout: 75000,
    });
    const rows = JSON.parse(results).map(row => ({ id: id + ':' + row.scenario, ...row, prefixSha256 }));
    targets.push({ id, revision, storeSha256: digest(store), rows });
  }
  return {
    toolchain: execFileSync('rustc', ['-V'], { encoding: 'utf8' }).trim(),
    lockSha256: digest(lockBytes), probeSha256: digest(rustSource), payload, targets,
  };
}

export function verifyPublication(publication, sourceById) {
  assert.match(publication.toolchain, /^rustc [0-9]/);
  assert.equal(publication.lockSha256, digest(readFileSync(lock)));
  assert.equal(publication.probeSha256, digest(readFileSync(probe)));
  const { payload, targets } = publication;
  const prefix = Buffer.from(payload.prefixHex, 'hex');
  assert.equal(payload.prefixSha256, digest(prefix));
  assert.equal(prefix.toString('ascii', 0, 4), 'PNT1');
  assert.equal(prefix.readUInt32LE(4), prefix.length - 8);
  const project = JSON.parse(prefix.subarray(8).toString());
  assert.equal(project.name, payload.manifest);
  assert.equal(project.layers.length, 1);
  assert.deepEqual(project.layers[0].tiles, []);
  assert(!project.layers[0].source);
  assert.deepEqual(targets.map(target => target.id), ['incremental', 'expanded-project']);
  for (const target of targets) {
    const source = sourceById.get(target.id);
    assert.equal(target.revision, source.revision);
    assert.equal(target.storeSha256, source.files['src-tauri/src/recovery_store.rs']);
    assert.deepEqual(target.rows.map(row => row.scenario), scenarios);
    for (const [index, row] of target.rows.entries()) {
      const expected = {
        scenario: scenarios[index], initiallyPresent: false, ok: index === 3, headAfterReturn: index >= 2,
        present: index >= 2, matchesPayload: index >= 2, emptyAfterExplicitClear: true, payloadBytes: prefix.length,
        bytesAppended: index === 0 ? prefix.length - 1 : prefix.length,
      };
      assert.equal(row.id, target.id + ':' + expected.scenario);
      assert.equal(row.prefixSha256, payload.prefixSha256);
      const { id, errorKind, prefixSha256, ...observation } = row;
      assert.deepEqual(observation, expected);
      if (index === 1 || index === 2) assert(['IsADirectory', 'PermissionDenied', 'AlreadyExists'].includes(errorKind));
      else assert.equal(errorKind, index === 0 ? 'InvalidData' : null);
    }
  }
  return targets.at(-1).rows;
}
