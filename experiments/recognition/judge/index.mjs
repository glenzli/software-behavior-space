import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { compiler, fixtures, sources } from './fixtures.mjs';
import { locate, sha256 } from './slices.mjs';
import { checkObservations, countCalls } from './verify.mjs';
import { prepare } from './vm.mjs';

const format = 'sbs.recognition.judge/1';
const localLab = fileURLToPath(new URL('../../../../', import.meta.url));
const archiveFile = new URL('./evidence.json', import.meta.url);
const anchorFile = new URL('./anchor.txt', import.meta.url);
const paths = ['index.mjs', 'fixtures.mjs', 'slices.mjs', 'vm.mjs', 'verify.mjs', '../../../src/transfer/challenge.mjs'];
const boundaries = {
  enqueue: '只执行 additions.filter 的原箭头，从空集开始。前序过滤和实际队列不在范围内。',
  promote: '只执行 useCallback 的原异步箭头。内部调用由合成 Promise 桩控制，真实推广过程与回调调度不在范围内。',
  rhythm: '只执行两个原函数的合成单音高刻度记录及独立写入片段。无 MIDI 文件、音频或真实导入。',
  splitStore: 'guard 置位由夹具提供，对照是 heard 与 mixes 的局部源片段。没有执行整段轨道解析。',
};

function program() {
  return Object.fromEntries(paths.map(path => [path, sha256(readFileSync(new URL(path, import.meta.url)))]));
}

const elapsed = start => Math.round((performance.now() - start) * 1000) / 1000;

function sourceParent() {
  const parent = process.env.SBS_REPO_ROOT ?? localLab;
  assert(isAbsolute(parent), 'SBS_REPO_ROOT 须为两个源仓库共同父目录的绝对路径');
  return parent;
}

function loadCompiler() {
  const file = process.env.SBS_RECOGNITION_TYPESCRIPT
    ?? join(sourceParent(), 'storybook-co-editor', 'app', 'node_modules', 'typescript', 'lib', 'typescript.js');
  assert(isAbsolute(file), 'TypeScript 编译器须是已安装的绝对路径');
  let start = performance.now();
  assert.equal(sha256(readFileSync(file)), compiler.sha256, 'TypeScript 编译器 SHA-256 不匹配');
  const hash = elapsed(start);
  start = performance.now();
  const ts = createRequire(import.meta.url)(file);
  const load = elapsed(start);
  assert.equal(ts.version, compiler.version);
  return { ts, ms: { hash, load } };
}

function show(pin) {
  const bytes = execFileSync('git', ['-C', join(sourceParent(), pin.repo), 'show', pin.revision + ':' + pin.file], {
    env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' },
    maxBuffer: 1_000_000, timeout: 10_000,
  });
  return bytes;
}

export async function capture() {
  const tools = program();
  const loaded = loadCompiler();
  const ms = { compiler: loaded.ms, files: {} };
  const sourceRows = [];
  const storybook = {};
  let rhythm;
  for (const pin of sources) {
    let start = performance.now();
    const bytes = show(pin);
    const git = elapsed(start);
    assert.equal(sha256(bytes), pin.sha256, '固定原件文件字节不同 ' + pin.id);
    assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'), pin.blob, '固定 blob 不同 ' + pin.id);
    start = performance.now();
    const { source, code } = locate(loaded.ts, pin, bytes);
    const locationMs = elapsed(start);
    sourceRows.push(source);
    start = performance.now();
    const runner = prepare(loaded.ts, code, fixtures);
    const prepareMs = elapsed(start);
    const execute = {};
    const output = {};
    for (const stage of runner.stages) {
      start = performance.now();
      output[stage] = await runner.invoke(stage);
      execute[stage] = elapsed(start);
    }
    ms.files[pin.id] = { git, locate: locationMs, prepare: prepareMs, execute };
    if (pin.id === 'midi') rhythm = output;
    else storybook[pin.id] = output;
  }
  assert.deepEqual(program(), tools, '原件采集过程中裁判发生变化');
  const body = { format, boundaries, compiler, program: tools, fixtures, sources: sourceRows, storybook, rhythm, ms,
    calls: countCalls({ storybook, rhythm }) };
  return { ...body, seal: jsonDigest(body) };
}

export function verify(evidence = JSON.parse(readFileSync(archiveFile, 'utf8'))) {
  const { seal, ...body } = evidence;
  const expected = readFileSync(anchorFile, 'utf8').trim();
  assert.match(expected, /^[0-9a-f]{64}$/);
  assert.equal(seal, expected, '封存裁判与登记锚不同');
  assert.equal(jsonDigest(body), expected, '裁判记录内容与独立锚不同');
  assert.equal(body.format, format);
  assert.deepEqual(body.program, program());
  assert.deepEqual(body.boundaries, boundaries);
  checkObservations(body);
  return evidence;
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    assert(args.length === 1 && ['--capture', '--verify'].includes(args[0]), '用法为 --capture 或 --verify');
    if (args[0] === '--capture') console.log(JSON.stringify(await capture(), null, 2));
    else {
      const { seal, calls, ms } = verify();
      console.log(JSON.stringify({ verified: true, seal, calls, ms }, null, 2));
    }
  } catch (error) {
    process.stderr.write('切片裁判失败。' + error.message.replace(/\/(?:Users|home|private|tmp|Volumes)\/\S+/g, '<work>') + '\n');
    process.exitCode = 1;
  }
}
