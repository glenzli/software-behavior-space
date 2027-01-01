import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import { fixtures } from './fixtures.mjs';

const exec = promisify(execFile);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const versions = ['before', 'after'];
export const paths = [
  'qml/ReviewSelectionState.qml',
  'qml/ReviewComparisonState.qml',
  'qml/ReviewWorkspace.qml',
  'tests/review_comparison_state_contract_test.cpp',
];

function workspaceEntry(source, version) {
  const text = source.toString('utf8');
  const opening = '    function compareSelectedPhotos() {\n';
  const start = text.indexOf(opening);
  const end = text.indexOf('\n    }\n', start);
  assert.ok(start >= 0 && text.lastIndexOf(opening) === start && end > start, 'workspace entry boundary');
  const entry = text.slice(start, end + 6);
  assert.ok(text.includes('readonly property alias selectedPhotoCount: selectionState.selectedPhotoCount'));
  if (version === 'before') {
    for (const token of ['selectedPhotoCount !== 2', 'selectedVisualSnapshots()',
      'snapshots.length !== 2', 'startSelectedComparison(snapshots[0], snapshots[1])']) {
      assert.ok(entry.includes(token), token);
    }
  } else {
    for (const token of ['selectedPhotoCount < 2', 'selectedVisualSnapshots(true)', 'startGroupComparison(']) {
      assert.ok(entry.includes(token), token);
    }
  }
  assert.ok(entry.includes('comparison.compareMode') && entry.includes('culling.arenaActive'));
  return entry;
}

async function readSources(repo, revision) {
  return Promise.all(paths.map(async path => {
    const { stdout } = await exec('git',
      ['--no-optional-locks', '--no-replace-objects', '-C', repo, 'show',
        '--no-ext-diff', '--no-textconv', revision + ':apps/desktop/' + path],
      { encoding: 'buffer', env: { ...process.env, GIT_NO_LAZY_FETCH: '1' } });
    return stdout;
  }));
}

const command = (file, args, options) =>
  exec(file, args, { timeout: 30000, maxBuffer: 2 ** 20, ...options });

async function qtTools() {
  const query = async (...args) => (await command('pkg-config', args)).stdout.trim();
  const flags = await query('--cflags', '--libs', 'Qt6Core', 'Qt6Qml');
  assert.ok(!/["'\\]/.test(flags), 'this adapter needs unquoted pkg-config Qt flags');
  const libdir = await query('--variable=libdir', 'Qt6Core');
  const moc = join(await query('--variable=libexecdir', 'Qt6Core'), 'moc');
  return {
    flags: ['-std=c++20', '-fPIC', ...flags.split(/\s+/), '-Wl,-rpath,' + libdir],
    version: await query('--modversion', 'Qt6Core'),
    moc,
  };
}

async function capturedRevision(repo, spec, version, work, tools, template, env) {
  const source = await readSources(repo, spec[version]);
  const cwd = join(work, version);
  const qml = join(cwd, 'qml');
  await mkdir(qml, { recursive: true });
  const contractName = 'review_comparison_state_contract_test';
  const entry = workspaceEntry(source[2], version);
  const selectionSource = source[0].toString('utf8');
  const supportsWaiting = selectionSource.includes('function selectedVisualSnapshots(includeWaiting = false)');
  const expectedSelectionMethod = supportsWaiting ? 'function selectedVisualSnapshots(includeWaiting = false)'
    : 'function selectedVisualSnapshots()';
  assert.ok(selectionSource.includes(expectedSelectionMethod) && supportsWaiting === (version === 'after'));
  const probe = template.replace('    // WORKSPACE_ENTRY', entry)
    .replace('/* WAITING_PARAMETER */ false', String(supportsWaiting));
  assert.ok(!probe.includes('WORKSPACE_ENTRY') && !probe.includes('WAITING_PARAMETER'));
  await Promise.all([
    writeFile(join(cwd, contractName + '.cpp'), source[3]),
    writeFile(join(cwd, paths[0]), source[0]),
    writeFile(join(cwd, paths[1]), source[1]),
    writeFile(join(qml, 'Probe.qml'), probe),
  ]);
  const options = { cwd, env };
  await command(tools.moc, [contractName + '.cpp', '-o', contractName + '.moc'], options);
  await command('c++', [contractName + '.cpp', '-o', contractName,
    '-DSHADOW_DESKTOP_SOURCE_DIR="' + cwd + '"', ...tools.flags], options);
  await command(join(cwd, contractName), [], options);
  const { stdout } = await command(join(work, 'probe'), [join(qml, 'Probe.qml'), join(work, 'fixtures.json')], options);
  return {
    originals: Object.fromEntries(paths.map((path, index) => ['apps/desktop/' + path, sha256(source[index])])),
    projection: { compareSelectedPhotos: sha256(entry), scaffold: sha256(probe) },
    sourceTest: { path: 'apps/desktop/' + paths[3], result: 'passed' },
    records: stdout.trim().split('\n').map(line => JSON.parse(line)),
  };
}

export async function captureNative(spec, { repo, work }) {
  assert.ok(isAbsolute(repo) && isAbsolute(work), 'capture needs absolute repo and work directory');
  assert.deepEqual(await readdir(work), [], 'capture needs empty work directory');
  work = await realpath(work);
  const env = {
    ...process.env,
    TMPDIR: work,
    TMP: work,
    TEMP: work,
    XDG_CACHE_HOME: join(work, 'xdg-cache'),
    QML_DISABLE_DISK_CACHE: '1',
  };
  const tools = await qtTools();
  const [template, cpp] = await Promise.all([
    readFile(new URL('./Probe.qml', import.meta.url), 'utf8'),
    readFile(new URL('./probe.cpp', import.meta.url)),
  ]);
  await Promise.all([
    writeFile(join(work, 'probe.cpp'), cpp),
    writeFile(join(work, 'fixtures.json'), JSON.stringify(fixtures)),
  ]);
  await command('c++', ['probe.cpp', '-o', 'probe', ...tools.flags], { cwd: work, env });
  const captures = {};
  for (const version of versions) {
    captures[version] = await capturedRevision(repo, spec, version, work, tools, template, env);
  }
  const { stdout: compiler } = await command('c++', ['--version'], { cwd: work, env });
  return {
    toolchain: { qt: tools.version, compiler: compiler.split('\n')[0], platform: process.platform, arch: process.arch },
    fixtures,
    captures,
  };
}
