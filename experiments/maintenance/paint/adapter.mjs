import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { canonicalJSON } from '../../../src/transfer/challenge.mjs';
import { compile, controls, digest, git, mutated, paths, revisions, snapshot, sourceEvidence, toolchain, write } from './source.mjs';
import { execute, modules, scripts } from './execute.mjs';
import { capturePublication, verifyPublication } from './publication/run.mjs';
import { claimsFor } from './model.mjs';
import { verifyExecution } from './oracle.mjs';

export const spec = {
  id: 'paint', repo: 'paint', language: 'TypeScript + Rust', revisions,
  question: '恢复写入跨修订在编码等待、提交、替换、失败及重新读出边界上如何变化？',
  unknown: ['真实桌面调度和所有可达 Editor 状态', '应用或 OS 故障期间的完整持久性', '原生范围复制的系统集成'],
};

function cases(id) {
  const result = Object.fromEntries(Object.entries(scripts).filter(([key]) => key !== 'nativeAsset'));
  if (id === 'buffer') delete result.failedChunk;
  if (id === 'native-assets' || id === 'expanded-project') {
    result.nativeAsset = scripts.nativeAsset;
    result.nativeFallback = scripts.nativeAsset;
  }
  return result;
}

const controlCases = {
  'drop-snapshot': { snapshot: scripts.snapshot },
  'drop-plan': { plan: scripts.plan },
  'opaque-guard': { normal: scripts.reuse },
};

async function observe(binaries, selected) {
  const data = {};
  for (const [name, actions] of Object.entries(selected)) {
    const useNative = name === 'nativeAsset' || name === 'nativeFallback';
    data[name] = await execute(binaries, actions, { mode: useNative ? 'native' : undefined, fallback: name === 'nativeFallback' });
  }
  return data;
}

export async function capture({ repo, work }) {
  assert(path.isAbsolute(repo) && path.isAbsolute(work));
  assert.deepEqual(readdirSync(work), []);
  const ts = toolchain(repo);
  const versions = [];
  const cached = new Map();
  const ancestor = [];
  for (const [index, entry] of revisions.entries()) {
    if (index > 0) {
      const earlier = revisions[index - 1].revision;
      git(repo, 'merge-base', '--is-ancestor', earlier, entry.revision);
      ancestor.push([earlier, entry.revision]);
    }
    const { source, blobs } = snapshot(repo, entry.revision, path.join(work, entry.id));
    const extracted = sourceEvidence(ts, source, blobs);
    const compiled = compile(ts, source);
    const binaries = modules(compiled);
    for (const [name, code] of Object.entries(compiled)) write(work, entry.id + '/compiled/' + name + '.cjs', code);
    cached.set(entry.id, { ...entry, source, blobs, binaries });
    versions.push({ ...entry, kind: 'real', ...extracted, observations: await observe(binaries, cases(entry.id)) });
  }
  for (const control of controls) {
    const base = cached.get(control.basedOn);
    const source = mutated(ts, base.source, control.id);
    const extracted = sourceEvidence(ts, source, base.blobs);
    write(work, control.id + '/' + paths.recovery, source[paths.recovery]);
    versions.push({ ...control, revision: base.revision, kind: 'control', ...extracted,
      observations: await observe(modules(compile(ts, source)), controlCases[control.id]) });
  }
  const latest = cached.get('expanded-project');
  const blank = await execute(latest.binaries, ['start', 'flush:a', 'pump'], { mode: 'blank' });
  assert.equal(blank.payload.length, 1);
  const sources = ['incremental', 'expanded-project'].map(id => {
    const entry = cached.get(id);
    return { id, revision: entry.revision, store: entry.source[paths.store] };
  });
  const publication = capturePublication(path.join(work, 'publication'), sources, blank.payload[0]);
  const bridge = [];
  for (const outcome of publication.targets.at(-1).rows) {
    const run = await execute(latest.binaries, ['start', 'flush:a', 'replace', 'pump', 'stop'], { mode: 'blank', publication: outcome });
    bridge.push({ id: outcome.id, run });
  }
  return { schema: 1, typescript: ts.version, ancestor, versions, publication, bridge };
}

export function models(evidence) {
  return evidence.versions.map(({ id, kind, revision, files, facts }) =>
    ({ id, kind, revision, files, facts, claims: claimsFor(facts) }));
}

export function policyFacts(evidence) {
  const source = new Map(evidence.versions.map(value => [value.id, value]));
  const rows = verifyPublication(evidence.publication, source);
  return rows.filter(row => row.scenario !== 'incomplete-prefix')
    .map(({ id, ok, present }) => ({ id, seen: { ok }, detail: { present }, truth: present }));
}

export function provenance(evidence) {
  const versions = Object.fromEntries(evidence.versions.map(({ id, kind, basedOn, revision, files, blobs, effects, facts }) => [
    id, digest(canonicalJSON({ kind, basedOn: basedOn ?? null, revision, files, blobs, effects, facts })),
  ]));
  return { schema: 1, ancestorSha256: digest(canonicalJSON(evidence.ancestor)), versions };
}

export function verify(evidence) {
  assert.equal(evidence.schema, 1);
  const anchor = JSON.parse(readFileSync(new URL('./provenance.json', import.meta.url), 'utf8'));
  assert.deepEqual(provenance(evidence), anchor, '固定修订的 AST 与来源摘要变动');
  assert.match(evidence.typescript, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(evidence.ancestor, revisions.slice(1).map((next, index) => [revisions[index].revision, next.revision]));
  assert.deepEqual(evidence.versions.map(({ id }) => id), [...revisions, ...controls].map(({ id }) => id));
  const byId = new Map(evidence.versions.map(value => [value.id, value]));
  for (const revision of revisions) {
    const version = byId.get(revision.id);
    assert.equal(version.revision, revision.revision);
    assert.equal(version.kind, 'real');
    assert.deepEqual(Object.keys(version.observations).sort(), Object.keys(cases(version.id)).sort());
    for (const [file, sha] of Object.entries(version.files)) {
      assert.match(sha, /^[a-f0-9]{64}$/);
      assert.match(version.blobs[file], /^[a-f0-9]{40}$/);
    }
    for (const fact of Object.values(version.facts)) {
      assert(Object.hasOwn(version.files, fact.file) && Number.isInteger(fact.line) && fact.line > 0);
    }
  }
  for (const control of controls) {
    const version = byId.get(control.id);
    const base = byId.get(control.basedOn);
    assert.equal(version.kind, 'control');
    assert.equal(version.revision, base.revision);
    assert.equal(version.basedOn, base.id);
    assert.deepEqual(version.blobs, base.blobs);
    assert.deepEqual(Object.keys(version.files).filter(file => version.files[file] !== base.files[file]), [paths.recovery]);
  }
  const rows = verifyPublication(evidence.publication, byId);
  const results = verifyExecution(evidence, byId, rows);
  return {
    summary: 'Paint 恢复写入的新旧原件在编码后放行与追写上可区分。两个 Rust 固定修订均在旧草稿清理报错后保留本轮已发布索引。',
    revisions: revisions.length, controls: controls.length,
    ...results, publication: policyFacts(evidence), unknown: spec.unknown,
  };
}
