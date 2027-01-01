import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { performance } from 'node:perf_hooks';
import { toolchain } from '../../compile/rust/parser.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { extract, sha256 } from './extract.mjs';
import { assertClaims, bridgeIR, caseNames, runModel } from './model.mjs';

const workspace = fileURLToPath(new URL('../../../', import.meta.url));
const folder = new URL('./', import.meta.url);
const planFile = new URL('./plan.json', folder);
const evidenceFile = new URL('./evidence.json', folder);
const prefix = 'experiments/retry/catalog/';
const protocol = 'experiments/retry/protocol.md';
const protocolHash = '79a2a4530ffd526d2a249c62052fbeb0effa1ea7912c91eada7d3cc109a3bf60';
const cachedBinding = 'runs/maintenance/core/shadow-TtOnBC/target/debug/deps/librusqlite-d9430c5c69198595.rlib';
const frozen = ['extract.mjs', 'model.mjs', 'probe.rs', 'cli.mjs'].map(name => prefix + name).concat(
  [protocol, 'src/retry/ir.mjs', 'src/compile/ir.mjs', 'src/transfer/challenge.mjs', 'experiments/compile/rust/parser.mjs']);

function program() {
  const result = Object.fromEntries(frozen.map(file => [file, sha256(readFileSync(resolve(workspace, file)))]));
  assert.equal(result[protocol], protocolHash, '第十六期协议摘要变化');
  return result;
}

function sourceFiles(extraction) {
  return new Set([prefix + 'probe.rs', extraction.schema.file,
    ...Object.values(extraction.versions).flatMap(row => [row.source.file, row.catalog.file])]);
}

function fromExtraction(extraction, tool) {
  const ir = Object.fromEntries(Object.keys(extraction.versions).map(kind => [kind, bridgeIR(extraction, kind)]));
  const sources = sourceFiles(extraction);
  const rows = caseNames.map(row => runModel(ir[row.version], row, sources));
  rows.forEach(assertClaims);
  const plan = { format: 'sbs.retry-catalog-plan/1', extraction, ir, rows, program: program(), tool,
    limits: { sql: 'production helpers, composite foreign keys and commit/parent SQL',
      bridge: 'modeled outer preparation, DTO readback or acknowledgement and reply loss',
      conflict: 'one external commit between invocations, no writes during a retry transaction',
      rewind: 'working reference move via same-photo owner verification and production upsert, variant bookkeeping omitted' } };
  return { ...plan, seal: jsonDigest(plan) };
}

function exec(path, args, cwd, timeout = 12000) {
  return execFileSync('nice', ['-n', '12', path, ...args], { cwd, encoding: 'utf8', timeout, maxBuffer: 3_000_000,
    env: { PATH: process.env.PATH ?? '/usr/bin:/bin', TMPDIR: cwd },
    stdio: ['ignore', 'pipe', 'pipe'] });
}

function toolIdentity() {
  const { rustc } = toolchain();
  return { rustc: exec(rustc, ['--version'], workspace).trim(), cachedBinding,
    cachedBindingSha256: sha256(readFileSync(resolve(workspace, cachedBinding))) };
}

function replace(code, place, value) {
  assert.equal(code.split(place).length, 2);
  return code.replace(place, () => value);
}

function rustString(value) {
  assert(!value.includes('"###'));
  return 'r###"' + value + '"###';
}

function native(plan, extracted) {
  assert.deepEqual(plan.tool, toolIdentity(), 'Rust 工具链或缓存依赖变更');
  const parent = resolve(workspace, 'runs/retry/catalog');
  mkdirSync(parent, { recursive: true });
  const work = mkdtempSync(join(parent, 'sqlite-'));
  let source = readFileSync(new URL('./probe.rs', folder), 'utf8');
  for (const [name, value] of [
    ['HELPERS', Object.values(extracted.parts).join('\n\n')], ['DDL', rustString(extracted.ddl)],
    ['INSERT_COMMIT', rustString(extracted.insert.recipe_commits.sql)], ['INSERT_PARENT', rustString(extracted.insert.recipe_commit_parents.sql)],
  ]) source = replace(source, '/* PRODUCTION_' + name + ' */', value);
  const input = join(work, 'catalog.rs'), binary = join(work, 'catalog');
  writeFileSync(input, source, { flag: 'wx' });
  const rlib = resolve(workspace, cachedBinding);
  const started = performance.now();
  exec(toolchain().rustc, ['--edition=2024', '-C', 'codegen-units=1', '-C', 'debuginfo=0',
    '-L', 'dependency=' + dirname(rlib), '--extern', 'rusqlite=' + rlib, input, '-o', binary], work);
  const built = performance.now();
  const stdout = exec(binary, [], work);
  const rows = stdout.trim().split('\n').map(line => JSON.parse(line));
  return { rows, timing: { buildMs: built - started, nativeMs: performance.now() - built } };
}

function evidence(plan, rows, timing) {
  assert.deepEqual(rows, plan.rows, '共同 IR 与 SQLite 持久状态或观察记录不同');
  rows.forEach(assertClaims);
  assert(Object.values(timing).every(value => Number.isFinite(value) && value >= 0));
  const summary = { cases: rows.length, comparedFrames: rows.reduce((n, row) => n + 1 + Number(!!row.between) + Number(!!row.retry), 0),
    restoredHead: rows.find(row => row.scenario === 'aba').retry.state };
  const item = { format: 'sbs.retry-catalog-evidence/1', plan: plan.seal, rows, timing, summary };
  return { ...item, seal: jsonDigest(item) };
}

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const save = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
const { positionals, values } = parseArgs({ allowPositionals: true,
  options: { seal: { type: 'string' }, repo: { type: 'string' } } });
const [command] = positionals;
try {
  assert(positionals.length === 1 && ['plan', 'run', 'verify'].includes(command), '用法 catalog/cli.mjs plan | run --seal SHA | verify --seal SHA');
  const repo = resolve(values.repo ?? join(process.env.SBS_REPO_ROOT ?? resolve(workspace, '..'), 'shadow'));
  if (command === 'plan') {
    assert(!existsSync(planFile), '保留既有计划');
    const plan = fromExtraction(extract(repo).report, toolIdentity());
    save(planFile, plan);
    console.log(JSON.stringify({ status: 'sealed', seal: plan.seal, cases: plan.rows.length, tool: plan.tool.rustc }));
  } else {
    const plan = read(planFile);
    assert.match(values.seal, /^[a-f0-9]{64}$/);
    assert.equal(plan.seal, values.seal, '需要独立公布的计划摘要');
    assert.deepEqual(plan, fromExtraction(plan.extraction, plan.tool), '计划或有序 IR 发生变化');
    if (command === 'run') {
      assert(!existsSync(evidenceFile), '须保留既有原件记录');
      const extracted = extract(repo);
      assert.deepEqual(extracted.report, plan.extraction, '固定 Rust 源码与静态提取不同');
      const { rows, timing } = native(plan, extracted);
      const reported = evidence(plan, rows, timing);
      save(evidenceFile, reported);
      console.log(JSON.stringify({ status: 'observed', seal: reported.seal, ...reported.summary, timing }));
    } else {
      const recorded = read(evidenceFile);
      assert.deepEqual(recorded, evidence(plan, recorded.rows, recorded.timing));
      console.log(JSON.stringify({ status: 'verified', seal: recorded.seal, ...recorded.summary }));
    }
  }
} catch (error) {
  const message = (error.stderr || error.message).trim().replace(/\/(?:Users|home|private|tmp)\/\S+/g, '<work>');
  process.stderr.write('Catalog retry: ' + message.split('\n').slice(0, 8).join('\n') + '\n');
  process.exitCode = 1;
}
