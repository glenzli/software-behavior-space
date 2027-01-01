import assert from 'node:assert/strict';
import { createContext, Script } from 'node:vm';

const bookHarness = String.raw`
let activePages = new Set();
const promoting = { current: new Set() };
const mounted = { current: true };
const liveJobs = { current: [] };
let gates = [], stubCalls = [], lane, attempts;
const t = key => key;
const getProps = () => ({ enabled: true });

function promoteStudioIllustration(job, candidate, props, available, stale) {
  const gate = {};
  const promise = new Promise((resolve, reject) => { gate.resolve = resolve; gate.reject = reject; });
  gates.push(gate);
  stubCalls.push({ job: job.id, lane, keys: [...promoting.current], available: available(props()), stale });
  return promise;
}

function startPromotion(job) {
  attempts++;
  const index = gates.length;
  const done = originalPromote(job, { id: 'synthetic-candidate' }, false, () => true).then(
    () => ({ status: 'fulfilled' }), error => ({ status: 'rejected', message: error.message }));
  return { gate: gates[index] ?? null, done };
}

async function finish(attempt, failure) {
  if (attempt.gate) {
    if (failure) attempt.gate.reject(new Error(failure));
    else attempt.gate.resolve();
  }
  return attempt.done;
}

function enqueueRows(pairs) {
  return pairs.map(({ id, first, second }) => {
    activePages = new Set();
    const accepted = [originalEnqueue(first), originalEnqueue(second)];
    return { id, accepted, keys: [...activePages] };
  });
}

async function promoteRows(pairs) {
  const rows = [];
  for (const { id, first, second } of pairs) {
    promoting.current = new Set();
    liveJobs.current = [first, second];
    gates = [];
    stubCalls = [];
    attempts = 0;
    lane = 'failure';
    const held = startPromotion(first);
    if (!held.gate) throw new Error('首个空集合请求没有抵达桩');
    const pendingSecond = startPromotion(second);
    const keysWhileFirstPending = [...promoting.current];
    const outcome = await finish(held, 'fixture: promotion rejected');
    const keys = [...promoting.current];
    const repeat = startPromotion(first);
    const repeatOutcome = await finish(repeat);
    const afterRepeat = [...promoting.current];
    const secondOutcome = await finish(pendingSecond);
    const afterFailure = { outcome, keys, repeatEntered: Boolean(repeat.gate), repeatOutcome,
      afterRepeat, secondOutcome, afterAll: [...promoting.current] };

    promoting.current = new Set();
    gates = [];
    lane = 'success';
    const initialSuccess = startPromotion(first);
    const successOutcome = await finish(initialSuccess);
    const keysAfterSuccess = [...promoting.current];
    const successRepeat = startPromotion(first);
    const successRepeatOutcome = await finish(successRepeat);
    const afterSuccess = { outcome: successOutcome, keys: keysAfterSuccess, repeatEntered: Boolean(successRepeat.gate),
      repeatOutcome: successRepeatOutcome, afterRepeat: [...promoting.current] };
    rows.push({ id, secondEntered: Boolean(pendingSecond.gate), keysWhileFirstPending, afterFailure, afterSuccess, stubCalls, attempts });
  }
  return rows;
}
`;

const rhythmHarness = String.raw`
function groupRows(rows) {
  return rows.map(({ id, notes }) => ({ id, input: notes, output: groupChords(notes) }));
}

function simplifyRows(rows) {
  return rows.map(({ id, notes }) => {
    const input = notes.map(({ start, end, pitch, velocity }) => ({ start, end, pitches: [pitch], velocities: [velocity] }));
    return { id, input, output: simplifyOverlaps(input) };
  });
}

function splitStoreRow({ channel, value, settings }) {
  const heard = new Set();
  const writes = [];
  const track = { mixes: new class extends Map {
    set(key, setting) { writes.push({ key, setting }); return super.set(key, setting); }
  } };
  const warnings = new Set();
  let attempts = 0;
  function sample(secondary) { attempts++; originalMixUpdate(heard, track, warnings, channel, value, secondary); }
  sample(settings[0]);
  sample(settings[1]);
  const double = { writes: [...writes], mix: track.mixes.get(channel), heard: [...heard], warningCount: warnings.size };
  heard.add(channel);
  sample(settings[0]);
  return { double, afterHeard: { writes: [...writes], mix: track.mixes.get(channel), heard: [...heard], warningCount: warnings.size }, attempts };
}
`;

export function prepare(ts, code, input) {
  const midi = Object.hasOwn(code, 'groupChords');
  const source = midi ? [code.groupChords, code.simplifyOverlaps,
    `function originalMixUpdate(heard, track, warnings, channel, value, secondary) {\n${code.splitStore}\n}`].join('\n')
    : [code.targetKey, code.illustrationMutationKey, `const originalEnqueue = (${code.enqueue});`,
      `const originalPromote = (${code.promote});`].filter(Boolean).join('\n');
  const compiled = ts.transpileModule(source, { fileName: 'judge-slices.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  assert((compiled.diagnostics ?? []).every(item => item.category !== ts.DiagnosticCategory.Error), '原件切片转译失败');

  // All values and deferred promises in the sandbox originate inside it.
  const context = createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
  new Script((midi ? rhythmHarness : bookHarness) + '\n' + compiled.outputText,
    { filename: 'recognition-judge.vm.js' }).runInContext(context, { timeout: 1000 });
  const stages = midi ? {
    groupChords: `JSON.stringify(groupRows(${JSON.stringify(input.rhythm)}))`,
    simplifyOverlaps: `JSON.stringify(simplifyRows(${JSON.stringify(input.rhythm)}))`,
    splitStore: `JSON.stringify(splitStoreRow(${JSON.stringify(input.splitStore)}))`,
  } : {
    enqueue: `JSON.stringify(enqueueRows(${JSON.stringify(input.pairs)}))`,
    promote: `promoteRows(${JSON.stringify(input.pairs)}).then(value => JSON.stringify(value))`,
  };
  const scripts = new Map(Object.entries(stages).map(([name, expression]) => [name,
    new Script(expression, { filename: 'recognition-' + name + '.vm.js' })]));
  return { stages: [...scripts.keys()], async invoke(stage) {
    const encoded = await scripts.get(stage).runInContext(context, { timeout: 1000 });
    return JSON.parse(encoded);
  } };
}
