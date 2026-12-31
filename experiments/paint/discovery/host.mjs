import { posix } from 'node:path';
import { createContext, compileFunction } from 'node:vm';
import { hash } from '../load.mjs';
import { typescript, ui } from './source.mjs';
import { inspect } from '../../../src/discovery/syntax.mjs';

const compiled = new Map();
const identity = (x) => x;
const init = (x) => (typeof x === 'function' ? x() : x);
const noop = () => {};
const named = new Proxy({}, { get: (_, name) => name });
const otherUI = new Proxy({}, { get: (_, name) => (name.startsWith('use') ? () => ({}) : name) });
const imports = {
  'lucide-react': named,
  '@tauri-apps/api/core': { isTauri: () => false },
  '@tauri-apps/api/window': {},
  'react/jsx-dev-runtime': {
    Fragment: 'fragment',
    jsxDEV: (type, props, key, _, source) => ({ type, props, key, source }),
  },
};
function code(file, source) {
  const key = file + hash(source);
  if (!compiled.has(key)) {
    const ts = typescript();
    const out = ts.transpileModule(
      source
        .replaceAll('import.meta.env.BASE_URL', "'/'")
        .replaceAll('import.meta.url', "'file:///fixture/'"),
      {
        fileName: file,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSXDev,
          esModuleInterop: true,
        },
      },
    );
    compiled.set(key, out.outputText);
  }
  return compiled.get(key);
}

// Only trusted local Paint sources. No general browser, filesystem bridge or service adapters.
export function host(repo) {
  const ts = typescript();
  const syntax = new Map(ui.filter(repo.has).map((f) => [f, inspect(ts, f, repo.read(f))]));
  const modules = new Map();
  let cells, index, scope, observed, counter, effects, touched;
  const react = {
    memo: identity,
    useCallback: identity,
    useEffect: (f, deps) => {
      // Permit only the panel's selection cleanup and tree expansion, never startup or I/O.
      if (
        (scope === 'App' && String(f).includes('if (maskEditing && !activeMaskEdit)')) ||
        (scope === 'LayerTree' && String(f).includes('setClosed('))
      ) {
        const key = scope + ':effect:' + index++,
          last = cells.get(key);
        if (!last || !deps || deps.some((v, i) => v !== last[i])) effects.push(f);
        cells.set(key, deps);
      }
    },
    useLayoutEffect: noop,
    useMemo: (f) => f(),
    useSyncExternalStore: (_, f) => f(),
    useRef: (v) => react.useState(() => ({ current: v }))[0],
    useState(v) {
      const key = scope + ':' + index++,
        storage = cells;
      if (!storage.has(key)) storage.set(key, init(v));
      return [
        storage.get(key),
        (next) => {
          const old = storage.get(key);
          const value = typeof next === 'function' ? next(old) : next;
          if (!Object.is(old, value)) touched = true;
          storage.set(key, value);
        },
      ];
    },
  };
  const ctx = createContext({
    TextEncoder,
    TextDecoder,
    URL,
    Blob,
    atob,
    btoa,
    structuredClone,
    localStorage: { getItem: () => null },
    crypto: { getRandomValues: (array) => array.fill(++counter) },
    __observe: (owner, vars) => {
      observed[owner] = vars;
    },
  });
  function load(file) {
    if (modules.has(file)) return modules.get(file);
    const exports = {};
    modules.set(file, exports);
    const require = (id) => {
      if (id === 'react') return react;
      if (Object.hasOwn(imports, id)) return imports[id];
      if (id.startsWith('@tauri-apps/')) return {};
      if (!id.startsWith('.')) throw Error('unexpected dependency ' + id + ' from ' + file);
      const base = posix.join(posix.dirname(file), id);
      if (
        base.startsWith('src/ui/') &&
        !ui.includes(base + '.tsx') &&
        !/^src\/ui\/(tools|useSmartObjects|useImageSelection|useLiquify|useLayerDrag)$/.test(base)
      )
        return otherUI;
      const path = [base + '.ts', base + '.tsx'].find(repo.has);
      if (!path) throw Error('missing module ' + base);
      return load(path);
    };
    const fn = compileFunction(
      code(file, syntax.get(file)?.instrumented ?? repo.read(file)),
      ['exports', 'require'],
      { filename: file, parsingContext: ctx },
    );
    fn(exports, require);
    return exports;
  }
  const { App } = load('src/ui/App.tsx');
  const targets = new Set(
    ui
      .slice(1)
      .filter(repo.has)
      .map((file) => load(file)[posix.basename(file, '.tsx')]),
  );
  function call(component, props) {
    scope = component.name;
    index = 0;
    return component(props);
  }
  function render(reset = false, depth = 0) {
    if (depth > 4) throw Error('non-quiescent render');
    if (reset) {
      cells = new Map();
      counter = 0;
    }
    observed = {};
    effects = [];
    touched = false;
    const nodes = [];
    function visit(n, inherited = false, group = '', key) {
      if (Array.isArray(n)) return n.forEach((child) => visit(child, inherited, group, key));
      if (!n?.props || n.props.hidden) return;
      const { type, props, source } = n;
      const disabled = !!(inherited || props.disabled);
      if (typeof type === 'function' && targets.has(type))
        return visit(call(type, props), inherited, group);
      key = n.key ?? key;
      if (source) nodes.push({ type, props, source, disabled, group, key });
      if (type === 'PanelPopover' && typeof props.children === 'function')
        return visit(props.children(noop), disabled, props.label);
      visit(
        props.children,
        inherited || (type === 'fieldset' && disabled),
        props['aria-label'] ?? group,
        key,
      );
    }
    visit(call(App, {}));
    for (const f of effects) f();
    if (touched) return render(false, depth + 1);
    return { nodes, observed };
  }
  return { render, syntax, project: load('src/editor/project.ts') };
}
