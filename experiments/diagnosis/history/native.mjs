import assert from 'node:assert/strict';
import vm from 'node:vm';

// This function sees the original exports and fixture only. The predicted state is not a VM input.
function runFixture(input) {
  const injection = Error('injected-clone');
  let mode = 'ok';
  let trace = [];
  let notices = 0;
  const state = new exports.ProjectHistory(value => {
    trace.push({ kind: 'clone', args: [value], mode });
    if (mode === 'notify-ok' || mode === 'notify-throw') {
      notices++;
      trace.push({ kind: 'notice' });
    }
    if (mode === 'throw' || mode === 'notify-throw') {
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
  if (state.undo() === null) throw Error('前缀撤销不可用');
  const seeded = report(true);
  const push = next => {
    trace = [];
    mode = next;
    let ok = true;
    try { state.push(input.draft); } catch (error) {
      if (error !== injection) throw error;
      ok = false;
    }
    return report(ok);
  };
  return { id: input.id, seeded, first: push(input.modes[0]), retry: push(input.modes[1]) };
}

export function loadNative(ts, source, inputs) {
  const { outputText, diagnostics } = ts.transpileModule(source.text, { fileName: source.file, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  assert.equal(diagnostics.length, 0, 'History 原件转译失败');
  assert.doesNotMatch(outputText, /\brequire\s*\(/, 'History 隔离执行不得加载其他模块');
  const context = vm.createContext(Object.assign(Object.create(null), { structuredClone }),
    { codeGeneration: { strings: false, wasm: false } });
  const program = '"use strict"; const exports = Object.create(null);\n' + outputText;
  new vm.Script(program, { filename: 'diagnosis-history.original.cjs' }).runInContext(context, { timeout: 1500 });
  const call = new vm.Script('JSON.stringify(' + JSON.stringify(inputs) + '.map(' + runFixture.toString() + '));',
    { filename: 'diagnosis-history.calls.cjs' });
  return () => JSON.parse(call.runInContext(context, { timeout: 1500 }));
}
