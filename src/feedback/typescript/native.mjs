import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import { createContext, Script } from 'node:vm';
import { jsonDigest } from '../../transfer/challenge.mjs';

// Exact source and slice pins from the episode 23 recognition judge.
const cuts = {
  book0: { source: '29b75c634eeea5f604973b5ca2522fd9cb03b15dda09c1d7d7a3bba2c6ab9dbe', slices: {
    promote: '7347eb358f7c67c98159dc84821d7833f45b7fd3da574881fe12013b946ed828',
  } },
  book1: { source: 'c927dcbea3af0fbe242312c239e7a3377be30ce37212cee1592588b68550638c', slices: {
    targetKey: '96743475cce7b44212e24e14f17bf785f2e26193f48537289bcf1678788585af',
    promote: '5e10af36c0c2e8b4cee6caf16816fc13e47194a3a00bb03d0c97e3bf6dadad34',
  } },
  book2: { source: 'c9d93aa7c5fb32ca10fa59034d977f6964ad77ceee0ac772d58ddc5994fa1e50', slices: {
    illustrationMutationKey: 'a0eac6300457f1a7ba4716ec083a8dec344125418fa53c7962951f2895aaf33c',
    promote: '9b604b4c6d99a0641ccf7b441531e2d8816e761a0dc74e1c6a73bdf11d13a878',
  } },
};

function compile({ ir, sourceReceipt, code, ts }) {
  assert(Object.hasOwn(cuts, sourceReceipt.variant), 'unknown native cut');
  const cut = cuts[sourceReceipt.variant];
  assert.equal(sourceReceipt.origin?.sha256, cut.source, 'native source origin differs');
  assert.match(sourceReceipt.sourceSHA, /^[a-f0-9]{64}$/);
  assert.equal(ir.sourceSHA, sourceReceipt.sourceSHA, 'native source binding differs');
  assert.equal(jsonDigest(ir), sourceReceipt.irDigest, 'native IR binding differs');
  const suffix = sourceReceipt.suffixBytes;
  assert(Number.isSafeInteger(suffix) && suffix >= 0 && suffix <= 4096, 'native source suffix differs');
  assert.equal(sourceReceipt.sourceSHA === cut.source, suffix === 0, 'native source pin differs');
  const parts = Object.entries(cut.slices).map(([name, sha]) => {
    assert(typeof code[name] === 'string', 'native slice is missing ' + name);
    assert.equal(sourceReceipt.slices?.[name]?.sha256, sha, 'native slice receipt differs ' + name);
    assert.equal(createHash('sha256').update(code[name]).digest('hex'), sha, 'native slice pin differs ' + name);
    return name === 'promote' ? `const originalPromote = (${code[name]});` : code[name];
  });
  const compiled = ts.transpileModule(parts.join('\n'), {
    fileName: 'story-promotion-slice.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  assert(!(compiled.diagnostics ?? []).some(row => row.category === ts.DiagnosticCategory.Error), 'native slice transpile failed');
  return new Script(compiled.outputText + '\noriginalPromote;', { filename: 'story-promotion-slice.vm.js' });
}

const jobIds = ['A', 'B'];
const result = value => ({ kind: 'return', value });
const plain = value => value !== null && typeof value === 'object'
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

function command(action) {
  assert(plain(action) && plain(action.params) && plain(action.choices) && !Object.keys(action.choices).length,
    'native command needs explicit empty choices');
  const { op, job } = action.params;
  assert(Object.keys(action.params).length === 2 && ['start', 'finish', 'abort'].includes(op) && jobIds.includes(job),
    'unsupported native command');
  assert.equal(action.id, `${op}-${job}`, 'native command ID differs from its parameters');
  return { op, job };
}

function errorFields(error) {
  assert(typeof error?.name === 'string' && typeof error.message === 'string', 'native rejection is not an error');
  return { name: error.name, ...(typeof error.code === 'string' && { code: error.code }) };
}

function session(script) {
  let sink = null;
  let activeJob = null;
  const pending = new Map();
  function note(kind, job, fields = {}) {
    sink?.push({ kind, job, ...fields });
  }
  const keys = new class extends Set {
    has(key) {
      const present = super.has(key);
      note('set.has', activeJob, { key, present });
      return present;
    }
    add(key) {
      assert.equal(typeof key, 'string', 'unsupported key returned by original');
      super.add(key);
      note('set.add', activeJob, { key });
      return this;
    }
    delete(key) {
      const removed = super.delete(key);
      note('set.delete', activeJob, { key, removed });
      return removed;
    }
  }();

  function waitForPromotion({ id }) {
    assert.equal(id, activeJob);
    assert(!pending.has(id), 'duplicate job bypassed the original guard');
    const emitter = new EventEmitter();
    const controller = new AbortController();
    const gate = { emitter, controller, ready: false, settled: false, error: null };
    pending.set(id, gate);
    const waiting = once(emitter, 'complete', { signal: controller.signal });
    assert.equal(emitter.listenerCount('complete'), 1);
    note('await', id);
    return waiting.then(value => {
      gate.ready = true;
      note('await-settle', id, { status: 'fulfilled' });
      return value;
    }, error => {
      gate.ready = true;
      gate.error = error;
      note('await-settle', id, { status: 'rejected', ...errorFields(error) });
      throw error;
    });
  }

  const jobs = Object.fromEntries(jobIds.map((id, index) => [id, {
    id, workspaceId: 'w0', page: { id: 'p0' }, region: { id: 'r' + index },
  }]));
  const context = createContext({ promoting: { current: keys }, mounted: { current: true },
    liveJobs: { current: Object.values(jobs) }, getProps: () => ({ enabled: true }), t: key => key,
    promoteStudioIllustration: waitForPromotion }, { codeGeneration: { strings: false, wasm: false } });
  const original = script.runInContext(context);
  assert.equal(typeof original, 'function');

  async function start(job) {
    const prior = pending.get(job);
    const promise = original(jobs[job], { id: 'synthetic-candidate' }, false, () => true);
    const current = pending.get(job);
    const gate = current !== prior ? current : null;
    const done = promise.then(() => {
      if (gate) gate.settled = true;
      note('settle', job, { status: 'fulfilled' });
      return result('completed');
    }, error => {
      if (gate) gate.settled = true;
      note('settle', job, { status: 'rejected', ...errorFields(error) });
      return gate?.error === error ? { kind: 'external-throw', reason: error.name }
        : { kind: 'source-throw', reason: error.message };
    });
    if (!gate) return done;
    gate.done = done;
    await new Promise(resolve => queueMicrotask(resolve));
    assert(!gate.ready && !gate.settled, 'original promotion settled without a driver event');
    return result('held');
  }

  async function finish(op, job) {
    const gate = pending.get(job);
    if (!gate) {
      note('idle', job, { op });
      return result('idle');
    }
    if (op === 'abort') {
      note('abort', job);
      gate.controller.abort();
    } else {
      note('emit', job);
      assert(gate.emitter.emit('complete'), 'completion had no listener');
    }
    const outcome = await gate.done;
    assert(gate.ready && gate.settled && gate.emitter.listenerCount('complete') === 0,
      'original promotion did not settle and detach');
    pending.delete(job);
    return outcome;
  }

  function snapshot() {
    assert([...pending.values()].every(gate => !gate.ready && !gate.settled), 'unfinished observation contains a settled gate');
    assert.equal(keys.size, pending.size, 'held tasks do not match the original store size');
    return { held: [...pending.keys()].sort() };
  }

  return {
    async invoke({ op, job }) {
      const before = snapshot(), keysBefore = [...keys].sort();
      const events = [];
      sink = events;
      activeJob = job;
      try {
        const outcome = op === 'start' ? await start(job) : await finish(op, job);
        return { before, after: snapshot(), outcome, keysBefore, keysAfter: [...keys].sort(), events };
      } finally {
        activeJob = null;
        sink = null;
      }
    },
    async close() {
      const jobs = [...pending.keys()];
      for (const id of jobs) {
        const gate = pending.get(id);
        if (!gate.ready) gate.emitter.emit('complete');
        await gate.done;
        pending.delete(id);
      }
      assert.equal(keys.size, 0, 'original retained a key after final completion');
      return jobs.length;
    },
  };
}

export function prepare(qualified) {
  const script = compile(qualified);
  async function step(state, action) {
    assert(plain(state) && Object.keys(state).length === 1 && Array.isArray(state.held)
      && [...state.held].every(job => jobIds.includes(job)) && new Set(state.held).size === state.held.length,
    'invalid held state');
    const next = command(action);
    const active = session(script);
    let observation, rebuildStarts = 0, cleanupFinishes = 0;
    try {
      for (const job of state.held) {
        const rehydrated = await active.invoke({ op: 'start', job });
        assert.deepEqual(rehydrated.outcome, result('held'), 'cannot reconstruct the admitted held state');
        rebuildStarts++;
      }
      observation = await active.invoke(next);
      assert.deepEqual(observation.before, { held: [...state.held].sort() });
    } finally {
      cleanupFinishes = await active.close();
    }
    return { ...observation, rebuildStarts, cleanupFinishes };
  }

  step.replay = async actions => {
    const sequence = [...actions].map(command);
    const active = session(script);
    const rows = [];
    try {
      for (const next of sequence) rows.push(await active.invoke(next));
      return rows;
    } finally {
      await active.close();
    }
  };
  return step;
}
