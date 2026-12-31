import { registerHooks, createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export const hash = (data) => createHash('sha256').update(data).digest('hex');
export const paintRoot = resolve(process.env.PAINT_ROOT ?? '../paint');

// The two local functions belong to the React closure. Extract their actual bodies by AST,
// bind the narrow UI fixture explicitly, and let unexpected new dependencies fail the run.
async function compileSave(ts, source, serial) {
  const file = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = new Map();
  function visit(n) {
    if (ts.isFunctionDeclaration(n) && [serial ? 'run' : 'transferFile', 'save'].includes(n.name?.text)) {
      if (found.has(n.name.text)) throw new Error('ambiguous UI entry ' + n.name.text);
      found.set(n.name.text, n.getText(file));
    }
    ts.forEachChild(n, visit);
  }
  visit(file);
  if (found.size !== 2) throw new Error('Paint save entries changed');
  const code = [
    'export function bind({ editor, retainDocument, prepareFileSave, projectExtension, encodeProject,',
    '  recovery, setTransfer, setMessage, saveFile, setBusy }) {',
    '  const starting=false, objectEdit=false, task={current:false},',
    '        gestureRef={current:false}, transferring={current:false};',
    ...found.values(),
    '  return save;',
    '}',
  ].join('\n');
  const out = ts.transpileModule(code, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  });
  const { bind } = await import(
    'data:text/javascript;base64,' + Buffer.from(out.outputText).toString('base64')
  );
  return { bind, functions: Object.fromEntries([...found].map(([name, body]) => [name, hash(body)])) };
}

export async function loadPaint(root = paintRoot, revision = null, serial = false) {
  const base = pathToFileURL(root + '/');
  const sources = {};
  const git = (...args) => execFileSync('git', ['-C', root, ...args]);
  if (revision && !/^[a-f0-9]{40}$/.test(revision)) throw new Error('pinned revision required');
  function read(name) {
    const data =
      revision && name.startsWith('src/')
        ? git('show', revision + ':' + name)
        : readFileSync(resolve(root, name));
    sources[name] = hash(data);
    return data.toString('utf8');
  }
  const ts = createRequire(base.href + 'package.json')('typescript');
  const ui = await compileSave(ts, read('src/ui/App.tsx'), serial);
  read('package-lock.json');
  const virtual = (url) => url.href + '?source=' + revision;
  const hooks = registerHooks({
    resolve(id, ctx, next) {
      if (revision) {
        if (id.startsWith(base.href + 'src/')) return { url: virtual(new URL(id)), shortCircuit: true };
        if (id.startsWith('.') && ctx.parentURL?.startsWith(base.href + 'src/')) {
          const url = new URL(id.endsWith('.ts') ? id : id + '.ts', ctx.parentURL);
          if (!url.href.startsWith(base.href + 'src/')) throw new Error('unexpected source ' + id);
          return { url: virtual(url), shortCircuit: true };
        }
      }
      if (
        id.startsWith('.') &&
        ctx.parentURL?.startsWith(base.href + 'src/') &&
        ctx.parentURL.endsWith('.ts') &&
        !id.endsWith('.ts')
      )
        id += '.ts';
      return next(id, ctx);
    },
    load(url, ctx, next) {
      if (revision && url.startsWith(base.href + 'src/')) {
        const source = read(relative(root, fileURLToPath(url)));
        return { source, format: 'module-typescript', shortCircuit: true };
      }
      if (url.startsWith(base.href) && /\.(ts|js|mjs)$/.test(url)) read(relative(root, fileURLToPath(url)));
      return next(url, ctx);
    },
  });
  const editor = (file) => import(new URL('src/editor/' + file + '.ts', base));
  try {
    const { EditorStore } = await editor('store');
    const { retainDocument } = await editor('document');
    const { encodeProject, decodeProject } = await editor('project');
    const { ProjectRecovery, readRecovery } = await editor('recovery');
    const { prepareFileSave, projectExtension, saveFile } = await editor('files');
    const evidence = {
      node: process.version,
      typescript: ts.version,
      head: revision ?? git('rev-parse', 'HEAD').toString().trim(),
      workingTree: !revision,
      ui: ui.functions,
      sources: Object.fromEntries(Object.entries(sources).sort()),
    };
    return {
      EditorStore,
      retainDocument,
      encodeProject,
      decodeProject,
      ProjectRecovery,
      readRecovery,
      saveFile,
      prepareFileSave,
      projectExtension,
      bind: ui.bind,
      evidence,
      checkSources() {
        for (const [name, digest] of Object.entries(evidence.sources)) {
          if (revision && name.startsWith('src/')) continue;
          if (hash(readFileSync(resolve(root, name))) !== digest) throw new Error('source drift: ' + name);
        }
      },
    };
  } finally {
    hooks.deregister();
  }
}
