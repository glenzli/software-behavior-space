import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { types } from 'node:util';
import { createContext, Script } from 'node:vm';
import { qualify } from '../../src/feedback/typescript/frontend.mjs';
import { compiler, sources } from '../recognition/judge/fixtures.mjs';

const cuts = {
  book1: { helper: 'targetKey', call: 'targetKey(job)', pieces: {
    targetKey: '96743475cce7b44212e24e14f17bf785f2e26193f48537289bcf1678788585af',
    promote: '5e10af36c0c2e8b4cee6caf16816fc13e47194a3a00bb03d0c97e3bf6dadad34',
  }, body: {
    promoteStudioIllustration: '1d2cab86cbbb1953d20900e1cae7ee06772d690073fb48f064d181a5bdd54ab7',
  } },
  book2: { helper: 'illustrationMutationKey', call: 'illustrationMutationKey(job.workspaceId, job.page.id, job.region?.id)', pieces: {
    illustrationMutationKey: 'a0eac6300457f1a7ba4716ec083a8dec344125418fa53c7962951f2895aaf33c',
    promote: '9b604b4c6d99a0641ccf7b441531e2d8816e761a0dc74e1c6a73bdf11d13a878',
  }, body: {
    PROMOTION_ASSET_ERRORS: '8793ab5d205fc1507a2cd4bb601cebfa5f8ec23e130eabfb85bb9134bc7d48a3',
    CandidateAssetError: 'c42bcfa6078abca23e3e048b74ba6cc6838d8afb5e642276c810ace296c8819f',
    withPreparedArtwork: 'ebddc64d31c9c39d9553cbe27962aeffe7524b4a785931239b411c796c086ba2',
    promoteStudioIllustration: '735dbd992ebc997f5f55346430124ba59895b722016a943aba85af31f26c015f',
  } },
};

const faults = new Set(['preflight', 'beforeCommit', 'lostReceipt', 'afterReceipt',
  'beforeApply', 'afterApply', 'staleBefore', 'staleAfter', 'none', 'delayed']);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function scenario(input) {
  assert(input && typeof input === 'object' && !types.isProxy(input)
    && [Object.prototype, null].includes(Object.getPrototypeOf(input)), 'expected a plain commitment input');
  const properties = Object.getOwnPropertyDescriptors(input);
  const keys = Reflect.ownKeys(properties);
  assert.equal(keys.length, 3, 'unexpected commitment input field');
  for (const key of ['fault', 'sink', 'repeat']) {
    assert(properties[key] && Object.hasOwn(properties[key], 'value'), 'commitment input requires a data property ' + key);
  }
  const { fault, sink, repeat } = Object.fromEntries(keys.map(key => [key, properties[key].value]));
  assert(faults.has(fault) && ['append', 'ensure'].includes(sink) && typeof repeat === 'boolean',
    'invalid commitment fixture');
  assert(fault !== 'delayed' || repeat, 'delayed schedule requires an explicit retry');
  return { fault, sink, repeat };
}

function bodySlices(ts, file, text, pins) {
  const ast = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  assert.equal(ast.parseDiagnostics.length, 0, 'reviewed source cannot be parsed');
  const named = node => {
    if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) return node.name?.text;
    if (ts.isVariableStatement(node) && node.declarationList.declarations.length === 1) {
      return node.declarationList.declarations[0].name.getText(ast);
    }
    return undefined;
  };
  return Object.entries(pins).map(([name, expected]) => {
    const matches = ast.statements.filter(node => named(node) === name);
    assert.equal(matches.length, 1, 'original declaration is not unique ' + name);
    const [node] = matches;
    const exported = node.modifiers?.[0]?.kind === ts.SyntaxKind.ExportKeyword;
    if (exported) assert.equal(node.modifiers[1]?.kind, ts.SyntaxKind.AsyncKeyword, 'unknown exported declaration');
    // Strip the outer export marker by selecting the exact span beginning at async.
    const start = (exported ? node.modifiers[1] : node).getStart(ast);
    const body = text.slice(start, node.getEnd());
    assert.equal(sha(body), expected, 'original declaration pin differs ' + name);
    return body;
  });
}

const harness = String.raw`
async function run(input) {
  const job = { id: "j0", workspaceId: "w0", page: { id: "p0" }, region: { id: "r0" } };
  const candidate = { candidate: "fixture-candidate" };
  const installed = new Set();
  let externalCount = 0;
  let localCount = 0;
  let pendingFault = input.fault;
  let events, preparations, outstanding;

  class FixtureFault extends Error {}
  function failAt(point, message) {
    if (pendingFault !== point) return;
    pendingFault = "none";
    throw new FixtureFault(message);
  }
  function requireFixture(condition) {
    if (!condition) throw new Error("original left the admitted fixture");
  }

  const key = fixtureKey(job);
  const slots = new class extends Set {
    add(value) {
      requireFixture(value === key);
      events.push("add");
      return super.add(value);
    }
    delete(value) {
      requireFixture(value === key);
      events.push("delete");
      return super.delete(value);
    }
  }();
  const promoting = { current: slots };
  const mounted = { current: true };
  const liveJobs = { current: [job] };
  const t = tag => tag;
  const revision = () => "r" + localCount;
  const context = () => ({ workspaceId: "w0", pageId: "p0", regionId: "r0", lastModified: revision() });
  const targetMatches = (requested, target) => requested.workspaceId === target.workspaceId
    && requested.page.id === target.pageId && requested.region?.id === target.regionId;

  const live = {
    enabled: true,
    async prepareGeneration(workspaceId, expected) {
      requireFixture(workspaceId === job.workspaceId && (expected === undefined || expected === revision()));
      preparations++;
      if (preparations === 1) failAt("preflight", "FIXTURE_PREPARE_FAILURE");
      // The second preparation is downstream of await and the filename guard.
      // It witnesses consumption, not just the provider's intent to reply.
      if (preparations === 2) {
        requireFixture(events.includes("invoke"));
        events.push("receipt");
        failAt("afterReceipt", "FIXTURE_PREPARE_FAILURE");
      }
    },
    apply(actions, expected) {
      const [action] = actions;
      requireFixture(expected === revision() && actions.length === 1 && action.type === "regionArtwork"
        && action.pageId === job.page.id && action.regionId === job.region.id && action.filename === candidate.candidate);
      events.push("apply");
      failAt("beforeApply", "FIXTURE_LOCAL_FAILURE");
      failAt("staleBefore", "STALE_PROJECT_STATE");
      localCount++;
      events.push("local");
      failAt("afterApply", "FIXTURE_LOCAL_FAILURE");
      failAt("staleAfter", "STALE_PROJECT_STATE");
    },
  };
  const getProps = () => live;

  async function invoke(command, { workspaceId, filename }) {
    requireFixture(command === "storyboard_promote" && workspaceId === job.workspaceId && filename === candidate.candidate);
    events.push("invoke");
    failAt("beforeCommit", "FIXTURE_NATIVE_FAILURE");
    const asset = JSON.stringify([workspaceId, filename]);
    const install = log => {
      if (input.sink === "ensure" && installed.has(asset)) return;
      installed.add(asset);
      externalCount++;
      log.push("commit");
    };
    // The first provider keeps work even though the caller sees rejection.
    // It drains only after the second outer action has completed.
    if (pendingFault === "delayed") {
      outstanding = install;
      failAt("delayed", "FIXTURE_NATIVE_FAILURE");
    }
    install(events);
    failAt("lostReceipt", "FIXTURE_NATIVE_FAILURE");
    return filename;
  }

  const matchingLiveContext = (requested, supplied) => supplied === live && targetMatches(requested, context()) ? context() : null;
  const readIllustrationSnapshot = supplied => supplied === live ? { project: {}, context: context() } : null;
  const illustrationTargetMatches = (requested, snapshot) => targetMatches(requested, snapshot.context);
  const sceneForIllustrationAdoption = () => undefined;
  const noRequirements = approved => { requireFixture(approved === undefined); return []; };
  const outsideFixture = () => { throw new Error("unadmitted baseline branch"); };
  const original = makeOriginal({ promoting, mounted, liveJobs, getProps, t, invoke,
    matchingLiveContext, readIllustrationSnapshot, illustrationTargetMatches, sceneForIllustrationAdoption,
    approvedIllustrationRequirements: noRequirements, confirmedSupersededLocks: noRequirements,
    acceptedBaselineRequestQuotes: outsideFixture, hasPassedIllustrationBaseline: outsideFixture });

  async function outer() {
    events = [];
    preparations = 0;
    let result = "ok";
    try {
      await original(job, candidate);
    } catch (error) {
      if (!(error instanceof FixtureFault)) throw error;
      result = "error";
    }
    return { events, result, held: slots.has(key) };
  }
  const first = await outer();
  const rows = input.repeat && first.result === "error" ? [first, await outer()] : [first];
  requireFixture(pendingFault === "none" && externalCount === rows.flatMap(row => row.events).filter(e => e === "commit").length
    && localCount === rows.flatMap(row => row.events).filter(e => e === "local").length);
  if (input.fault === "delayed") {
    const late = [];
    requireFixture(rows.length === 2 && !!outstanding);
    outstanding(late);
    return { attempts: rows, late: { fromAttempt: 0, afterAttempt: 1, events: late }, externalCount, localCount };
  }
  return rows;
}
`;

function compile(bytes) {
  assert(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 100_000, 'invalid original source bytes');
  const sourceSHA = sha(bytes);
  const origin = sources.find(row => Object.hasOwn(cuts, row.id) && row.sha256 === sourceSHA);
  assert(origin, 'only exact Storybook book1 or book2 source bytes can execute');
  assert.equal(createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex'), origin.blob,
    'original Git blob differs');

  const { ts, code, sourceReceipt } = qualify(bytes);
  assert.deepEqual(sourceReceipt.compiler, compiler);
  assert.equal(ts.version, compiler.version);
  assert.equal(sourceReceipt.sourceSHA, sourceSHA);
  assert.equal(sourceReceipt.variant, origin.id);
  assert.equal(sourceReceipt.suffixBytes, 0);
  const cut = cuts[origin.id];
  for (const [name, expected] of Object.entries(cut.pieces)) {
    assert.equal(sha(code[name]), expected, 'original slice bytes differ ' + name);
    assert.equal(sourceReceipt.slices[name]?.sha256, expected, 'original slice receipt differs ' + name);
  }
  const built = ts.transpileModule([
    code[cut.helper], 'function fixtureKey(job) { return ' + cut.call + '; }',
    'function makeOriginal({ promoting, mounted, liveJobs, getProps, t, invoke, matchingLiveContext,',
    '  readIllustrationSnapshot, illustrationTargetMatches, sceneForIllustrationAdoption,',
    '  approvedIllustrationRequirements, confirmedSupersededLocks, acceptedBaselineRequestQuotes, hasPassedIllustrationBaseline }) {',
    ...bodySlices(ts, origin.file, bytes.toString('utf8'), cut.body),
    'return (' + code.promote + ');',
    '}',
  ].join('\n'), { fileName: 'commitment-fixture.ts', reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  assert(!(built.diagnostics ?? []).some(item => item.category === ts.DiagnosticCategory.Error), 'original slice transpile failed');
  return new Script(built.outputText + '\n' + harness + '\nrun(JSON.parse(inputJSON)).then(JSON.stringify);',
    { filename: 'commitment-fixture.vm.js' });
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
        watchdog = setTimeout(() => reject(new Error('controlled commitment did not settle')), 2000);
      })]));
    } finally {
      clearTimeout(watchdog);
    }
  };
}
