import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { posix } from 'node:path';
import { hash } from '../load.mjs';
import { snapshot, typescript, compiler } from '../discovery/source.mjs';
import { experiment } from './paint.mjs';
import { upperBounds } from '../../../src/observation/thresholds.mjs';

const cache = new Map();
// Reuse the fourth study's read-only snapshots. Resolve just the dependencies
// emitted by TypeScript, from the same source revision as each entry point.
export function build(repo) {
  const ts = typescript(),
    modules = new Map(),
    source = [];
  function load(file) {
    if (modules.has(file)) return modules.get(file);
    const id = modules.size;
    modules.set(file, id);
    const text = repo.read(file),
      signature = file + hash(text);
    if (!cache.has(signature))
      cache.set(
        signature,
        ts.transpileModule(text.replaceAll('import.meta.url', "'file:///fixture/'"), {
          fileName: file,
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
        }).outputText,
      );
    const body = cache.get(signature).replace(/require\("([^"]+)"\)/g, (_, spec) => {
      if (spec.startsWith('@tauri-apps/')) return '({isTauri:()=>false})';
      if (!spec.startsWith('.')) throw Error('external module ' + spec);
      const child = posix.join(posix.dirname(file), spec + '.ts');
      return 'use(' + load(child) + ')';
    });
    source[id] = 'function(exports,use){' + body + '\n}';
    return id;
  }
  const api = ['store', 'document', 'brush', 'mask', 'renderer', 'project', 'geometry'].map(
    (k) => k + ':use(' + load('src/editor/' + k + '.ts') + ')',
  );
  return (
    '(()=>{const modules=[' +
    source.join(',\n') +
    '],cache=[];function use(i){if(!cache[i])modules[i](cache[i]={},use);return cache[i]}' +
    'const api={' +
    api.join(',') +
    '};window.runExperiment=opts=>(' +
    experiment.toString() +
    ')(api,opts);})()'
  );
}
export function capture(ref, options) {
  const repo = snapshot(ref),
    code = build(repo);
  const out = execFileSync('python3', [fileURLToPath(new URL('browser.py', import.meta.url))], {
    input: JSON.stringify({ code, options }),
    maxBuffer: 32 * 1024 * 1024,
    timeout: 300000,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  return {
    source: repo.provenance(),
    hints: upperBounds(typescript(), 'src/editor/mask.ts', repo.read('src/editor/mask.ts')),
    compiler: compiler(),
    bundle: hash(code),
    options,
    ...JSON.parse(out),
  };
}
