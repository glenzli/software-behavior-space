import { mkdirSync, readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
import { sourceFiles, here, hash } from './native.mjs';
import { lower } from '../../src/behavior/clang.mjs';
import { allocatorSlice, lowerAllocator } from '../../src/behavior/rust-mir.mjs';
import { jobs } from './link.mjs';
import { cases } from './actions.mjs';
import { findSplit, challenges } from './partition.mjs';

const command = (cwd, file, args, input) =>
  execFileSync(file, args, { cwd, encoding: 'utf8', input, timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
function stage(label) {
  const base = resolve(here, '../../runs');
  mkdirSync(base, { recursive: true });
  return mkdtempSync(join(base, label + '-'));
}
function files(dir, contents) {
  for (const [file, body] of Object.entries(contents)) writeFileSync(join(dir, file), body, { flag: 'wx' });
}

// This recompiles the translations, without executing a native workload.
export function checkClang(programs) {
  const { units } = sourceFiles(),
    root = stage('clang');
  for (const [key, { name, files: src }] of Object.entries(units)) {
    const dir = join(root, key);
    mkdirSync(dir);
    files(dir, src);
    const store = key === 'store';
    const owner = store ? 'EditPersistenceState' : 'EditAiMaskPromptState';
    const extra = store ? command(dir, 'pkg-config', ['--cflags', 'Qt6Core']).trim().split(/\s+/) : [];
    function parse(file) {
      const args = [
        '-std=c++20',
        ...extra,
        '-Xclang',
        '-ast-dump=json',
        '-Xclang',
        '-ast-dump-filter=' + (store ? owner : 'AiMaskPrompt'),
        '-fsyntax-only',
        file,
      ];
      return lower(command(dir, 'clang++', args), readFileSync(join(dir, file), 'utf8'), owner);
    }
    const file = name + '.cpp';
    assert.deepEqual(parse(file), programs[key], key);
    if (key !== 'mask') continue;
    const external =
      'extern bool provider_ready();\n' +
      src[file].replace('if (job_token == 0', 'if (!provider_ready() || job_token == 0');
    files(dir, { 'external.cpp': external });
    const test = parse('external.cpp');
    assert.match(test.methods.begin_request.unknown, /external call provider_ready/);
    assert.ok(test.methods.complete_request.flow);
  }
}

export function linkNative(run = true) {
  const {
      units: { mask },
      allocator,
    } = sourceFiles(),
    root = stage('linked');
  const result = {};
  const rust = readFileSync(join(here, 'issuer.rs'), 'utf8');
  for (const [key, fragment] of Object.entries({
    actual: allocator,
    changed: allocator.replace('checked_add(1)', 'checked_add(2)').replace('previous + 1', 'previous + 2'),
    wrong: allocator.replace('previous + 1', 'previous + 0'),
    opaque: allocator.replace('current.checked_add(1)', 'Some(current.saturating_add(1))'),
  })) {
    const dir = join(root, key);
    mkdirSync(dir);
    const live = run && key === 'actual';
    files(dir, { 'issuer.rs': rust, 'next_token.rs': fragment });
    command(dir, 'rustc', [
      '--edition=2024',
      '-C',
      'overflow-checks=true',
      '--crate-type=staticlib',
      live ? '--emit=mir,link' : '--emit=mir',
      'issuer.rs',
    ]);
    const mir = allocatorSlice(readFileSync(join(dir, 'issuer.mir'), 'utf8'));
    const issuer = lowerAllocator(mir);
    result[key] = { source: hash(fragment), mir, issuer };
    if (key === 'opaque') assert.match(issuer.methods.next_token.unknown, /unsupported/);
    else assert.ok(issuer.methods.next_token.flow);
    if (live) {
      files(dir, { ...mask.files, 'linked.cpp': readFileSync(join(here, 'linked.cpp')) });
      command(dir, 'clang++', [
        '-std=c++20',
        '-O1',
        'linked.cpp',
        mask.name + '.cpp',
        'libissuer.a',
        '-o',
        'linked',
      ]);
      result.traces = command(
        dir,
        './linked',
        [],
        jobs()
          .map((pair) => pair.join(' '))
          .join('\n') + '\n',
      )
        .trimEnd()
        .split('\n');
    }
  }
  result.environment = {
    rust: command(root, 'rustc', ['--version']).trim(),
    clang: command(root, 'clang++', ['--version']).split('\n')[0],
  };
  return result;
}

// A synthetic design change. The only value used by the old capture
// workload was MAX. Keep the original workload and driver byte-for-byte.
export function payloadNative(original) {
  const {
      units: { store },
    } = sourceFiles(),
    root = stage('payload'),
    file = store.name + '.cpp';
  const owner = 'EditPersistenceState';
  const flags = ['-std=c++20', ...command(root, 'pkg-config', ['--cflags', 'Qt6Core']).trim().split(/\s+/)];
  const src = store.files[file],
    needle = '    autosave_snapshot_revision_ = revision;';
  assert.equal(src.split(needle).length, 2);
  const change = src.replace(needle, '    if (revision == 0) { requestPhotoClose(); }\n' + needle);
  const driver = readFileSync(join(here, 'store.cpp'), 'utf8')
    .replace('char key) {', 'char key, quint64 parameter) {')
    .replace("case 'M':", "case 'Z': state.captureAutosaveSnapshot(parameter); break;\n    case 'M':")
    .replace('act(state,key)', 'act(state,key,argc==2 ? std::stoull(argv[1]) : 0ULL)');
  files(root, { ...store.files, 'changed.cpp': change, 'probe.cpp': driver });
  const dump = command(root, 'clang++', [
    ...flags,
    '-Xclang',
    '-ast-dump=json',
    '-Xclang',
    '-ast-dump-filter=' + owner,
    '-fsyntax-only',
    'changed.cpp',
  ]);
  const ir = lower(dump, change, owner);
  const { split } = findSplit(ir);
  assert.equal(split.op, 'M');
  const revision = split.literal;
  const trial = { source: hash(change), driver: hash(driver), ir, revision };
  if (!original) return trial;
  const libs = command(root, 'pkg-config', ['--libs', 'Qt6Core']).trim().split(/\s+/);
  for (const [name, path] of [
    ['original', file],
    ['changed', 'changed.cpp'],
  ])
    command(root, 'clang++', [...flags, '-O1', 'probe.cpp', path, '-o', name, ...libs]);
  const lines = command(root, './changed', [], cases('store').join('\n') + '\n')
    .trimEnd()
    .split('\n');
  const probes = {};
  for (const [k, word, arg] of [
    ['hit', 'Z', revision],
    ['miss', 'Z', revision === '0' ? '1' : '0'],
    ['reset', '0', revision],
  ]) {
    const probe = (name) => command(root, './' + name, [arg], word + '\n').trim();
    probes[k] = { word, revision: arg, original: probe('original'), changed: probe('changed') };
  }
  return extendTrial(root, original, {
    ...trial,
    count: lines.length,
    baseline: hash(JSON.stringify(lines)),
    probes,
  });
}

export function extendTrial(root, ir, trial) {
  const rows = challenges(ir, trial.ir);
  const collect = (k) => {
    // Reuse the initial single-step probe, run only new histories.
    const input = rows.filter((x) => x.word !== 'Z').map((x) => x.word);
    const out = command(root, './' + k, [trial.revision], input.join('\n') + '\n')
      .trimEnd()
      .split('\n');
    assert.equal(out.length, input.length);
    return Object.fromEntries([['Z', trial.probes.hit[k]], ...input.map((w, i) => [w, out[i]])]);
  };
  const a = collect('original'),
    b = collect('changed');
  return { ...trial, witnesses: rows.map(({ word }) => ({ word, original: a[word], changed: b[word] })) };
}
