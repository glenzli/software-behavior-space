import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { types } from 'node:util';
import { createContext, Script } from 'node:vm';
import { qualify } from '../../src/feedback/typescript/frontend.mjs';
import { compiler, sources } from '../recognition/judge/fixtures.mjs';

const cuts = {
  book1: { helper: 'targetKey', call: 'targetKey(job)', slices: {
    targetKey: '96743475cce7b44212e24e14f17bf785f2e26193f48537289bcf1678788585af',
    promote: '5e10af36c0c2e8b4cee6caf16816fc13e47194a3a00bb03d0c97e3bf6dadad34',
  } },
  book2: { helper: 'illustrationMutationKey', call: 'illustrationMutationKey(job.workspaceId, job.page.id, job.region?.id)', slices: {
    illustrationMutationKey: 'a0eac6300457f1a7ba4716ec083a8dec344125418fa53c7962951f2895aaf33c',
    promote: '9b604b4c6d99a0641ccf7b441531e2d8816e761a0dc74e1c6a73bdf11d13a878',
  } },
};

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bools = ['busy', 'mounted', 'automatic', 'enabled', 'hasCurrent', 'invalidated'];
const choices = { current: ['yes', 'no', 'throw'], translate: ['ok', 'throw'], delivery: ['pending', 'fulfill', 'reject'] };

function scenario(input) {
  assert(input && typeof input === 'object' && !types.isProxy(input)
    && [Object.prototype, null].includes(Object.getPrototypeOf(input)), 'expected a plain closure input');
  const descriptors = Object.getOwnPropertyDescriptors(input);
  const keys = [...bools, ...Object.keys(choices)].sort();
  assert.deepEqual(Reflect.ownKeys(descriptors).sort(), keys, 'unexpected closure input fields');
  assert(keys.every(key => Object.hasOwn(descriptors[key], 'value')), 'closure input has an accessor');
  const values = Object.fromEntries(keys.map(key => [key, descriptors[key].value]));
  assert(bools.every(key => typeof values[key] === 'boolean'), 'invalid closure flags');
  assert(Object.entries(choices).every(([key, allowed]) => allowed.includes(values[key])), 'invalid closure capability');
  return values;
}

const harness = String.raw`
async function run(input) {
  const events = [];
  const job = { id: "j0", workspaceId: "w0", page: { id: "p0" }, region: { id: "r0" } };
  const key = fixtureKey(job);
  // Observe actual registration operations while preserving the built-in Set methods.
  const slots = new class extends Set {
    has(value) { witness(value, "has"); return super.has(value); }
    add(value) { witness(value, "add"); return super.add(value); }
    delete(value) { witness(value, "delete"); return super.delete(value); }
  }();
  function witness(value, event) {
    if (value !== key) throw new Error("original used a different fixture key");
    events.push(event);
  }
  if (input.busy) Set.prototype.add.call(slots, key);
  const held = () => Set.prototype.has.call(slots, key);
  const promoting = { current: slots };
  const mounted = { current: input.mounted };
  const liveJobs = { current: [{ ...job, transferInvalidated: input.invalidated }] };
  const getProps = () => ({ enabled: input.enabled });

  class TranslationError extends Error {}
  class CurrentError extends Error {}
  class VetoError extends Error {}
  class DeliveryError extends Error {}
  let gate;

  function t(tag) {
    if (tag === "studio.alreadyQueued") events.push("t.busy");
    else if (tag === "studio.staleImage") events.push("t.stale");
    else throw new Error("unexpected translation tag");
    if (input.translate === "throw") throw new TranslationError();
    return tag;
  }

  const isCurrent = input.hasCurrent ? () => {
    events.push("current");
    if (input.current === "throw") throw new CurrentError();
    return input.current === "yes";
  } : undefined;

  async function promoteStudioIllustration(_job, _candidate, props, mayApply) {
    events.push("invoke", "callback");
    let accepted;
    try {
      accepted = mayApply(props());
    } catch (error) {
      events.push("callback.throw");
      throw error;
    }
    if (typeof accepted !== "boolean") throw new Error("callback yielded no boolean");
    events.push(accepted ? "callback.yes" : "callback.no");
    if (!accepted) throw new VetoError();
    events.push("gate");
    return new Promise((resolve, reject) => { gate = { resolve, reject }; });
  }

  // Evaluate the original arrow inside this closure so its captured bindings are the fixture's.
  const original = makeOriginal(promoting, mounted, liveJobs, getProps, t, promoteStudioIllustration);
  let terminal = null;
  const done = original(job, { id: "fixture-candidate" }, input.automatic, isCurrent).then(
    () => { terminal = "success"; },
    error => {
      if (error instanceof TranslationError) terminal = "translation-error";
      else if (error instanceof CurrentError) terminal = "current-error";
      else if (error instanceof VetoError) terminal = "veto";
      else if (error instanceof DeliveryError) terminal = "delivery-error";
      else if (error instanceof Error && error.message === "studio.alreadyQueued") terminal = "busy";
      else throw error;
    },
  );

  if (!gate) {
    await done;
    return { events, result: terminal, held: held() };
  }
  if (input.delivery === "pending") {
    await Promise.resolve();
    if (terminal !== null) throw new Error("fixture gate did not keep the original pending");
    const prefix = { events: [...events], result: "pending", held: held() };
    gate.resolve();
    await done;
    if (held()) throw new Error("fixture drain left a registered key");
    return prefix;
  }
  if (input.delivery === "fulfill") gate.resolve();
  else gate.reject(new DeliveryError());
  await done;
  return { events, result: terminal, held: held() };
}
`;

function compile(bytes) {
  assert(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 100_000, 'invalid original source bytes');
  const sourceSHA = sha(bytes);
  const pin = sources.find(row => Object.hasOwn(cuts, row.id) && row.sha256 === sourceSHA);
  assert(pin, 'only exact Storybook book1 or book2 source bytes can execute');
  assert.equal(createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex'), pin.blob,
    'original Git blob differs');
  const { sourceReceipt, code, ts } = qualify(bytes);
  assert.deepEqual(sourceReceipt.compiler, compiler);
  assert.equal(ts.version, compiler.version);
  assert.equal(sourceReceipt.variant, pin.id);
  assert.equal(sourceReceipt.sourceSHA, sourceSHA);
  assert.equal(sourceReceipt.suffixBytes, 0);
  const cut = cuts[pin.id];
  for (const [name, expected] of Object.entries(cut.slices)) {
    assert.equal(sourceReceipt.slices[name]?.sha256, expected, 'slice receipt differs ' + name);
    assert.equal(sha(code[name]), expected, 'original slice bytes differ ' + name);
  }

  const source = [
    code[cut.helper],
    'function fixtureKey(job) { return ' + cut.call + '; }',
    'function makeOriginal(promoting, mounted, liveJobs, getProps, t, promoteStudioIllustration) {',
    'return (' + code.promote + ');',
    '}',
  ].join('\n');
  const built = ts.transpileModule(source, { fileName: 'closure-fixture.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  assert(!(built.diagnostics ?? []).some(item => item.category === ts.DiagnosticCategory.Error), 'original slice transpilations differ');
  return new Script(built.outputText + '\n' + harness + '\nrun(JSON.parse(inputJSON)).then(JSON.stringify);',
    { filename: 'closure-fixture.vm.js' });
}

export function prepare(bytes) {
  const script = compile(bytes);
  return async input => {
    const globals = Object.assign(Object.create(null), { inputJSON: JSON.stringify(scenario(input)) });
    const world = createContext(globals, { codeGeneration: { strings: false, wasm: false } });
    const observed = script.runInContext(world, { timeout: 1000 });
    let watchdog;
    try {
      return JSON.parse(await Promise.race([observed, new Promise((_, reject) => {
        watchdog = setTimeout(() => reject(new Error('controlled gate did not settle')), 2000);
      })]));
    } finally {
      clearTimeout(watchdog);
    }
  };
}
