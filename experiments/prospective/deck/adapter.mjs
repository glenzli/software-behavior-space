import assert from 'node:assert/strict';
import { readdir, realpath } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { fixtures } from './fixtures.mjs';
import { baseRevision, deckScope, exec, inventorySources, mainFile, read, sha, tree, units } from './source.mjs';
import { dependencies, modifiedDrop, observe, pathPrediction } from './semantics.mjs';
import { externalDependencies } from './offline.mjs';
import { fixturesCode, runCases } from './run.mjs';

export const spec = { id: 'deck', repo: 'deck', base: baseRevision, scope: deckScope, language: 'Rust' };

const definitionHash = subject => sha(JSON.stringify([subject.tokens, subject.attrs]));
const usesPrintTypes = new Set(['grid', 'fit_grid', 'select_copies']);
const stagePlatform = ['darwin', 'linux'].includes(process.platform);
const effects = {
  grid: [],
  um: [],
  fit_grid: ['options.card_width_mm', 'options.card_height_mm'],
  select_copies: [],
  ProjectStage: ['synthetic filesystem tree', 'path resolution', 'exclusive rename', 'Drop cleanup'],
};

function describe(fixture, state, baseline, binding, mutated) {
  const { unit, kind, input } = fixture;
  const { subjects, external } = state;
  const inputSubject = subjects[unit];
  if (!inputSubject) return null;
  const { file, line, source } = inputSubject;
  let supported;
  try {
    supported = observe(subjects, baseline.subjects, unit);
    if (supported.profile && [file, mainFile].some(path => state.imports[path] !== baseline.imports[path])) {
      supported = { profile: null, reason: 'file import or compilation directives changed outside the fixture envelope' };
    }
  } catch (error) {
    supported = { profile: null, reason: 'unsupported syntax or literal representation: ' + error.message };
  }
  const externalStage = unit === 'ProjectStage';
  const effect = externalStage ? 'external' : supported.profile ? 'closed' : 'unknown';
  const noRuntime = externalStage && (!stagePlatform || !external);
  const runtime = supported.profile !== null && !noRuntime;
  const reason = noRuntime ? 'staging needs a supported platform and a pinned offline rustix dependency closure'
    : supported.profile === null ? supported.reason
    : externalStage ? 'runs only in dedicated synthetic directories; external effects require execution'
    : 'isolated typed function; the full returned value and visible fixture writes are recorded';
  const observedBoundary = {
    profile: supported.profile,
    resultAndErrors: binding.output,
    generator: binding.generator,
    pinnedInputs: binding.cases,
    rustc: binding.rustc,
    target: binding.target,
    syntax: binding.tokens,
    imports: { here: state.imports[file] ?? null, errors: state.imports[mainFile] ?? null },
    ...(usesPrintTypes.has(unit) && { syntheticTypes: binding.print }),
    ...(externalStage && {
      stageFixture: binding.stage, externalRunner: binding.external,
      library: external, uuidSource: 'one deterministic name per isolated case directory',
    }),
  };
  const actualDependencies = {};
  for (const name of dependencies[unit] ?? []) {
    const dependency = name === 'stageDrop' && mutated && supported.profile
      ? modifiedDrop(subjects.stageDrop) : subjects[name];
    actualDependencies[name] = dependency
      ? { file: dependency.file, tokensHash: definitionHash(dependency) } : null;
  }
  const localDefinition = externalStage ? {
    declaration: definitionHash(inputSubject),
    methods: actualDependencies.stageMethods?.tokensHash ?? null,
    cleanup: actualDependencies.stageDrop?.tokensHash ?? null,
  } : definitionHash(inputSubject);
  const definition = {
    localDefinition, dependencies: actualDependencies, boundary: observedBoundary,
    parameters: { unit, fixture: input, kind, mutated }, effects: effects[unit] ?? ['unclassified'],
  };
  const prediction = runtime && !externalStage
    ? pathPrediction(unit, input, supported.shape,
      { ...observedBoundary, dependencies: actualDependencies }) : {};
  return { file, line, source, definition, localDefinition, effect, runnable: runtime, reason, ...prediction };
}

async function load(repo, revision, scoped) {
  const scan = await inventorySources(repo, revision, scoped);
  const lock = await read(repo, revision, 'Cargo.lock');
  let external = null;
  try {
    external = externalDependencies(lock);
  } catch {
    // No stable external dependency closure. Keep the unit visible and decline execution.
  }
  return { ...scan, lock, external };
}

function changed(baseTree, targetTree) {
  return [...new Set([...Object.keys(baseTree), ...Object.keys(targetTree)])].sort()
    .filter(name => baseTree[name] !== targetTree[name]);
}

const validateContract = contract => {
  assert.equal(contract.id, 'same-return-and-effects/v1');
  assert.deepEqual(contract.observations, ['return', 'effects']);
  assert.ok(units.length <= contract.maxSubjects);
  for (const unit of units) {
    assert.ok(fixtures.filter(f => f.unit === unit && f.kind === 'real').length <= contract.maxInputs);
  }
};

export async function prepare({ repo, base, target, scope, work, contract }) {
  assert.ok(isAbsolute(repo) && isAbsolute(work));
  assert.equal(scope, deckScope);
  assert.equal(base, baseRevision);
  assert.match(target, /^[a-f0-9]{40}$/);
  assert.deepEqual(await readdir(work), []);
  validateContract(contract);
  // Core supplies a target only after commitment. Equal revisions read only the baseline object.
  const [baseTree, targetTree, code, tool] = await Promise.all([
    tree(repo, base, scope),
    target === base ? null : tree(repo, target, scope),
    fixturesCode(),
    exec('rustc', ['--version'], { cwd: work, timeout: 3000 }),
  ]);
  const left = await load(repo, base, baseTree);
  const right = targetTree ? await load(repo, target, targetTree) : left;
  const binding = {
    output: sha(code.output), print: sha(code.print), stage: sha(code.stage),
    generator: code.generatorHash, cases: code.caseHash, external: code.externalRunnerHash,
    tokens: 'ascii-rust-profile/v1', rustc: tool.stdout.trim(), target: [process.platform, process.arch],
  };
  const entries = fixtures.filter(fixture => fixture.kind === 'real' || contract.controls);
  const cases = entries.map(fixture => ({
    ...fixture,
    before: describe(fixture, left, left, binding, false),
    after: describe(fixture, right, left, binding, fixture.kind === 'control'),
  }));
  const inventory = {
    scope, base, target,
    changedFiles: changed(baseTree, targetTree ?? baseTree),
    files: { base: Object.keys(baseTree).length, target: Object.keys(targetTree ?? baseTree).length },
    discovered: { base: left.functions.length, target: right.functions.length },
    floor: 'source functions by lexical declaration, including nested and test definitions',
    subjectIds: units,
    unselected: {
      base: left.functions.filter(item => !units.includes(item.name)).length,
      target: right.functions.filter(item => !units.includes(item.name)).length,
    },
    refused: cases.flatMap(test => !test.before?.runnable || !test.after?.runnable
      ? [{ id: test.id, unit: test.unit, before: test.before?.reason ?? 'missing',
        after: test.after?.reason ?? 'missing' }] : []),
  };
  async function run({ side, ids, work: executionWork }) {
    assert.ok(['base', 'target'].includes(side) && isAbsolute(executionWork));
    assert.deepEqual(await readdir(executionWork), []);
    assert.equal(new Set(ids).size, ids.length);
    const state = side === 'base' ? left : right;
    const field = side === 'base' ? 'before' : 'after';
    const indexes = new Map(cases.map((entry, i) => [entry.id, i]));
    const selected = ids.map(id => {
      const index = indexes.get(id);
      assert.ok(index !== undefined, 'case was not prepared: ' + id);
      const fixture = entries[index];
      return { fixture: { ...fixture, mutated: side === 'target' && fixture.kind === 'control' },
        descriptor: cases[index][field] };
    });
    return runCases(await realpath(executionWork), selected, state.subjects, code, state.lock);
  }
  return { inventory, cases, run };
}
