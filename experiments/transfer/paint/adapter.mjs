import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const hookPath = 'src/ui/useImageSelection.ts';
const workerPath = 'src/editor/image-selection.worker.ts';
const geometryPath = 'src/editor/geometry.ts';
const packagePath = 'package.json';
const pixels = [0, 0, 0, 255, 20, 20, 20, 255, 70, 70, 70, 255];
const frame = { x: 0, y: 0, width: 3, height: 1 };
const plans = {
  direct: ['pick', 'deliver:0', 'apply'],
  queued: ['pick', 'change:8', 'deliver:0', 'deliver:0', 'apply'],
  overwritten: ['pick', 'change:8', 'change:75', 'deliver:0', 'deliver:0', 'apply'],
  transportCancel: ['pick', 'cancel', 'deliver:0'],
  injectedCancel: ['pick', 'cancel', 'inject:0'],
  replaced: ['pick', 'cancel', 'pick', 'inject:0', 'deliver:1', 'apply'],
  invalidated: ['pick', 'invalidate-and-deliver:0'],
  earlyApply: ['pick', 'apply', 'deliver:0'],
};

export const spec = {
  id: 'paint',
  repo: 'paint',
  language: 'TypeScript',
  before: 'a506f02e9821d3d6960dc80af7e7ce793c15f715',
  after: '6f740969ae0c6188e6845a9d62995f7890981669',
  question: '同样正在计算且预览未就绪时，排队的色彩范围更新会改变首次工作线程回复的可观察结果吗？',
  observe: ['working 和 preview', 'Worker 发出的查询序列', '提交的预览', '受控交付方式'],
  actions: ['pick', 'change:8', 'change:75', 'deliver:0', 'deliver:1', 'apply', 'cancel', 'inject:0', 'invalidate-and-deliver:0'],
  unknown: ['真实 React 调度、Worker 消息交付与取消竞态、页面并发', 'Canvas 取样、选区写回与渲染、其他工具模式'],
};

function json(value) {
  return JSON.parse(JSON.stringify(value));
}

function sha(text) {
  return createHash('sha256').update(text).digest('hex');
}

function git(repo, ...args) {
  return execFileSync('git', ['-C', repo, ...args]);
}

function write(root, relative, data) {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, data);
}

function compile(ts, file, source, broken = false) {
  let patchedURL = 0;
  let patchedQueue = 0;
  function transformer(context) {
    function visit(node) {
      if (ts.isPropertyAccessExpression(node) && ts.isMetaProperty(node.expression)
          && node.expression.keywordToken === ts.SyntaxKind.ImportKeyword && node.name.text === 'url') {
        patchedURL++;
        return context.factory.createStringLiteral('file:///sbs-paint/' + file);
      }
      if (broken && ts.isIfStatement(node) && node.expression.getText() === 'job.queued') {
        patchedQueue++;
        return context.factory.updateIfStatement(node, context.factory.createFalse(), node.thenStatement, node.elseStatement);
      }
      return ts.visitEachChild(node, visit, context);
    }
    return node => ts.visitNode(node, visit);
  }
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: file, reportDiagnostics: true, transformers: { before: [transformer] },
  });
  assert.deepEqual(output.diagnostics, []);
  assert.equal(patchedURL, file === hookPath ? 1 : 0);
  assert.equal(patchedQueue, broken ? 1 : 0);
  return output.outputText;
}

function inspect(ts, hook, geometry) {
  const source = ts.createSourceFile(hookPath, hook, ts.ScriptTarget.Latest, true);
  const definition = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'useImageSelection');
  assert(definition?.body);
  const declarations = definition.body.statements.filter(ts.isFunctionDeclaration);
  const named = Object.fromEntries(declarations.map(node => [node.name.text, sha(node.getText())]));
  const start = declarations.find(node => node.name.text === 'start');
  let handler;
  function visit(node) {
    if (ts.isBinaryExpression(node) && node.left.getText() === 'worker.onmessage' && ts.isArrowFunction(node.right)) {
      assert(!handler);
      handler = node.right;
    }
    ts.forEachChild(node, visit);
  }
  visit(start);
  assert(handler && ts.isBlock(handler.body));
  const guards = handler.body.statements.filter(ts.isIfStatement).map(node => node.expression.getText());
  assert.deepEqual(guards.slice(0, 3), ['session.current !== job', '!valid(job)', 'job.queued']);
  const geometryAst = ts.createSourceFile(geometryPath, geometry, ts.ScriptTarget.Latest, true);
  const declarationsWithClamp = geometryAst.statements.filter(ts.isVariableStatement).filter(statement =>
    statement.declarationList.declarations.some(declaration => declaration.name.getText() === 'clamp'));
  assert.equal(declarationsWithClamp.length, 1);
  const clamp = declarationsWithClamp[0].getText();
  return { hooks: named, guards, clamp };
}

function load(script, dependencies, globals = {}) {
  const sandbox = {
    exports: {},
    require(name) {
      assert(Object.hasOwn(dependencies, name), 'unmapped runtime import ' + name);
      return dependencies[name];
    },
    Error,
    ...globals,
  };
  script.runInNewContext(sandbox, { timeout: 1000 });
  return sandbox.exports;
}

// Each action or message delivery completes before the hook is rerendered.
function reactHarness() {
  const slots = [];
  let offset = 0;
  const effects = [];
  function cell(kind, initial) {
    const index = offset++;
    slots[index] ??= { kind, value: initial };
    assert.equal(slots[index].kind, kind);
    return slots[index];
  }
  return {
    api: {
      useRef(initial) { return cell('ref', { current: initial }).value; },
      useState(initial) {
        const slot = cell('state', initial);
        return [slot.value, next => { slot.value = next; }];
      },
      useEffect(fn, dependencies) {
        const slot = cell('effect', null);
        if (slot.value && dependencies.every((value, index) => Object.is(slot.value[index], value))) return;
        slot.value = dependencies;
        effects.push(fn);
      },
    },
    render(fn) {
      offset = 0;
      const value = fn();
      for (const effect of effects.splice(0)) effect();
      return value;
    },
    session() { return slots[0].value.current; },
  };
}

function simulate(scripts, actions) {
  const react = reactHarness();
  const workers = [];
  const selected = [];
  const posts = [];
  const clamp = load(scripts.clamp, {}).clamp;
  let snapshot = { doc: { id: 'fixture-document', frame }, version: 0 };
  const editor = { getSnapshot: () => snapshot, commitPreview() {} };
  class ScheduledWorker {
    constructor(url, options) {
      assert.equal(url.pathname, '/sbs-paint/src/editor/image-selection.worker.ts');
      assert.equal(options.type, 'module');
      this.id = workers.length;
      this.buffered = [];
      const self = {
        postMessage: (reply, { transfer }) => {
          this.buffered.push(structuredClone(reply, { transfer }));
        },
      };
      load(scripts.worker, { './geometry': { clamp } }, { self });
      this.compute = self.onmessage;
      workers.push(this);
    }

    postMessage(query, transfer = []) {
      assert(!this.terminated, 'posting to terminated fixture worker');
      posts.push([this.id, query.kind === 'source' ? 'source' : query.tolerance]);
      this.compute({ data: structuredClone(query, { transfer }) });
    }

    terminate() {
      this.terminated = true;
    }

    deliver(injected) {
      if (this.terminated && !injected) return 'dropped-by-transport';
      const data = this.buffered.shift();
      assert(data, 'fixture delivery needs a computed reply');
      this.onmessage({ data });
      return injected ? 'injected-callback' : 'delivered';
    }
  }
  const sampling = {
    captureSelectionSource: () => ({
      rect: frame, source: { kind: 'source', width: 3, height: 1, scaleX: 1, scaleY: 1, pixels: new Uint8ClampedArray(pixels) },
    }),
    selectionSeed(point) {
      assert.equal(point.x, 0);
      assert.equal(point.y, 0);
      return 0;
    },
    selectionFromBitmap(_frame, _area, _width, _height, bitmap) {
      return bitmap ? { alpha: [...bitmap.alpha] } : null;
    },
  };
  const { useImageSelection } = load(scripts.hook, {
    react: react.api, '../editor/image-selection': sampling,
  }, { URL, Worker: ScheduledWorker });
  const render = () => react.render(() => useImageSelection(editor, snapshot, 'range', null, value => selected.push(value)));
  let controls = render();
  function observe() {
    const session = react.session();
    return json({
      working: controls.working, preview: controls.preview === undefined ? 'unset' : controls.preview,
      operation: controls.operation, error: controls.error, color: controls.color,
      session: session?.worker.id ?? null, running: session?.running ?? null, queued: session?.queued?.tolerance ?? null,
      selected, posts, terminated: workers.filter(worker => worker.terminated).map(worker => worker.id),
    });
  }
  return actions.map(action => {
    const [op, argument] = action.split(':');
    const before = observe();
    let transport = null;
    if (op === 'pick') controls.pick('range', { x: 0, y: 0 }, 'replace');
    else if (op === 'change') controls.changeRange({ tolerance: Number(argument), softness: 0 });
    else if (op === 'apply' || op === 'cancel') controls[op]();
    else {
      assert(['deliver', 'inject', 'invalidate-and-deliver'].includes(op), 'unexpected control action');
      if (op === 'invalidate-and-deliver') snapshot = { ...snapshot, version: snapshot.version + 1 };
      transport = workers[Number(argument)].deliver(op === 'inject');
    }
    controls = render();
    return { action, transport, before, after: observe() };
  });
}

export async function capture({ repo, work }) {
  assert(path.isAbsolute(repo) && path.isAbsolute(work));
  assert.deepEqual(readdirSync(work), []);
  const ts = require(require.resolve('typescript', { paths: [repo] }));
  const old = git(repo, 'ls-tree', '--full-tree', spec.before, '--', hookPath).toString().trim();
  assert.equal(old, '', '先前修订应无此 hook');
  const sources = {};
  const facts = {};
  for (const file of [hookPath, workerPath, geometryPath, packagePath]) {
    const raw = git(repo, 'show', spec.after + ':' + file);
    write(work, file, raw);
    sources[file] = raw.toString();
    facts[file] = { sha256: sha(raw) };
  }
  const { clamp, hooks, guards } = inspect(ts, sources[hookPath], sources[geometryPath]);
  const hook = compile(ts, hookPath, sources[hookPath]);
  const worker = compile(ts, workerPath, sources[workerPath]);
  const compiledClamp = compile(ts, geometryPath, clamp);
  const broken = compile(ts, hookPath, sources[hookPath], true);
  for (const [name, code] of Object.entries({ hook, worker, clamp: compiledClamp, broken })) write(work, 'compiled/' + name + '.cjs', code);
  const binaries = {
    hook: new vm.Script(hook, { filename: hookPath }),
    worker: new vm.Script(worker, { filename: workerPath }),
    clamp: new vm.Script(compiledClamp, { filename: geometryPath }),
  };
  const runs = Object.fromEntries(Object.entries(plans).map(([name, actions]) => [name, simulate(binaries, actions)]));
  const mutant = { ...binaries, hook: new vm.Script(broken, { filename: hookPath }) };
  return {
    schema: 1, before: { revision: spec.before, hookEntry: old, status: 'unsupported' },
    after: { revision: spec.after, files: facts, ast: { hooks, guards, clampSha256: sha(clamp) },
      packageTest: JSON.parse(sources[packagePath]).scripts.test ?? null },
    compiler: ts.version, inputs: { plans, pixels, frame },
    runs, negative: { edit: 'skip-queued-message-guard', run: simulate(mutant, plans.queued.slice(0, 3)) },
  };
}

const empty = 'unset';
const ready = {
  22: { alpha: [255, 255, 0] },
  8: { alpha: [255, 0] },
  75: { alpha: [255, 255, 255] },
};
function freshObservation() {
  return {
    working: false, preview: empty, operation: null, error: '', color: '',
    session: null, running: null, queued: null, posts: [], selected: [], terminated: [],
  };
}
function finish(state) {
  return { ...freshObservation(), posts: state.posts, selected: state.selected, terminated: [...state.terminated, state.session] };
}

// Oracle for the sealed actions. It uses expected fixture bitmaps, without running the hook or worker.
function expected(actions, skipQueue = false) {
  let state = freshObservation();
  const inFlight = [];
  return actions.map(step => {
    const before = structuredClone(state);
    let transport = null;
    const [action, argument] = step.split(':');
    const target = Number(argument);
    if (action === 'pick') {
      const session = inFlight.length;
      inFlight.push(22);
      state = { ...state, session, running: true, working: true, operation: 'range',
        posts: [...state.posts, [session, 'source'], [session, 22]] };
    } else if (action === 'change') {
      state.queued = target;
    } else if (action === 'cancel') {
      state = finish(state);
    } else if (action === 'apply') {
      if (!state.working && state.preview !== empty) {
        const preview = state.preview;
        state = finish(state);
        state.selected = [...state.selected, preview];
      }
    } else if (action === 'deliver' && state.terminated.includes(target)) {
      transport = 'dropped-by-transport';
    } else {
      transport = action === 'inject' ? 'injected-callback' : 'delivered';
      if (action === 'invalidate-and-deliver') state = finish(state);
      else if (target === state.session) {
        if (state.queued !== null && !skipQueue) {
          inFlight[target] = state.queued;
          state.posts = [...state.posts, [target, state.queued]];
          state.queued = null;
        } else {
          state.running = false;
          state.working = false;
          state.preview = ready[inFlight[target]];
          state.color = '#000000';
        }
      }
    }
    return { action: step, transport, before, after: structuredClone(state) };
  });
}

function visible(state) {
  return { working: state.working, preview: state.preview };
}

export function challenges(evidence) {
  const records = ['direct', 'queued', 'overwritten'].map(name => {
    const run = evidence.runs[name];
    const index = run.findIndex(step => step.action === 'deliver:0');
    const reply = run[index];
    assert.equal(reply.transport, 'delivered');
    return {
      id: 'paint-first-reply-' + name, scope: spec.after + ' / 色彩范围 / 首次正常投递',
      prefix: run.slice(0, index).map(step => step.action).join(' → '),
      coarse: visible(reply.before), facets: {
        queued: reply.before.queued !== null, queuedTolerance: reply.before.queued,
        running: reply.before.running, session: reply.before.session,
      },
      continuation: 'deliver:0', answer: visible(reply.after),
      post: reply.after,
    };
  });
  records.push({
    id: 'paint-old-hook-absent', scope: spec.before + ' / 色彩范围', prefix: '',
    coarse: null, facets: {}, continuation: 'deliver:0', status: evidence.before.status,
    answer: { module: hookPath, gitTreeEntry: evidence.before.hookEntry },
  });
  for (const name of ['queued', 'overwritten']) {
    const run = evidence.runs[name];
    const index = run.findIndex(step => step.action === 'deliver:0');
    const first = run[index];
    const second = run[index + 1];
    assert.equal(first.transport, 'delivered');
    assert.equal(second.transport, 'delivered');
    assert.equal(second.action, first.action);
    assert.deepEqual(first.after, second.before);
    const initial = records.find(row => row.id === 'paint-first-reply-' + name);
    records.push({
      ...initial, id: 'paint-two-replies-' + name, scope: spec.after + ' / 色彩范围 / 两次正常投递',
      continuation: 'deliver:0 → deliver:0', answer: visible(second.after), post: second.after,
    });
  }
  return records;
}

export function verify(evidence) {
  assert.equal(evidence.schema, 1);
  assert.deepEqual(evidence.inputs, { plans, pixels, frame });
  assert.deepEqual(evidence.before, { revision: spec.before, hookEntry: '', status: 'unsupported' });
  assert.equal(evidence.after.revision, spec.after);
  assert.match(evidence.compiler, /^\d+\.\d+\.\d+$/);
  assert.equal(evidence.after.packageTest, null);
  assert.deepEqual(Object.keys(evidence.after.files).sort(), [hookPath, workerPath, geometryPath, packagePath].sort());
  for (const { sha256 } of Object.values(evidence.after.files)) assert.match(sha256, /^[a-f0-9]{64}$/);
  for (const name of ['start', 'dispatch', 'request', 'cancel', 'valid', 'changeRange', 'apply']) {
    assert.match(evidence.after.ast.hooks[name], /^[a-f0-9]{64}$/);
  }
  assert.match(evidence.after.ast.clampSha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(evidence.after.ast.guards, ['session.current !== job', '!valid(job)', 'job.queued', "'error' in data"]);
  let checkedSteps = 0;
  assert.deepEqual(Object.keys(evidence.runs).sort(), Object.keys(plans).sort());
  for (const [name, actions] of Object.entries(plans)) {
    assert.deepEqual(evidence.runs[name], expected(actions), name);
    checkedSteps += actions.length;
  }
  assert.equal(evidence.negative.edit, 'skip-queued-message-guard');
  assert.deepEqual(evidence.negative.run, expected(plans.queued.slice(0, 3), true));
  assert.notDeepEqual(evidence.negative.run[2].after, evidence.runs.queued[2].after);
  const choices = challenges(evidence);
  assert.deepEqual(choices[0].coarse, choices[1].coarse);
  assert.notDeepEqual(choices[0].answer, choices[1].answer);
  assert.deepEqual(choices[1].answer, choices[2].answer);
  const [, , , , oneQueued, overwrittenQueue] = choices;
  assert.deepEqual(oneQueued.coarse, overwrittenQueue.coarse);
  assert.equal(oneQueued.facets.queued, overwrittenQueue.facets.queued);
  assert.notEqual(oneQueued.facets.queuedTolerance, overwrittenQueue.facets.queuedTolerance);
  assert.notDeepEqual(oneQueued.answer, overwrittenQueue.answer);
  return {
    summary: '相同忙碌且预览未设时，首次回复可以发布预览，也可以因有排队请求而只发送后续任务。两次排队只发送末次。',
    checkedScripts: Object.keys(plans).length, checkedSteps,
    sourceTestEntrypoint: evidence.after.packageTest, oldHook: 'unsupported',
    ignoredInjectedStale: true, terminatedTransportDrops: true, negativeControlDetected: true,
    witness: choices.slice(0, 2).map(({ prefix, continuation, answer }) => ({ prefix, continuation, answer })),
    twoReplyWitness: [oneQueued, overwrittenQueue].map(({ prefix, facets, continuation, answer }) =>
      ({ prefix, queued: facets.queued, tolerance: facets.queuedTolerance, continuation, answer })),
    unknown: spec.unknown,
  };
}
