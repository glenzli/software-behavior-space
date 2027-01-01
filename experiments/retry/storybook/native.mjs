import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import vm from 'node:vm';
import { compare } from './plan.mjs';
import { identifier, need } from './source.mjs';

function observeClass(input) {
  const { cases, realClone } = input;
  const ProjectHistory = exports.ProjectHistory;
  function lane(entry, modes) {
    const { entries, action, index } = entry;
    let mode = 'setup', calls, events;
    function clone(value) {
      if (mode !== 'setup') {
        calls.push({ name: 'clone', args: [value], cursorAtCall: history.index });
        if (mode.startsWith('noisy-')) events.push({ event: 'clone-observed', values: [value] });
        if (mode.endsWith('-throw')) throw Error('clone-rejected');
      }
      return realClone(value);
    }
    const history = new ProjectHistory(clone, 50, () => false);
    history.reset(entries[0]);
    for (const next of entries.slice(1)) history.push(next);
    for (let cursor = entries.length - 1; cursor > index; cursor--) history.undo();
    function visible() {
      return { index: history.index, entries: [...history.entries], canUndo: history.canUndo, canRedo: history.canRedo };
    }
    if (history.index !== index || JSON.stringify(history.entries) !== JSON.stringify(entries)) throw Error('invalid-history-fixture-setup');
    const rows = [];
    for (const [step, programmed] of modes.entries()) {
      if (step > 0 && rows.at(-1).status !== 'throw') break;
      mode = programmed;
      calls = [];
      events = [];
      const before = visible();
      let status = 'returned', value = null, reason;
      try { value = history[action](); }
      catch (error) { status = 'throw'; reason = String(error.message); }
      rows.push({ before, status, value, ...(reason ? { reason } : {}), after: visible(), calls, events });
    }
    return rows;
  }
  return cases.map(entry => ({ id: entry.id, retry: lane(entry, entry.retry), baseline: lane(entry, entry.baseline) }));
}

function observeUpper(mode, realClone, maxEntries, stepFactory) {
  const ProjectHistory = exports.ProjectHistory;
  const asState = value => ({ global_script: value, project_name: 'Synthetic fixture', last_modified: 'r0', trashed_images: [] });
  let fail = false;
  const clone = mode === 'clone-fails' ? value => {
    if (fail) throw Error('clone-rejected');
    return realClone(value);
  } : realClone;
  const history = { current: new ProjectHistory(clone, maxEntries, exports.sameProjectContent) };
  history.current.reset(asState('A'));
  history.current.push(asState('B'));
  history.current.push(asState('C'));
  fail = true;
  const events = [];
  const project = { state: asState('C'), workspaceId: 'fixture' };
  const active = { current: project };
  let dirty = false;
  const step = stepFactory({ project, active, history, direction: 'undo',
    nextProjectRevision: previous => previous + '#local', normalizeArtworkTrash: () => [],
    setProjectState: next => {
      if (next !== project.state) throw Error('publication-state-was-not-installed');
      events.push('setProjectState');
    },
    setIsDirty: state => { dirty = state; events.push('setIsDirty'); },
    refreshHistoryAvailability: () => {
      if (!history.current.canUndo || !history.current.canRedo) throw Error('unexpected-history-availability');
      events.push('refreshHistoryAvailability');
    },
    dispatchExternalProjectUpdate: message => {
      if (message.state !== project.state || message.source !== 'history') throw Error('unexpected-publication-payload');
      events.push('dispatchExternalProjectUpdate');
      if (mode === 'dispatch-fails-after-event') throw Error('injected-dispatch-rejected');
    },
  });
  let status = 'returned', reason;
  try { step(); } catch (error) { status = 'throw'; reason = String(error.message); }
  return { mode, status, ...(reason ? { reason } : {}), index: history.current.index,
    projectValue: project.state.global_script, dirty, events };
}

function sourceOfClass(unit, structure, includeEquality) {
  if (!includeEquality) return structure.definition.getText(unit.ast);
  const helpers = ['isProjectRecord', 'sameProjectValue', 'sameProjectContent'].map(name => {
    const matches = unit.ast.statements.filter(node => unit.ts.isFunctionDeclaration(node) && identifier(unit.ts, node.name, name));
    need(matches.length === 1, '隔离类的等价函数无法绑定');
    return matches[0].getText(unit.ast);
  });
  return [...helpers, structure.definition.getText(unit.ast)].join('\n');
}

function execute(ts, work, name, declaration, driver) {
  const { outputText, diagnostics } = ts.transpileModule(declaration, { fileName: name + '.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  assert.equal(diagnostics.length, 0);
  assert.doesNotMatch(outputText, /\brequire\s*\(/);
  const code = '"use strict"; const exports = Object.create(null);\n' + outputText + '\n' + driver;
  writeFileSync(join(work, name + '.ts'), declaration + '\n', { flag: 'wx' });
  writeFileSync(join(work, name + '.cjs'), code, { flag: 'wx' });
  const globals = Object.assign(Object.create(null), { structuredClone });
  const sandbox = vm.createContext(globals, { codeGeneration: { strings: false, wasm: false } });
  return JSON.parse(new vm.Script(code, { filename: name + '.cjs' }).runInContext(sandbox, { timeout: 2000 }));
}

export function captureNative(plan, extraction, work) {
  assert(isAbsolute(work));
  const { ts, unit, structure, control, moved, context } = extraction;
  const rows = [];
  for (const [kind, file, declaration] of [['original', unit, structure], ['control', control, moved]]) {
    const cases = plan.cases.filter(entry => entry.kind === kind).map(({ expected, ...entry }) => entry);
    const driver = `JSON.stringify((${observeClass.toString()})({cases:${JSON.stringify(cases)},realClone:${context.clone}}));`;
    rows.push(...execute(ts, work, kind, sourceOfClass(file, declaration, false), driver));
  }
  const params = '{project,active,history,direction,nextProjectRevision,normalizeArtworkTrash,setProjectState,setIsDirty,refreshHistoryAvailability,dispatchExternalProjectUpdate}';
  const driver = 'JSON.stringify(' + JSON.stringify(plan.upper.map(row => row.mode)) + '.map(mode=>('
    + observeUpper.toString() + `)(mode,${context.clone},${context.report.maxEntries},(${params})=>${context.step})));`;
  const upper = execute(ts, work, 'upper', sourceOfClass(unit, structure, true), driver);
  return { rows: rows.map(row => ({ ...row, comparison: compare(row.retry, row.baseline) })), upper };
}
