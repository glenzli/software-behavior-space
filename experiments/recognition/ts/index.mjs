import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bind } from './bindings.mjs';
import { recognize } from './scan.mjs';

const siblingRoot = () => {
  const root = process.env.SBS_REPO_ROOT ?? fileURLToPath(new URL('../../../../', import.meta.url));
  assert(isAbsolute(root), 'SBS_REPO_ROOT 必须使用绝对路径');
  return root;
};
const compiler = { version: '6.0.3', sha256: '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39' };
const archiveFile = new URL('./evidence.json', import.meta.url);
const anchorFile = new URL('./evidence-seal.txt', import.meta.url);
const require = createRequire(import.meta.url);
const sha = input => createHash('sha256').update(input).digest('hex');
const hex = /^[0-9a-f]{64}$/;
const gitId = /^[0-9a-f]{40}$/;
const bookFile = 'app/src/components/studio/useIllustrationQueue.ts';
const rhythmRevision = '9483e6be8068c418273ae5a27abfb9c343f49894';
const fixed = [
  { id: 'book0', repo: 'storybook-co-editor', revision: '4e02c4ba73f99f635909b29bf05b0863659f4d12', file: bookFile },
  { id: 'book1', repo: 'storybook-co-editor', revision: '20acd8960ae4be26166aeda07c6f507dee2dc8bd', file: bookFile },
  { id: 'book2', repo: 'storybook-co-editor', revision: '9e3353d39418f1577248dfe74d986099ebd4e16f', file: bookFile },
  { id: 'midi', repo: 'rhythm', revision: rhythmRevision, file: 'src/music/midiImport.ts' },
  { id: 'play', repo: 'rhythm', revision: rhythmRevision, file: 'src/music/playback.ts' },
];

const assumptions = [
  '固定代码在可信环境中使用未改写的原生 Set、Map、JSON 与 Promise。',
  '数据是普通的不可变值，相关属性无 getter、代理和可重入的读取；明确标记未知调用、写入与挂起。',
  '同一登记使用同一稳定存储；React useRef.current 仅在此切片内仍指向原生初始集合时符合。',
  '词法键路径只标出构造读数；JSON 元组按元素顺序编码，区分域另行给出。',
  'finally 只覆盖进入该 try 后离开的路径；Promise 清理要求链已建立并最终完成。',
  '外部写入、动态别名、其他模块及未承认的控制流均未核验。',
];

const gitEnv = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
  GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };

function git(repo, args) {
  return execFileSync('git', ['--no-replace-objects', '-C', join(siblingRoot(), repo), ...args],
    { env: gitEnv, maxBuffer: 1_000_000, timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] });
}

function fixedSource({ repo, revision, file }) {
  const entry = git(repo, ['ls-tree', '-z', '--full-tree', revision, '--', file]).toString('utf8');
  const match = /^100(?:644|755) blob ([a-f0-9]{40})\t([^\0]+)\0$/.exec(entry);
  assert(match && match[2] === file, '固定源并非指定的普通 Git blob');
  const blob = match[1];
  const bytes = git(repo, ['cat-file', 'blob', blob]);
  const source = bytes.toString('utf8');
  assert(Buffer.from(source).equals(bytes), '固定源不是 UTF-8');
  return { source, blob, sha256: sha(bytes), bytes: bytes.length, lines: source.split(/\r\n|[\n\r\u2028\u2029]/).length };
}

export function loadTypeScript(path = process.env.SBS_RECOGNITION_TYPESCRIPT
  ?? join(siblingRoot(), 'storybook-co-editor/app/node_modules/typescript/lib/typescript.js')) {
  const before = performance.now();
  assert(isAbsolute(path), '编译器必须使用绝对路径');
  const bytes = readFileSync(path);
  assert.equal(sha(bytes), compiler.sha256, 'TypeScript 编译器字节不匹配');
  const ts = require(path);
  assert.equal(ts.version, compiler.version, 'TypeScript 版本不匹配');
  return { ts, bytes: bytes.length, ms: performance.now() - before };
}

export function capture() {
  const start = performance.now();
  const loaded = loadTypeScript();
  const rows = [];
  const records = fixed.map(spec => {
    const read = performance.now();
    const { source, ...origin } = fixedSource(spec);
    const bound = performance.now();
    const unit = bind(loaded.ts, spec.file, source);
    const recognized = performance.now();
    const sites = recognize(unit);
    rows.push({ id: spec.id, sourceMs: bound - read, astAndBindingsMs: recognized - bound,
      loweringMs: performance.now() - recognized });
    return { ...spec, ...origin, sites };
  });
  const timing = { compilerMs: loaded.ms, compilerBytes: loaded.bytes, records: rows, totalMs: performance.now() - start };
  const data = { format: 'sbs.recognition-ts/1', compiler, assumptions, records, timing };
  return { ...data, seal: sha(JSON.stringify(data)) };
}

function positioned(node, record) {
  return node && Number.isSafeInteger(node.line) && node.line > 0 && node.line <= record.lines
    && Number.isSafeInteger(node.column) && node.column > 0;
}

export function verify() {
  const evidence = JSON.parse(readFileSync(archiveFile, 'utf8'));
  const pin = readFileSync(anchorFile, 'utf8').trim();
  const { seal, ...data } = evidence;
  const { timing } = data;
  assert(hex.test(pin), '离线 TS 归档锚格式错误');
  assert.equal(seal, pin, '离线 TS 归档锚不匹配');
  assert.equal(sha(JSON.stringify(data)), pin, '离线 TS 归档内容不匹配');
  assert.equal(data.format, 'sbs.recognition-ts/1');
  assert.deepEqual(data.compiler, compiler);
  assert.deepEqual(data.assumptions, assumptions);
  assert.equal(data.records.length, fixed.length);
  assert.equal(timing.records.length, fixed.length);
  assert(Number.isSafeInteger(timing.compilerBytes) && timing.compilerBytes > 0);
  assert(Number.isFinite(timing.compilerMs) && timing.compilerMs >= 0);
  assert(Number.isFinite(timing.totalMs) && timing.totalMs >= 0);
  for (const [i, record] of data.records.entries()) {
    const { id, repo, revision, file } = record;
    assert.deepEqual({ id, repo, revision, file }, fixed[i]);
    assert(gitId.test(record.blob) && hex.test(record.sha256));
    assert(Number.isSafeInteger(record.bytes) && record.bytes > 0);
    assert(Number.isSafeInteger(record.lines) && record.lines > 0);
    assert(Array.isArray(record.sites));
    assert.equal(timing.records[i].id, id);
    for (const field of ['sourceMs', 'astAndBindingsMs', 'loweringMs']) {
      assert(Number.isFinite(timing.records[i][field]) && timing.records[i][field] >= 0);
    }
    let previous;
    for (const site of record.sites) {
      assert(positioned(site, record));
      assert(!previous || site.line > previous.line || site.line === previous.line && site.column > previous.column);
      previous = site;
      assert.equal(typeof site.owner, 'string');
      assert(site.ownerAt === null || positioned(site.ownerAt, record));
      assert.equal(typeof site.test.store, 'string');
      assert.equal(typeof site.test.key, 'string');
      assert(['absent', 'present', 'unknown'].includes(site.guard));
      assert(['same', 'different', 'unknown'].includes(site.receiver));
      assert(['same', 'different', 'unknown'].includes(site.operand));
      assert(['clear', 'suspend', 'opaque'].includes(site.gap));
      assert(['none', 'finally', 'promise-finally', 'unknown'].includes(site.release));
      assert([null, 'direct', 'json-tuple'].includes(site.encoding));
      assert(site.fields === null || Array.isArray(site.fields) && site.fields.every(field => typeof field === 'string'));
      assert(site.keyDependencies.every(position => positioned(position, record)));
      assert(site.blockers.every(position => positioned(position, record)));
      if (site.write !== null) {
        assert(positioned(site.write, record) && ['add', 'set'].includes(site.write.op));
        assert.equal(typeof site.write.store, 'string');
        assert.equal(typeof site.write.key, 'string');
      } else {
        assert(site.guard === 'unknown' && site.receiver === 'unknown' && site.operand === 'unknown');
      }
      if (['finally', 'promise-finally'].includes(site.release)) {
        assert(positioned(site.releaseAt, record) && positioned(site.releaseChain, record));
        assert(site.guard === 'absent' && site.receiver === 'same' && site.operand === 'same' && site.gap === 'clear');
      }
    }
  }
  return evidence;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2);
  assert(!args.length && ['capture', 'verify'].includes(command), '使用 index.mjs capture 或 verify');
  const evidence = command === 'capture' ? capture() : verify();
  if (command === 'capture') {
    writeFileSync(archiveFile, JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
    writeFileSync(anchorFile, evidence.seal + '\n', { flag: 'wx' });
  }
  console.log(JSON.stringify({ seal: evidence.seal,
    sites: Object.fromEntries(evidence.records.map(row => [row.id, row.sites.length])), timing: evidence.timing }, null, 2));
}
