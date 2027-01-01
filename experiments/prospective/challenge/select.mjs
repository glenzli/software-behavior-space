import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { discover, inspect, sha256 } from '../typescript/frontend.mjs';

const require = createRequire(import.meta.url);
const project = fileURLToPath(new URL('../../../', import.meta.url));
const baseDir = name => new URL(name, import.meta.url);
const frozenDir = name => new URL('../typescript/' + name, import.meta.url);
const frozenSource = baseDir('selector-freeze.json');
const selectionOutput = baseDir('selection.json');
const registration = baseDir('registration.json');
const parse = file => JSON.parse(readFileSync(file, 'utf8'));
const set = new Set(['test', 'tests', '__tests__', '__mocks__', 'mock', 'mocks',
  'fixtures', 'fixture', 'e2e', 'benchmark', 'benchmarks', 'stories']);

export function production(name) {
  return name.endsWith('.ts') && !/\.(?:test|spec|d|stories|bench|fixture)\.ts$/.test(name)
    && !name.split('/').some(segment => set.has(segment.toLowerCase()));
}

function protocolIdentity() {
  const freeze = parse(frozenDir('freeze.json'));
  for (const [file, known] of Object.entries(freeze.files)) {
    assert.equal(sha256(readFileSync(frozenDir(file))), known, 'TypeScript 前端已偏离冻结 ' + file);
  }
  return {
    selector: sha256(readFileSync(baseDir('select.mjs'))),
    registration: sha256(readFileSync(registration)),
    frontend: sha256(readFileSync(frozenDir('freeze.json'))),
    canonicalDigest: sha256(readFileSync(new URL('../../../src/transfer/challenge.mjs', import.meta.url))),
  };
}

export function firstClosureChange(ts, file, oldText, newText) {
  const old = discover(ts, file, oldText);
  const next = discover(ts, file, newText);
  const shared = old.candidates.filter(name => next.candidates.includes(name)).sort();
  let closed = 0;
  let different = null;
  let examined = 0;
  for (const name of shared) {
    examined++;
    const before = inspect(ts, old, name);
    const after = inspect(ts, next, name);
    if (before.effect !== 'closed' || after.effect !== 'closed') continue;
    closed++;
    const left = jsonDigest(before.units);
    const right = jsonDigest(after.units);
    if (left !== right) {
      different = {
        unit: file + '#' + name, before: { digest: left, line: before.line }, after: { digest: right, line: after.line },
      };
      break;
    }
  }
  return { beforeNames: old.candidates.length, afterNames: next.candidates.length, sharedNames: shared.length,
    examinedNames: examined, sharedClosed: closed, match: different };
}

function compiler(repo, pinned) {
  const supplied = process.env.SBS_PROSPECTIVE_TYPESCRIPT;
  if (supplied) assert(path.isAbsolute(supplied));
  const module = supplied ?? require.resolve('typescript', { paths: [repo, path.join(repo, 'app')] });
  assert.equal(sha256(readFileSync(module)), pinned.sha256);
  const ts = require(module);
  assert.equal(ts.version, pinned.version);
  return ts;
}

function limitsError(message) {
  return Object.assign(Error(message), { boundary: true });
}

function deadlineGit(repo, deadline, ...args) {
  const remaining = Math.floor(deadline - performance.now());
  if (remaining <= 0) throw limitsError('wall-time-cap');
  const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
    GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
  try {
    return execFileSync('git', ['--no-replace-objects', '--literal-pathspecs', '-C', repo, ...args],
      { timeout: Math.min(remaining, 6000), maxBuffer: 7_000_000, env });
  } catch (error) {
    if (error.code === 'ETIMEDOUT') throw limitsError('git-time-cap');
    throw Error('fixed Git object query failed: ' + args[0]);
  }
}

function nativePressure() {
  if (process.platform !== 'darwin') return null;
  const text = execFileSync('vm_stat', [], { encoding: 'utf8', timeout: 3000 });
  const read = key => Number(text.match(new RegExp('^' + key + ':\\s+(\\d+)\\.', 'm'))?.[1] ?? 0);
  return { pageouts: read('Pageouts'), swapouts: read('Swapouts') };
}

function pressureCheck(initial) {
  if (!initial) return;
  const now = nativePressure();
  if (now.pageouts > initial.pageouts || now.swapouts > initial.swapouts) throw limitsError('memory-pressure-increased');
}

function listing(bytes) {
  const record = bytes.toString();
  if (!record) return null;
  const one = record.split('\0').filter(Boolean);
  assert.equal(one.length, 1);
  const [details] = one[0].split('\t');
  const [mode, kind, source, sizeText] = details.trim().split(/\s+/);
  if (kind !== 'blob' || !['100644', '100755'].includes(mode)) return null;
  const size = Number(sizeText);
  assert(Number.isSafeInteger(size) && size >= 0);
  return { mode, source, size };
}

function metadata(git, base, target, scope) {
  const listing = git('diff-tree', '-r', '-z', '--name-status', '--no-commit-id', '--no-renames', base, target, '--', scope)
    .toString().split('\0').filter(Boolean);
  assert.equal(listing.length % 2, 0);
  const entries = [];
  for (let at = 0; at < listing.length; at += 2) {
    const [status, file] = listing.slice(at, at + 2);
    assert(file.startsWith(scope + '/'), file);
    if (production(file)) entries.push({ file, status });
  }
  return entries.sort((a, b) => a.file < b.file ? -1 : Number(a.file > b.file));
}

function firstParentEdges(git, layer) {
  const last = Math.min(layer.firstChildOrdinal + layer.maximumEdges - 1, layer.lastChildOrdinal);
  const limit = last - layer.anchorOrdinal + 2;
  const chain = git('rev-list', '--first-parent', '--max-count=' + limit, layer.anchor, '--')
    .toString().trim().split('\n');
  assert.equal(chain[0], layer.anchor);
  const result = [];
  for (let ordinal = layer.firstChildOrdinal; ordinal <= last; ordinal++) {
    const index = ordinal - layer.anchorOrdinal;
    const target = chain[index];
    const base = chain[index + 1];
    if (!base) break;
    result.push({ ordinal, base, target });
  }
  return result;
}

function search(layer, registration) {
  const root = process.env.SBS_REPO_ROOT ?? path.dirname(project);
  const repo = path.resolve(root, layer.repo);
  const { limits } = registration;
  const start = performance.now();
  const git = (...arguments_) => deadlineGit(repo, start + limits.wallTimeMsPerRepository, ...arguments_);
  const ts = compiler(repo, registration.compiler);
  const tracked = { scope: layer.scope, layer: layer.id, repo: layer.repo, anchor: layer.anchor,
    edgeLog: [], compared: [], counts: { edges: 0, fileCandidates: 0, sourceBytes: 0 } };
  const initialPressure = nativePressure();
  try {
    for (const edge of firstParentEdges(git, layer)) {
      pressureCheck(initialPressure);
      tracked.counts.edges++;
      if (layer.alreadyExposed.includes(edge.base) || layer.alreadyExposed.includes(edge.target)) {
        tracked.edgeLog.push({ ...edge, status: 'excluded-already-exposed' });
        continue;
      }
      const files = metadata(git, edge.base, edge.target, layer.scope);
      tracked.edgeLog.push({ ...edge, status: 'screened', productionChanges: files.length });
      for (const { file, status } of files) {
        if (tracked.counts.fileCandidates >= limits.filePairsPerRepository) throw limitsError('file-pair-cap');
        tracked.counts.fileCandidates++;
        if (status !== 'M') {
          tracked.compared.push({ ordinal: edge.ordinal, file, status: 'added-deleted-or-type-change' });
          continue;
        }
        const before = listing(git('ls-tree', '-l', '-z', edge.base, '--', file));
        const after = listing(git('ls-tree', '-l', '-z', edge.target, '--', file));
        if (!before || !after || before.source === after.source || Math.max(before.size, after.size) > limits.bytesPerFileSide) {
          tracked.compared.push({ ordinal: edge.ordinal, file, status: !before || !after ? 'missing-or-nonregular'
            : before.source === after.source ? 'same-blob' : 'oversized-side' });
          continue;
        }
        if (tracked.counts.sourceBytes + before.size + after.size > limits.sourceBytesPerRepository) throw limitsError('source-byte-cap');
        const left = git('show', edge.base + ':' + file);
        const right = git('show', edge.target + ':' + file);
        assert.equal(left.length, before.size);
        assert.equal(right.length, after.size);
        tracked.counts.sourceBytes += left.length + right.length;
        if (!left.equals(Buffer.from(left.toString())) || !right.equals(Buffer.from(right.toString()))) {
          tracked.compared.push({ ordinal: edge.ordinal, file, status: 'non-utf8' });
          continue;
        }
        const facts = firstClosureChange(ts, file, left.toString(), right.toString());
        tracked.compared.push({ ordinal: edge.ordinal, file, status: facts.match ? 'matched' : 'no-closed-change',
          beforeBlob: before.source, afterBlob: after.source, beforeSha256: sha256(left), afterSha256: sha256(right), ...facts });
        pressureCheck(initialPressure);
        if (performance.now() - start > limits.wallTimeMsPerRepository) throw limitsError('wall-time-cap');
        if (facts.match) return { ...tracked, outcome: 'matched', pair: { ...edge, ...facts.match }, elapsedMs: Math.round(performance.now() - start) };
      }
    }
    return { ...tracked, outcome: 'no-matching-closed-ast-change', elapsedMs: Math.round(performance.now() - start) };
  } catch (error) {
    if (!error.boundary) throw error;
    return { ...tracked, outcome: error.message, elapsedMs: Math.round(performance.now() - start) };
  }
}

function frozenSelection() {
  const { seal, ...artifact } = parse(frozenSource);
  assert.equal(seal, jsonDigest(artifact), '选择器封存摘要不符');
  assert.deepEqual(artifact.identity, protocolIdentity(), '选择器或已冻结前端发生变化');
  return { artifact, seal };
}

function main() {
  const [action, expected] = process.argv.slice(2);
  if (action === 'freeze' && !expected) {
    const artifact = { format: 'sbs.prospective-history-freeze/1', identity: protocolIdentity() };
    const seal = jsonDigest(artifact);
    writeFileSync(frozenSource, JSON.stringify({ ...artifact, seal }, null, 2) + '\n', { flag: 'wx' });
    console.log(seal);
    return;
  }
  assert(action === 'scan' && /^[a-f0-9]{64}$/.test(expected ?? ''),
    '用法 node select.mjs freeze | scan <选择器独立封存摘要>');
  const { seal } = frozenSelection();
  assert.equal(seal, expected);
  const config = parse(registration);
  const layers = [];
  for (const layer of config.layers) {
    const result = search(layer, config);
    layers.push(result);
    if (result.outcome === 'memory-pressure-increased') break;
  }
  const result = { format: 'sbs.prospective-history-selection/1', freeze: seal, layers };
  const selection = jsonDigest(result);
  writeFileSync(selectionOutput, JSON.stringify({ ...result, selection }, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ selection,
    layers: layers.map(({ layer, outcome, counts, pair, elapsedMs }) => ({ layer, outcome, counts, pair, elapsedMs })) }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
