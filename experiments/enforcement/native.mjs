import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createContext, Script } from 'node:vm';
import { original } from '../../src/closure/source.mjs';
import { parseContract } from '../../src/compile/constraints.mjs';
import { qualify } from '../../src/feedback/typescript/frontend.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { sources } from '../recognition/judge/fixtures.mjs';

const pin = sources.find(source => source.id === 'book2');
const cuts = {
  illustrationMutationKey: [271, 1, 273, 2, 'a0eac6300457f1a7ba4716ec083a8dec344125418fa53c7962951f2895aaf33c'],
  previewBlocksCandidate: [127, 1, 130, 2, '4693ae6562af01c83115ac35643de8974c20ad95c6f7b106af1a9287b28d8feb'],
  updateJob: [651, 33, 653, 4, 'e3983ae9d1afb9ffef90603b99cb435a1a8c330226c10250b6ad293c877ed52d'],
  promote: [916, 31, 927, 4, '9b604b4c6d99a0641ccf7b441531e2d8816e761a0dc74e1c6a73bdf11d13a878'],
  accept: [1319, 18, 1345, 4, 'e4be868c11d1658e6e7946140e2c4755081c49d74214923b6837f9e8c1886905'],
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function compile(bytes) {
  assert.equal(sha256(bytes), pin.sha256, 'reviewed file differs');
  const blob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  assert.equal(blob, pin.blob, 'reviewed blob differs');
  const { ts, sourceReceipt } = qualify(bytes);
  assert.equal(sourceReceipt.variant, pin.id);
  const ast = ts.createSourceFile(pin.file, bytes.toString('utf8'), ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  assert.equal(ast.parseDiagnostics.length, 0);
  const found = new Map();
  function visit(node) {
    const name = node.name?.text;
    if (Object.hasOwn(cuts, name) && (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node))) {
      assert(!found.has(name), 'slice binding is ambiguous ' + name);
      if (ts.isFunctionDeclaration(node)) {
        assert.equal(node.parent, ast);
        found.set(name, node);
      } else {
        const value = node.initializer;
        if (name === 'accept') {
          assert(value && ts.isArrowFunction(value));
          found.set(name, value);
        } else {
          assert(value && ts.isCallExpression(value) && ts.isIdentifier(value.expression)
            && value.expression.text === 'useCallback' && ts.isArrowFunction(value.arguments[0]));
          found.set(name, value.arguments[0]);
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  const slices = {};
  const pieces = Object.entries(cuts).map(([name, expected]) => {
    const node = found.get(name);
    assert(node, 'original slice is missing ' + name);
    const start = ast.getLineAndCharacterOfPosition(node.getStart(ast));
    const end = ast.getLineAndCharacterOfPosition(node.getEnd());
    const text = node.getText(ast), sha = sha256(text);
    const coordinates = [start.line + 1, start.character + 1, end.line + 1, end.character + 1];
    assert.deepEqual([...coordinates, sha], expected, 'reviewed slice differs ' + name);
    slices[name] = { line: coordinates[0], column: coordinates[1], endLine: coordinates[2], endColumn: coordinates[3], sha256: sha };
    if (ts.isFunctionDeclaration(node)) return text;
    return `const ${name === 'promote' ? 'originalPromote' : name} = (${text});`;
  });
  const wrap = `const promote = (...args) => {
    notePromotion(args[0].id);
    return originalPromote(...args);
  };`;
  const checked = ts.transpileModule([...pieces, wrap].join('\n'), { fileName: 'enforcement-slice.ts',
    reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  assert(!(checked.diagnostics ?? []).some(diagnostic => diagnostic.category === ts.DiagnosticCategory.Error),
    'reviewed slices did not transpile');
  return { script: new Script(checked.outputText + '\n({accept, promote});', { filename: 'enforcement-slice.vm.js' }),
    source: { revision: pin.revision, file: pin.file, gitBlob: blob, sha256: pin.sha256, slices,
      compiler: sourceReceipt.compiler } };
}

function guardTable(table) {
  if (table === null) return null;
  assert(table && [Object.prototype, null].includes(Object.getPrototypeOf(table)), 'guard must map counts to start commands');
  return Object.fromEntries(Object.entries(table).map(([key, actions]) => {
    assert(/^(0|[1-9][0-9]*)$/.test(key) && Number.isSafeInteger(Number(key)), 'invalid guard count');
    assert(Array.isArray(actions) && [...actions].every(action => ['start-A', 'start-B'].includes(action))
      && new Set(actions).size === actions.length, 'invalid guard commands');
    return [key, [...actions]];
  }));
}

const returned = value => ({ kind: 'return', value });

function session(script, first) {
  const events = [], gates = new Map();
  const note = (kind, details = {}) => events.push({ kind, ...details });
  const liveJobs = { current: [['A', 'r0'], ['S', first === 'A' ? 'r0' : 'r1'], ['B', 'r1']].map(([id, region]) => ({
    id, workspaceId: 'w0', page: { id: 'p0' }, region: { id: region }, candidate: `fixture-${id}`, status: 'review',
  })) };
  const slots = new class extends Set {
    has(key) {
      const held = super.has(key);
      note('set.has', { key, held });
      return held;
    }
    add(key) {
      note('set.add', { key });
      return super.add(key);
    }
    delete(key) {
      const removed = super.delete(key);
      note('set.delete', { key, removed });
      return removed;
    }
  }();

  const summary = ({ id, status, error }) => ({ id, status, error: error ?? null });
  function replaceJobs(next) {
    const before = Array.from(liveJobs.current, summary);
    const after = Array.from(next, summary);
    const changes = after.filter((item, i) => item.status !== before[i].status || item.error !== before[i].error);
    liveJobs.current = next;
    note('replace-jobs', { changes });
  }

  function capability(job, candidate, getProps, available) {
    assert(!gates.has(job.id), 'multiple admitted fixture calls for one job');
    assert.equal(candidate.candidate, job.candidate);
    const allowed = available(getProps());
    note('capability-check', { job: job.id, allowed });
    assert.equal(allowed, true, 'original availability callback refused the admitted fixture');
    const gate = {};
    const waiting = new Promise((resolve, reject) => Object.assign(gate, { resolve, reject }));
    gates.set(job.id, gate);
    note('capability-pending', { job: job.id });
    return waiting;
  }

  const context = createContext({ promoting: { current: slots }, liveJobs, mounted: { current: true },
    getProps: () => ({ enabled: true }), performance: { now: () => 1 }, matchingLiveContext: () => true,
    replaceJobs, finishApplying: job => note('finish-applying-call', { job: job.id }),
    t: tag => { note('translate', { tag }); return tag; }, localizeAppError: error => error.message,
    CandidateAssetError: class FixtureCandidateAssetError extends Error {},
    hasPassedIllustrationBaseline: () => assert.fail('baseline is outside the fixture'),
    unavailableCandidatePreview: () => assert.fail('candidate asset failure is outside the fixture'),
    promoteStudioIllustration: capability, notePromotion: job => note('promote-call', { job }),
  }, { codeGeneration: { strings: false, wasm: false } });
  const source = script.runInContext(context);

  function snapshot() {
    const keys = [...slots].sort(), pending = [...gates.keys()].sort();
    assert.equal(keys.length, pending.length, 'active original keys and controlled gates differ');
    assert([...gates.values()].every(gate => gate.attempt.outcome === null), 'a reported pending task already settled');
    return { keys, pending, jobs: Array.from(liveJobs.current, summary) };
  }

  async function invoke(entry, id, guard) {
    if (guard !== null) {
      const command = `start-${id}`, count = slots.size;
      const allowed = Object.hasOwn(guard, count) ? guard[count].includes(command) : false;
      if (!allowed) {
        const reason = Object.hasOwn(guard, count) ? 'COMMAND_FORBIDDEN' : 'MISSING_COUNT';
        note('guard-denied', { job: id, count, command, reason });
        return { kind: 'guard-rejected', reason };
      }
      note('guard-allowed', { job: id, count, command });
    }
    const job = liveJobs.current.find(item => item.id === id);
    const before = gates.get(id);
    if (entry === 'accept') note('accept-call', { job: id });
    const promise = entry === 'accept' ? source.accept(job) : source.promote(job, { candidate: job.candidate });
    const gate = gates.get(id);
    const attempt = { outcome: null };
    function settle(outcome) {
      attempt.outcome = outcome;
      note('settled', { job: id, entry, outcome });
      return outcome;
    }
    attempt.done = promise.then(value => settle(returned(value ?? null)),
      error => settle({ kind: 'throw', reason: error.message }));
    if (!gate || gate === before) return attempt.done;
    gate.attempt = attempt;
    await new Promise(resolve => queueMicrotask(resolve));
    assert.equal(attempt.outcome, null, 'original settled before its controlled promise');
    return { kind: 'pending' };
  }

  async function complete(job, failed) {
    const gate = gates.get(job);
    if (!gate) {
      note('driver-idle', { job });
      return { kind: 'idle' };
    }
    note(failed ? 'gate-reject' : 'gate-resolve', { job });
    if (failed) gate.reject(new Error('FIXTURE_PROMOTION_REJECTED'));
    else gate.resolve();
    const outcome = await gate.attempt.done;
    gates.delete(job);
    return outcome;
  }

  return {
    async observe(id, entry, job, guard) {
      const before = snapshot(), first = events.length;
      const outcome = entry === 'resolve' || entry === 'reject'
        ? await complete(job, entry === 'reject') : await invoke(entry, job, guard);
      return { id, job, before, after: snapshot(), outcome, events: events.slice(first) };
    },
    async close() {
      for (const job of [...gates.keys()]) await complete(job, false);
      assert.equal(slots.size, 0);
    },
  };
}

// Compile a two-admission race, then probe the alias and cleanup or retry.
// No arbitrary expressions or other driver words are executed.
function plan(word, guard) {
  assert(Array.isArray(word) && word.length === 3
    && word.slice(0, 2).every(a => ['start-A', 'start-B'].includes(a)) && word[0] !== word[1],
  'expected two distinct starts');
  const [x, y] = word.slice(0, 2).map(a => a.at(-1));
  assert.equal(word[2], 'finish-' + y, 'unsupported settlement order');
  return guard === null ? [
    [word[0], 'accept', x], [word[1], 'accept', y], [word[2] + '-first', 'resolve', y],
    ['accept-same-key', 'accept', 'S'], ['promote-same-key', 'promote', 'S'], ['reject-' + x, 'reject', x],
    ['retry-' + x, 'accept', x], ['finish-' + x, 'resolve', x],
  ] : [
    [word[0], 'accept', x], ['try-' + y + '-while-' + x, 'accept', y], ['finish-' + x, 'resolve', x],
    ['retry-' + y, 'accept', y], ['finish-' + y, 'resolve', y],
  ];
}

export async function capture({ word = ['start-A', 'start-B', 'finish-B'], guard: supplied = null } = {}, mark = () => {}) {
  const guard = guardTable(supplied);
  const schedule = plan(word, guard);
  const { script, source } = compile(original('book2'));
  mark('sourceAndCompile');
  const fixture = session(script, schedule[0][2]);
  const observations = [];
  try {
    for (const [id, entry, job] of schedule) observations.push(await fixture.observe(id, entry, job, guard));
    assert.deepEqual(observations.at(-1).after.pending, [], 'fixture should end with no pending attempt');
  } finally {
    await fixture.close();
  }
  mark('fixture');
  const body = { format: 'sbs.enforcement.native/1', source, word, guard, observations, scope: {
    authority: 'PINNED_OUTER_SOURCE_WITH_CONTROLLED_PROMISES', liveRuntime: 'UNKNOWN',
    originals: ['accept', 'promote', 'updateJob', 'illustrationMutationKey', 'previewBlocksCandidate'],
    substitutes: ['plain review jobs and editor', 'matching live context', 'stable local replacement of jobs',
      'deterministic clock and error display', 'controlled promotion promise', 'finishApplying records invocation only'],
    guardBoundary: 'Proposed driver filter before calling accept, using this local Set size only.',
  } };
  return { ...body, seal: jsonDigest(body) };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2);
  assert(args.length === 0 || args.length === 1 && ['--guard', '--probe'].includes(args[0]),
    'usage: native.mjs [--guard|--probe]');
  const options = {};
  if (args.length) {
    const raw = parseContract(readFileSync(0, 'utf8'), 4096);
    assert(raw && typeof raw === 'object' && !Array.isArray(raw), 'invalid probe');
    if (args[0] === '--guard') options.guard = raw;
    else {
      assert.deepEqual(Object.keys(raw).sort(), ['guard', 'word']);
      options.guard = raw.guard;
      options.word = raw.word;
    }
  }
  console.log(JSON.stringify(await capture(options)));
}
