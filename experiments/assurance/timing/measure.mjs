import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { published, verifyBundle } from '../engine.mjs';
import { compileDriver, localProcess, renderDriver, runtime } from '../writer/native.mjs';
import { digest, extractSlices, project } from '../writer/source.mjs';

const here = resolve(fileURLToPath(new URL('./', import.meta.url)));
const scratch = join(project, 'runs', 'assurance', 'timing');
const revision = 'cbc18af56eeef1a584e92fabc4081fe6d8af2423';
const anchors = {
  plan: '5316a5397b2aa4335b167982633e54de3e613e9bc9ddb62ba56490cc61ae67f4',
  run: '4e5ab9deb77890c2c76ea7c06e7cc463285d3e2af34c1d04d351a23f04f4648d',
  audit: '1e70c4204203355aefb8b94e8786acdde62d7f7922729e623f58e7b767bf18f1',
};
const order = [['selected', 'full'], ['full', 'selected'], ['selected', 'full'], ['full', 'selected']];
const scope = {
  warmup: 'one full untimed-for-estimation calibration, checked against cold observations',
  process: 'fresh process and SQLite files per sample, one compiled binary shared by every sample',
  timing: 'process wall clock includes launcher, receipt channels and fixture setup, excluding row parsing and verification',
  limit: 'single pinned version and local run, finite samples, no assertion about complete workflow speed',
};
const hex = /^[a-f0-9]{64}$/;
const read = (filename) => JSON.parse(readFileSync(join(here, filename), 'utf8'));
const save = (filename, value) => writeFileSync(join(here, filename), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const ns = (start) => Number(process.hrtime.bigint() - start);
const ms = (value) => Math.round(value / 1000) / 1000;
const ownDigest = () => digest(readFileSync(fileURLToPath(import.meta.url)));

function seal(phase, value) {
  const body = { format: 'sbs.assurance.writer-timing.' + phase + '/1', ...value };
  assert(!/\/(?:Users|home|private|tmp)\/|file:\/\//.test(JSON.stringify(body)), '归档含宿主绝对路径');
  return { ...body, seal: jsonDigest(body) };
}

function unseal(phase, record, expected) {
  const { format, seal: found, ...value } = record;
  assert.equal(format, 'sbs.assurance.writer-timing.' + phase + '/1');
  assert.equal(found, seal(phase, value).seal);
  if (expected !== undefined) assert.equal(found, expected);
}

function archived() {
  const { plan, run, audit } = verifyBundle(published('writer'), 'writer', anchors);
  const edition = plan.versions.find((row) => row.revision === revision);
  const chosen = run.stages.find((row) => row.revision === revision);
  const cold = audit.stages.find((row) => row.revision === revision);
  assert(edition && chosen && cold);
  assert.deepEqual(cold.extraction, edition);
  const inputs = Object.fromEntries(edition.cases.map(({ id, input }) => [id, input]));
  const full = edition.cases.map(({ id }) => id);
  const selected = chosen.plan.selected;
  assert.equal(selected.length, 4);
  assert.equal(full.length, 8);
  assert(selected.every((id) => Object.hasOwn(inputs, id)));
  assert.deepEqual(cold.captures.map(({ id }) => id), full);
  assert(cold.captures.every(({ observed }) => observed && Array.isArray(observed.events)));
  const observed = Object.fromEntries(cold.captures.map(({ id, observed }) => [id, observed]));
  for (const capture of chosen.captures) assert.deepEqual(capture.observed, observed[capture.id]);
  return { inputs, ids: { selected, full }, observed, edition, execution: plan.execution,
    previous: { newNs: Math.round(chosen.timing.nativeMs * 1e6), coldNs: Math.round(cold.timing.nativeMs * 1e6) } };
}

function resources() {
  const text = execFileSync('/usr/bin/vm_stat', [], { encoding: 'utf8', timeout: 2000 });
  const counter = (name) => {
    const value = text.match(new RegExp('^' + name + ':\\s*(\\d+)\\.', 'm'));
    assert(value && Number.isSafeInteger(Number(value[1])), '缺少内存换出计数 ' + name);
    return Number(value[1]);
  };
  return { pageouts: counter('Pageouts'), swapouts: counter('Swapouts') };
}

function sameResources(a, label) {
  const current = resources();
  assert.deepEqual(current, a, '内存换出计数变化，暂停于 ' + label);
  return current;
}

function live(source) {
  const extracted = extractSlices(revision);
  const host = runtime();
  assert.deepEqual(extracted.sources, source.edition.sources);
  assert.deepEqual(extracted.report, source.edition.ir.slices);
  assert.deepEqual(extracted.loc, source.edition.ir.loc);
  assert.deepEqual(extracted.shape, source.edition.ir.checkedHelperTokens);
  assert.equal(extracted.mode, source.edition.ir.transaction);
  assert.deepEqual(host, source.execution.binding);
  assert.deepEqual(host, source.edition.ir.runtime);
  assert.equal(source.execution.node, process.versions.node);
  assert.equal(source.execution.v8, process.versions.v8);
  assert.equal(source.execution.platform, process.platform);
  assert.equal(source.execution.arch, process.arch);
  return { code: renderDriver(extracted.parts), host };
}

function checkPlan(plan, source, expected) {
  unseal('plan', plan, expected);
  assert.deepEqual(plan.anchors, anchors);
  assert.equal(plan.revision, revision);
  assert.equal(plan.measureProgram, ownDigest());
  assert.deepEqual(plan.sourceExecution, source.execution);
  assert.deepEqual(plan.ids, source.ids);
  assert.deepEqual(plan.inputs, source.inputs);
  assert.deepEqual(plan.order, order);
  assert.deepEqual(plan.scope, scope);
  assert.deepEqual(plan.previous, source.previous);
  assert(hex.test(plan.renderedSha256));
  assert(Number.isSafeInteger(plan.prepareNs) && plan.prepareNs >= 0);
}

function prepare() {
  const start = process.hrtime.bigint();
  const source = archived();
  const { code } = live(source);
  const plan = seal('plan', { anchors, revision, measureProgram: ownDigest(), sourceExecution: source.execution,
    ids: source.ids, inputs: source.inputs, previous: source.previous, order, scope,
    renderedSha256: digest(code), prepareNs: ns(start) });
  checkPlan(plan, source);
  save('plan.json', plan);
  return { seal: plan.seal, selected: plan.ids.selected, full: plan.ids.full, prepareMs: ms(plan.prepareNs) };
}

function checkedTrial(trial, group, plan, source) {
  assert.equal(trial.group, group);
  assert.deepEqual(trial.ids, plan.ids[group]);
  assert.equal(trial.sqlite, plan.sourceExecution.binding.sqlite);
  assert.deepEqual(trial.rows, trial.ids.map((id) => ({ id, observed: source.observed[id] })));
  for (const elapsed of [trial.processNs, trial.checkNs]) assert(Number.isSafeInteger(elapsed) && elapsed >= 0);
}

function measure(built, group, plan, source) {
  const cwd = mkdtempSync(join(scratch, `child-${group}-`));
  assert.equal(realpathSync(cwd), cwd);
  const ids = plan.ids[group];
  const args = ids.flatMap((id) => {
    const { fault, race, variantMatches, attempt, intent } = plan.inputs[id];
    return [id, fault, race, String(variantMatches), attempt, intent];
  });
  const start = process.hrtime.bigint();
  const stdout = localProcess(built.binary, args, cwd, 10_000);
  const processNs = ns(start);
  const validation = process.hrtime.bigint();
  const [{ sqlite }, ...rows] = stdout.trim().split('\n').map((line) => JSON.parse(line));
  const trial = { group, ids, sqlite, rows, processNs, checkNs: 0 };
  checkedTrial(trial, group, plan, source);
  return { ...trial, checkNs: ns(validation) };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
}

function summarize(pairs) {
  const counts = pairs.map((samples) => {
    const selected = samples.find((sample) => sample.group === 'selected').processNs;
    const full = samples.find((sample) => sample.group === 'full').processNs;
    return { selected, full, saved: full - selected };
  });
  const selectedNs = median(counts.map(({ selected }) => selected));
  const fullNs = median(counts.map(({ full }) => full));
  const pairedNs = median(counts.map(({ saved }) => saved));
  return { pairsMs: counts.map(({ selected, full, saved }, index) => ({ number: index + 1,
    order: order[index], selected: ms(selected), full: ms(full), selectedSavings: ms(saved) })),
  mediansMs: { selected: ms(selectedNs), full: ms(fullNs), pairedSavings: ms(pairedNs) },
  medianRuntimesDifferencePercent: Math.round((fullNs - selectedNs) * 10000 / fullNs) / 100,
  selectedFasterPairs: counts.filter(({ saved }) => saved > 0).length };
}

export function verifyTiming(plan, evidence, expected) {
  const source = archived();
  checkPlan(plan, source, expected);
  unseal('evidence', evidence);
  assert.equal(evidence.plan, plan.seal);
  assert.equal(evidence.compilations, 1);
  assert(hex.test(evidence.binarySha256));
  assert.deepEqual(evidence.resource.checkpoints, Array.from({ length: 11 }, () => evidence.resource.start));
  for (const value of Object.values(evidence.resource.start)) assert(Number.isSafeInteger(value) && value >= 0);
  checkedTrial(evidence.warmup, 'full', plan, source);
  assert.equal(evidence.pairs.length, order.length);
  for (const [index, pair] of evidence.pairs.entries()) {
    assert.equal(pair.length, 2);
    for (const [sample, group] of pair.entries()) checkedTrial(group, order[index][sample], plan, source);
  }
  for (const elapsed of [evidence.bindingNs, evidence.compileNs]) assert(Number.isSafeInteger(elapsed) && elapsed >= 0);
  const summary = summarize(evidence.pairs);
  assert.deepEqual(evidence.summary, summary);
  return { seal: plan.seal, evidenceSeal: evidence.seal, preparationMs: ms(plan.prepareNs),
    bindingMs: ms(evidence.bindingNs), buildMs: ms(evidence.compileNs), warmupMs: ms(evidence.warmup.processNs),
    previousLatestMs: { new: ms(plan.previous.newNs), cold: ms(plan.previous.coldNs) }, ...summary };
}

function run(plan, expected) {
  const memory = resources();
  const start = process.hrtime.bigint();
  const source = archived();
  checkPlan(plan, source, expected);
  const { code, host } = live(source);
  assert.equal(digest(code), plan.renderedSha256);
  mkdirSync(scratch, { recursive: true });
  assert.equal(realpathSync(scratch), scratch);
  const bindingNs = ns(start);
  const checkpoints = [sameResources(memory, '编译前')];
  const build = process.hrtime.bigint();
  const built = compileDriver(code, host, { directory: scratch });
  const compileNs = ns(build);
  checkpoints.push(sameResources(memory, '编译后'));
  const binarySha256 = digest(readFileSync(built.binary));
  const warmup = measure(built, 'full', plan, source);
  checkpoints.push(sameResources(memory, '校准后'));
  const pairs = order.map((pair) => pair.map((group) => {
    const sample = measure(built, group, plan, source);
    checkpoints.push(sameResources(memory, '配对原件进程后'));
    return sample;
  }));
  const evidence = seal('evidence', { plan: plan.seal, compilations: 1, binarySha256, bindingNs, compileNs,
    resource: { start: memory, checkpoints }, warmup, pairs, summary: summarize(pairs) });
  const checked = verifyTiming(plan, evidence, expected);
  save('evidence.json', evidence);
  return checked;
}

async function main([command, flag, expected]) {
  if (command === 'prepare') return prepare();
  assert(flag === '--seal' && hex.test(expected), '需要 --seal 和独立登记的计划摘要');
  const plan = read('plan.json');
  if (command === 'run') return run(plan, expected);
  assert.equal(command, 'verify');
  return verifyTiming(plan, read('evidence.json'), expected);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try { console.log(JSON.stringify(await main(process.argv.slice(2)), null, 2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
