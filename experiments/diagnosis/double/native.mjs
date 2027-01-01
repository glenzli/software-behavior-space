import assert from 'node:assert/strict';
import vm from 'node:vm';

// The VM receives the synthetic fixture and the copy schedule, without the expected trace.
function runFixture(input) {
  const injection = Error('injected-clone');
  let mode = 'ok';
  let trace = [];
  let notices = 0;
  let future;
  let futureAtClone = null;
  const state = new exports.ProjectHistory(value => {
    trace.push({ kind: 'clone', args: [value], mode });
    if (future !== undefined) futureAtClone = state.entries.includes(future);
    if (mode === 'notify-twice-ok') {
      for (let index = 0; index < 2; index++) {
        notices++;
        trace.push({ kind: 'notice' });
      }
    }
    if (mode === 'throw') {
      trace.push({ kind: 'throw', reason: 'injected-clone' });
      throw injection;
    }
    return structuredClone(value);
  }, 50, (left, right) => {
    const equal = exports.sameProjectContent(left, right);
    trace.push({ kind: 'compare', args: [left, right], equal });
    return equal;
  });
  const report = ok => ({ ok, canUndo: state.canUndo, canRedo: state.canRedo, notices, cursor: state.index,
    length: state.entries.length, eq: trace.find(event => event.kind === 'compare')?.equal ?? null,
    current: state.entries[state.index], entries: [...state.entries], trace });
  const [a, b, c] = input.history;
  state.reset(a);
  state.push(b);
  state.push(c);
  if (state.undo() === null || state.index !== 1 || state.entries.length !== 3) throw Error('前缀未建立未来项');
  future = state.entries[2];
  const seeded = report(true);
  const push = next => {
    trace = [];
    mode = next;
    futureAtClone = null;
    const pushArgument = input.draft;
    let ok = true;
    try { state.push(pushArgument); } catch (error) {
      if (error !== injection) throw error;
      ok = false;
    }
    return { ...report(ok), pushArgument, futureAtClone,
      truncated: futureAtClone === false || !state.entries.includes(future) };
  };
  return { id: input.id, seeded, first: push(input.modes[0]), retry: push(input.modes[1]) };
}

export function loadNative(ts, source, input) {
  const { outputText, diagnostics } = ts.transpileModule(source.text, { fileName: source.file, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  assert.equal(diagnostics.length, 0, 'History 原件转译失败');
  assert.doesNotMatch(outputText, /\brequire\s*\(/, '双通知原件不得加载其他模块');
  const context = vm.createContext(Object.assign(Object.create(null), { structuredClone }),
    { codeGeneration: { strings: false, wasm: false } });
  new vm.Script('"use strict"; const exports = Object.create(null);\n' + outputText,
    { filename: 'diagnosis-double.original.cjs' }).runInContext(context, { timeout: 1500 });
  const call = new vm.Script('JSON.stringify((' + runFixture.toString() + ')(' + JSON.stringify(input) + '));',
    { filename: 'diagnosis-double.calls.cjs' });
  return () => JSON.parse(call.runInContext(context, { timeout: 1500 }));
}
