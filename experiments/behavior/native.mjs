import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { lower } from '../../src/behavior/clang.mjs';
import { cases, timers, max } from './actions.mjs';
import { distance } from './domains.mjs';

export const here = fileURLToPath(new URL('.', import.meta.url));
export const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const revision = 'cbc18af56eeef1a584e92fabc4081fe6d8af2423';
export const original = '21b9fc5a8ac15be9345c27cc6d2b19b8277265b5';
const repo = resolve(process.env.SHADOW_ROOT ?? join(here, '../../../shadow'));
const cppRoot = 'apps/desktop/src/';
const bridge = 'crates/shadow-desktop-bridge/src/';
function command(exe, argv, cwd = here, input) {
  return execFileSync(exe, argv, {
    cwd,
    encoding: 'utf8',
    input,
    timeout: 120000,
    maxBuffer: 64 * 1024 * 1024,
  });
}
export function sourceFiles() {
  const hashes = {};
  function take(path, ref = revision) {
    const blob = command('git', ['-C', repo, 'show', ref + ':' + path]);
    hashes[ref + ':' + path] = hash(blob);
    return blob;
  }
  const units = {};
  for (const key of ['early', 'mask', 'store']) {
    const store = key === 'store';
    const name = store ? 'edit_persistence_state' : 'edit_ai_mask_prompt_state';
    const files = {};
    for (const file of [name + '.cpp', name + '.hpp', ...(store ? ['localized_ui_message.hpp'] : [])])
      files[file] = take(cppRoot + file, key === 'early' ? original : revision);
    units[key] = { name, files };
  }
  const injections = {};
  {
    const { name, files } = units.mask;
    const cpp = name + '.cpp',
      needle = 'active_request_->generation != generation';
    assert.equal(files[cpp].split(needle).length, 2);
    const mutant = files[cpp].replace(needle, needle.replace('!=', '=='));
    units.mutant = { name, files: { ...files, [cpp]: mutant } };
    injections.mutant = { line: 123, cpp: hash(mutant) };
  }
  for (const [k, n] of Object.entries(distance)) {
    const { name, files } = units.mask;
    const h = name + '.hpp',
      value = String(BigInt(max) - BigInt(n));
    const before = 'std::uint64_t generation_ = 1;';
    assert.equal(files[h].split(before).length, 2);
    const header = files[h].replace(before, 'std::uint64_t generation_ = ' + value + 'ULL;');
    units[k] = { name, files: { ...files, [h]: header } };
    injections[k] = { value, header: hash(header) };
  }
  const service = take(bridge + 'subject_mask_service.rs');
  // Explicitly scoped source review, not control-flow verification of the FFI.
  const refs = {};
  function locate(file, text, phrase) {
    const index = text.indexOf(phrase);
    assert.ok(index >= 0, phrase);
    (refs[file] ??= []).push(text.slice(0, index).split('\n').length);
  }
  for (const [file, phrases] of [
    [
      cppRoot + 'edit_ai_mask_controller.cpp',
      [
        'backend_->beginSubjectMaskJob()',
        'prompt_state_.begin_request(',
        'prompt_state_.complete_request(',
      ],
    ],
    [cppRoot + 'desktop_backend_ai_mask.cpp', ['impl_->session->begin_subject_mask_job()']],
    [bridge + 'session_subject_mask.rs', ['self.subject_masks.begin_job()?']],
    [
      bridge + 'subject_mask_service.rs',
      [
        'next_job_token: AtomicU64::new(0)',
        'let token = next_token(&self.next_job_token)?',
        'fn next_token(',
        'current.checked_add(1)',
      ],
    ],
  ]) {
    const text = file.endsWith('/subject_mask_service.rs') ? service : take(file);
    for (const phrase of phrases) locate(file, text, phrase);
  }
  const allocator = service.match(/^fn next_token\([\s\S]*?^\}/m)?.[0];
  assert.ok(allocator);
  return { units, allocator, source: { hashes, refs, slice: hash(allocator), injections } };
}

export function capture() {
  const { units, allocator, source } = sourceFiles();
  const runs = resolve(here, '../../runs');
  mkdirSync(runs, { recursive: true });
  const root = mkdtempSync(join(runs, 'behavior-'));
  const environment = {
    node: process.version,
    clang: command('clang++', ['--version']).split('\n')[0],
    rust: command('rustc', ['--version']).trim(),
    qt: command('pkg-config', ['--modversion', 'Qt6Core']).trim(),
  };
  const programs = {},
    samples = {};
  let observedTimers;
  for (const [key, { name, files }] of Object.entries(units)) {
    const store = key === 'store';
    const dir = join(root, key);
    mkdirSync(dir);
    for (const [file, bytes] of Object.entries(files)) writeFileSync(join(dir, file), bytes);
    const owner = store ? 'EditPersistenceState' : 'EditAiMaskPromptState';
    const flags = [
      '-std=c++20',
      ...(store ? command('pkg-config', ['--cflags', 'Qt6Core']).trim().split(/\s+/) : []),
    ];
    const libs = store ? command('pkg-config', ['--libs', 'Qt6Core']).trim().split(/\s+/) : [];
    const astFlags = [
      ...flags,
      '-Xclang',
      '-ast-dump=json',
      '-Xclang',
      '-ast-dump-filter=' + (store ? owner : 'AiMaskPrompt'),
      '-fsyntax-only',
    ];
    const dump = command('clang++', [...astFlags, name + '.cpp'], dir);
    programs[key] = lower(dump, files[name + '.cpp'], owner);
    if (key === 'mask') {
      const external =
        'extern bool provider_ready();\n' +
        files[name + '.cpp'].replace('if (job_token == 0', 'if (!provider_ready() || job_token == 0');
      writeFileSync(join(dir, 'external.cpp'), external);
      const test = lower(command('clang++', [...astFlags, 'external.cpp'], dir), external, owner);
      assert.match(test.methods.begin_request.unknown, /external call provider_ready/);
      assert.ok(test.methods.complete_request.flow);
    }
    writeFileSync(join(dir, 'ast.jsonl-stream'), dump);
    writeFileSync(join(dir, 'driver.cpp'), readFileSync(join(here, store ? 'store.cpp' : 'mask.cpp')));
    command(
      'clang++',
      [
        ...flags,
        '-O1',
        ...(key === 'early' ? ['-DEARLY'] : []),
        'driver.cpp',
        name + '.cpp',
        '-o',
        'probe',
        ...libs,
      ],
      dir,
    );
    function run(words) {
      const rows = command('./probe', [], dir, words.join('\n') + '\n')
        .trimEnd()
        .split('\n');
      assert.equal(rows.length, words.length);
      return rows;
    }
    samples[key] = run(cases(key));
    if (store) observedTimers = Object.fromEntries(timers.map((w) => [w, run([w])[0]]));
  }
  writeFileSync(join(root, 'next_token.rs'), allocator);
  writeFileSync(join(root, 'allocator.rs'), readFileSync(join(here, 'allocator.rs')));
  command('rustc', ['--edition=2024', 'allocator.rs'], root);
  const tokens = command('./allocator', [], root).trim();
  return { environment, source, programs, samples, observedTimers, tokens };
}
