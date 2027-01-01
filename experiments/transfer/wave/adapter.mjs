import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, dirname, join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const run = (file, args, options = {}) => exec(file, args, {
  timeout: 30_000, maxBuffer: 1_048_576, ...options,
});
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

const audio = 'cpp/echo-audio';
const reader = 'src/prepared_pcm_reader.cpp';
const cancellation = 'src/offline_render.cpp';
const upstreamTest = 'tests/assembly_playback_test.cpp';
const closure = [
  reader,
  'src/prepared_pcm_reader.hpp',
  'include/echo/audio/prepared_pcm_source.hpp',
  'include/echo/audio/offline_render.hpp',
];
const sources = [...closure, cancellation, upstreamTest];
const readiness = 'end <= available_bytes_ || (begin >= window_begin_ && end <= window_end_)';
const changedReadiness = 'end <= available_bytes_ || end <= window_end_';
const probe = new URL('./probe.cpp', import.meta.url);

export const spec = {
  id: 'wave',
  repo: 'wave',
  language: 'C++',
  before: 'e3c33d32acf3e8392be09b76870940ce3c91268d',
  after: 'dc8ce2d21b9d07ee9fd3201e2408cf1530971442',
  question: 'Wave 的准备态 PCM 读取从 std::ifstream 改为 stdio 后，已发布数据的读值和逻辑帧序是否保持，未发布洞是否仍受发布条件约束？',
  observe: ['打开结果、样本整数、读到的帧数、越界输出是否仍是哨兵', '可由连续读取区分的逻辑帧游标、取消与短读分类', '本次读取计入保留区与文件的字节请求量'],
  actions: ['打开', '按帧定位', '短块读取', '写入', '发布前缀或独立窗口', '门控取消', '结束'],
  unknown: ['已有读者在 staging 文件被改名为 cached 文件时的可观测行为', '桌面播放会话、底层缓冲、竞争调度与跨平台活性'],
};

function sourceTest(test) {
  const lines = test.toString().split('\n');
  const begin = lines.findIndex((line) => line.includes('void growing_pcm('));
  const from = (start, fragment) => {
    const index = lines.findIndex((line, i) => i > start && line.includes(fragment));
    return index === -1 ? null : index + 1;
  };
  assert(begin >= 0);
  const retainedCount = from(begin, 'assert(timing.retained_bytes ==');
  return {
    path: `${audio}/${upstreamTest}`,
    function: 'growing_pcm',
    line: begin + 1,
    blockEquality: from(begin, 'assert(std::equal(actual.begin(), actual.end(), expected.begin()));'),
    retainedCount,
    fileCount: from(begin, 'assert(timing.file_bytes =='),
    hole: from(begin, 'A backward seek still cannot cross the hole'),
    execution: 'read-only',
  };
}

async function build(compiler, work, variant) {
  const directory = join(work, variant);
  const flags = ['-std=c++20', '-O0', '-pthread', '-Iinclude', '-Isrc'];
  const { stdout: deps } = await run(compiler, [...flags, '-MM', '-MT', 'reader', reader], { cwd: directory });
  const dependencies = deps.replace(/\\\n/g, '').trim().split(/\s+/).slice(1)
    .filter((path) => !isAbsolute(path)).sort();
  const command = [...flags, reader, cancellation, 'probe.cpp', '-o', 'probe'];
  await run(compiler, command, { cwd: directory });
  const { stdout } = await run(join(directory, 'probe'), [], { cwd: directory, timeout: 8_000 });
  return { dependencies, command, trace: stdout.trim().split('\n').map((line) => JSON.parse(line)) };
}

export async function capture({ repo, work }) {
  assert(isAbsolute(repo) && isAbsolute(work), 'Wave repo and scratch directory must be absolute');
  await mkdir(work, { recursive: true });
  const compiler = process.env.CXX || 'clang++';
  const { stdout: compilerVersion } = await run(compiler, ['--version'], { cwd: work });
  const toolchain = compilerVersion.trim().split('\n').slice(0, 2);
  const probeBytes = await readFile(probe);
  const variants = {};
  let afterBytes;
  for (const [variant, revision] of [['before', spec.before], ['after', spec.after]]) {
    const directory = join(work, variant);
    await mkdir(directory);
    const manifest = {};
    let test;
    for (const path of sources) {
      const sourcePath = `${audio}/${path}`;
      const { stdout: bytes } = await run('git', ['-C', repo, 'show', `${revision}:${sourcePath}`], {
        cwd: work,
        encoding: 'buffer',
      });
      const target = join(directory, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, bytes);
      manifest[sourcePath] = hash(bytes);
      if (path === upstreamTest) test = sourceTest(bytes);
      if (variant === 'after' && path === reader) afterBytes = bytes;
    }
    await writeFile(join(directory, 'probe.cpp'), probeBytes);
    variants[variant] = { revision, manifest, upstreamTest: test, ...await build(compiler, work, variant) };
  }

  const patched = afterBytes.toString();
  assert.equal(patched.split(readiness).length, 2, 'readiness control must alter one expression');
  const changed = patched.replace(readiness, changedReadiness);
  const negative = join(work, 'negative');
  await mkdir(negative);
  for (const path of [...closure, cancellation]) {
    const target = join(negative, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, path === reader ? changed : await readFile(join(work, 'after', path)));
  }
  await writeFile(join(negative, 'probe.cpp'), probeBytes);
  variants.negative = {
    revision: spec.after,
    controlledInjection: {
      file: `${audio}/${reader}`,
      before: readiness,
      after: changedReadiness,
      upstreamSha256: hash(afterBytes),
      changedSha256: hash(changed),
    },
    ...await build(compiler, work, 'negative'),
  };
  return { id: spec.id, format: 1, probeSha256: hash(probeBytes), toolchain, inputs, variants };
}

const samples = (bits) => {
  const limit = 2 ** (bits - 1);
  return [[0, 1], [-1, -limit], [limit - 1, 0], [limit / 2, -limit / 2],
    [-17, 37], [256, -257], [513, -1023], [-31, 63]];
};
function floatBits(value) {
  const number = new DataView(new ArrayBuffer(4));
  number.setFloat32(0, value);
  return number.getUint32(0);
}
const completeScript = (end) => [
  ['write', 0, end], ['open'], ['read', 3], ['read', 0], ['read', 6],
  ['seek', 7], ['read', 6], ['read', 2], ['seek', 99], ['read', 2],
];
const inputs = {
  sampleRate: 48_000,
  channels: 2,
  headerBytes: 44,
  cases: {
    complete16: { bits: 16, samples: samples(16), actions: completeScript(76) },
    complete24: { bits: 24, samples: samples(24), actions: completeScript(92) },
    unsupported: { bits: 32, samples: samples(24), actions: [['write', 0, 92], ['open']] },
    truncated24: { bits: 24, samples: samples(24), actions: [['write', 0, 50], ['open']] },
    progressive24: {
      bits: 24,
      samples: samples(24),
      progressive: true,
      actions: [
        ['retain', 4, 2], ['write', 0, 56], ['publish-prefix', 56],
        ['write', 68, 86], ['publish-window', 68, 86], ['open'], ['read', 2],
        ['seek', 4], ['read', 2], ['read', 4], ['begin-read', 2, 'extend-at-gate'],
        ['write', 86, 92], ['publish-window', 68, 92], ['read', 2, 'extend-at-gate'],
        ['seek', 2], ['read', 2, 'cancel-at-gate'],
        ['write', 56, 68], ['publish-prefix', 68], ['read', 2, 'cancel-at-gate'],
        ['finish'], ['seek', 6], ['read', 4],
      ],
    },
    overpublished24: {
      bits: 24,
      samples: samples(24),
      progressive: true,
      producerPromiseViolated: true,
      actions: [
        ['write', 0, 50], ['publish-prefix', 56], ['open'], ['read', 4], ['read', 2],
      ],
    },
  },
};

function expected(variant) {
  const trace = [];
  const probes = [];
  for (const [name, fixture] of Object.entries(inputs.cases)) {
    const stride = fixture.bits / 4;
    let cursor = 0;
    let fileEnd = 0;
    let available = 0;
    let window = [0, 0];
    let retained = [0, 0];
    const written = new Set();
    const byte = (frame) => inputs.headerBytes + frame * stride;
    for (const [op, first, second] of fixture.actions) {
      const row = { case: name, op };
      switch (op) {
        case 'write':
          Object.assign(row, { begin: first, end: second });
          fileEnd = Math.max(fileEnd, second);
          for (let offset = first; offset < second; offset++) written.add(offset);
          break;
        case 'publish-prefix':
          row.end = first;
          if (first > available) available = first < window[0] ? first : Math.max(first, window[1]);
          break;
        case 'publish-window':
          Object.assign(row, { begin: first, end: second });
          window = [first, second];
          available = Math.max(available, inputs.headerBytes);
          break;
        case 'retain':
          Object.assign(row, { firstFrame: first, frameCount: second });
          retained = [byte(first), byte(first + second)];
          break;
        case 'open': {
          row.progressive = Boolean(fixture.progressive);
          row.result = 'ok';
          if (fixture.bits === 32) row.result = 'fallback';
          else if (!row.progressive && fileEnd < byte(fixture.samples.length)) row.result = 'truncated';
          break;
        }
        case 'seek':
          row.frame = first;
          cursor = Math.min(first, fixture.samples.length);
          break;
        case 'begin-read':
          Object.assign(row, { capacitySamples: first, mode: second });
          break;
        case 'read': {
          const mode = second ?? 'direct';
          const count = Math.min(Math.floor(first / 2), fixture.samples.length - cursor);
          const start = byte(cursor);
          const end = byte(cursor + count);
          const pastWindowStart = start >= window[0] || variant === 'negative';
          const ready = !fixture.progressive || end <= available || (pastWindowStart && end <= window[1]);
          const isRetained = fixture.progressive && start >= retained[0] && end <= retained[1];
          const bytes = count * stride;
          Object.assign(row, {
            capacitySamples: first, mode, gateEntered: mode !== 'direct', result: 'ok',
            frames: count, samples: [], sampleBits: [], tailIntact: true, retainedBytes: 0,
            fileBytes: variant === 'before' ? null : 0,
          });
          if (mode === 'cancel-at-gate') {
            probes.push({ index: trace.length, cursor, available, window, retained });
          }
          if (!ready && mode === 'cancel-at-gate') {
            Object.assign(row, { result: 'cancelled', frames: 0 });
            break;
          }
          assert(ready || count === 0);
          if (!count) break;
          if (isRetained) row.retainedBytes = bytes;
          if (!isRetained && variant !== 'before') row.fileBytes = bytes;
          if (!isRetained && end > fileEnd) {
            Object.assign(row, { result: 'short-read', frames: 0 });
            break;
          }
          row.samples = fixture.samples.slice(cursor, cursor + count).flatMap((sample, index) => {
            return written.has(byte(cursor + index)) ? sample : [0, 0];
          });
          row.sampleBits = row.samples.map((sample) => floatBits(sample / 2 ** (fixture.bits - 1)));
          cursor += count;
          break;
        }
        case 'finish':
          break;
        default:
          assert.fail(`unknown scripted op ${op}`);
      }
      trace.push(row);
    }
  }
  return { trace, probes };
}

function observeRead(row) {
  const { result, frames, samples: decoded } = row;
  return { result, frames, samples: decoded };
}

export function challenges(evidence) {
  const { probes } = expected('after');
  return probes.map(({ index, cursor, available, window, retained }, i) => ({
    id: ['wave-hole-before-fill', 'wave-hole-after-fill'][i],
    scope: `${spec.after}:progressive24:PCM read result`,
    prefix: [
      '发布前缀与独立末端窗口，定位帧 2，中间字节尚未发布',
      '第一次门控取消，写入帧 2 至 3 并发布衔接前缀，逻辑游标仍在帧 2',
    ][i],
    coarse: { positionFrame: cursor, state: 'open' },
    facets: { prefixBytes: available, windowBytes: window, retainedBytes: retained },
    continuation: '读取至多 1 帧，请求在首次取消回调之后取消等待',
    answer: observeRead(evidence.variants.after.trace[index]),
  }));
}

export function verify(evidence) {
  assert.equal(evidence.id, spec.id);
  assert.equal(evidence.format, 1);
  assert.match(evidence.probeSha256, /^[0-9a-f]{64}$/);
  assert(Array.isArray(evidence.toolchain) && evidence.toolchain.length >= 1);
  assert.deepEqual(evidence.inputs, inputs);
  assert.deepEqual(Object.keys(evidence.variants).sort(), ['after', 'before', 'negative']);
  for (const [variant, data] of Object.entries(evidence.variants)) {
    assert.equal(data.revision, variant === 'before' ? spec.before : spec.after);
    assert.deepEqual(data.dependencies, [...closure].sort());
    assert.deepEqual(data.command, ['-std=c++20', '-O0', '-pthread', '-Iinclude', '-Isrc',
      reader, cancellation, 'probe.cpp', '-o', 'probe']);
    assert.deepEqual(data.trace, expected(variant).trace, `${variant} native trace disagrees with the bounded oracle`);
    if (variant === 'negative') continue;
    assert.deepEqual(Object.keys(data.manifest).sort(), sources.map((path) => `${audio}/${path}`).sort());
    for (const digest of Object.values(data.manifest)) assert.match(digest, /^[0-9a-f]{64}$/);
    const test = data.upstreamTest;
    assert.equal(test.execution, 'read-only');
    assert.equal(test.path, `${audio}/${upstreamTest}`);
    assert.equal(test.function, 'growing_pcm');
    assert(test.line < test.blockEquality && test.blockEquality < test.retainedCount && test.retainedCount < test.hole);
    if (variant === 'before') assert.equal(test.fileCount, null);
    else assert(test.retainedCount < test.fileCount && test.fileCount < test.hole);
  }
  const { before, after, negative } = evidence.variants;
  const core = (trace) => trace.map(({ fileBytes, ...row }) => row);
  assert.deepEqual(core(before.trace), core(after.trace));
  const injection = negative.controlledInjection;
  assert.deepEqual(injection, {
    file: `${audio}/${reader}`, before: readiness, after: changedReadiness,
    upstreamSha256: after.manifest[`${audio}/${reader}`], changedSha256: injection.changedSha256,
  });
  assert.match(injection.changedSha256, /^[0-9a-f]{64}$/);
  assert.notEqual(injection.changedSha256, injection.upstreamSha256);
  const pair = challenges(evidence);
  assert.deepEqual(pair[0].coarse, pair[1].coarse);
  assert.equal(pair[0].continuation, pair[1].continuation);
  assert.notDeepEqual(pair[0].answer, pair[1].answer);
  const negativeRow = negative.trace[expected('after').probes[0].index];
  assert.equal(negativeRow.result, 'ok');
  assert.deepEqual(negativeRow.samples, [0, 0]);
  const reads = after.trace.filter(({ op }) => op === 'read');
  return {
    summary: '两个 Wave 固定修订在相同脚本下的样本、逻辑帧序、打开与错误结果一致。删掉发布窗口下界的受控版本会将未发布洞读成零。',
    cases: Object.keys(inputs.cases).length,
    traceRowsPerVariant: after.trace.length,
    readsPerVariant: reads.length,
    repositoryTest: 'growing_pcm 的相关断言已对照阅源，隔离探针运行了对应的读值、保留区跨界与洞条件',
    newFileBytes: '请求的文件字节计数一次，包括失败的短读；它不表示实际传输量',
    negative: { original: pair[0].answer, injected: observeRead(negativeRow) },
    unknown: spec.unknown,
  };
}
