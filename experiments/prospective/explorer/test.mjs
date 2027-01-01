import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import { sealArtifact } from '../../../src/prospective/plan.mjs';
import { makeAudit, makePlan, makeRun, snapshot } from '../../../src/prospective/records.mjs';
import { jsonDigest } from '../../../src/transfer/challenge.mjs';
import { isolatedJson, readStudy, renderPage, studyData } from './build.mjs';

const contract = { id: 'same-return-and-effects/v1', observations: ['return', 'effects'],
  maxSubjects: 40, maxInputs: 12, controls: true };
const extraction = { timerNs: 40 };
const source = '1'.repeat(64);
const pair = (id, repo) => ({ id, adapter: 'typescript', repo, base: 'a'.repeat(40), target: 'b'.repeat(40), scope: 'src' });
const unit = (definition, extra = {}) => ({ file: 'src/demo.ts', line: 2, source, definition,
  effect: 'closed', runnable: true, reason: '合成', ...extra });
const candidate = (id, before, after, kind = 'real') => ({ id, kind, unit: 'src/demo.ts#' + id,
  input: { sentinel: '</script><script>' }, before, after });
const observe = (id, value) => ({ id, value: { return: value, effects: [] } });
const collection = rows => ({ timerNs: 100, result: { rows, timing: { originalRuns: rows.length } } });

function fixture() {
  const first = pair('example-a', 'storybook-co-editor');
  const second = pair('example-b', 'math-workspace');
  const view = cases => snapshot({ inventory: { changedFiles: ['src/demo.ts'] }, cases }, contract);
  const a = view([
    candidate('stable', unit('same'), unit('same')),
    candidate('changed', unit('before'), unit('change')),
    candidate('opaque', unit('full'), unit(null, { effect: 'unknown', runnable: false })),
    candidate('removed', unit('lost'), null),
    candidate('control', unit('probe'), unit('probe'), 'control'),
  ]);
  const b = view([candidate('independent', unit('second'), unit('second'))]);
  const planInput = [
    { pair: first, static: a, extraction, old: collection(a.cases.map(item => observe(item.id, 1))) },
    { pair: second, static: b, extraction, old: collection([observe('independent', 4)]) },
  ];
  const frozen = sealArtifact('freeze', { config: { pairs: [first, second], contract, budget: 1 } });
  const plan = makePlan(frozen, planInput);
  const batch = (id, model, rows) => ({ id, static: jsonDigest(model), extraction, target: collection(rows) });
  const run = makeRun(frozen, plan,
    [batch(first.id, a, [observe('changed', 8)]), batch(second.id, b, [])]);
  const audit = makeAudit(frozen, plan, run,
    [batch(first.id, a, [observe('stable', 1), observe('changed', 8), observe('control', 1)]),
      batch(second.id, b, [observe('independent', 4)])]);
  return { frozen, plan, run, audit };
}

test('renders only a fully verified four-artifact bundle and isolates JSON script data', () => {
  const bundle = fixture();
  const expected = bundle.plan.seal;
  const data = studyData(bundle, expected);
  assert.deepEqual(data.projects.map(item => item.cases.length), [5, 1]);
  assert.throws(() => studyData(bundle, 'e'.repeat(64)), /锚点/);
  assert.throws(() => studyData({ ...bundle, audit: null }, expected), /四件套/);
  assert.throws(() => studyData({ ...bundle, audit: { ...bundle.audit, plan: 'x' } }, expected), /指纹/);
  const payload = ['</script><script>', 'a&b', String.fromCodePoint(0x2028, 0x2029)];
  assert(!/[<>&\u2028\u2029]/.test(isolatedJson(payload)));
  assert.deepEqual(JSON.parse(isolatedJson(payload)), payload);
  const html = renderPage(data);
  const embedded = html.match(/<script id="study-data" type="application\/json">([^<]+)<\/script>/)[1];
  assert.deepEqual(JSON.parse(embedded), data);
  assert(!html.includes('PROSPECTIVE_DATA'));
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  for (const required of ['projects', 'kind', 'action', 'summary', 'bar', 'counts', 'cases', 'position',
    'prev', 'next', 'unit', 'location', 'decision', 'input', 'old', 'selected', 'actual', 'verdict', 'detail', 'seal']) {
    assert.equal(ids.filter(id => id === required).length, 1, required);
  }
  assert(!/<(?:script|link|img|iframe)\b[^>]*(?:src|href)=/i.test(html));

  const root = fileURLToPath(new URL('../../../runs/prospective/explorer/', import.meta.url));
  mkdirSync(root, { recursive: true });
  const directory = mkdtempSync(path.join(root, 'synthetic-'));
  for (const name of ['freeze', 'plan', 'run', 'audit']) {
    const key = name === 'freeze' ? 'frozen' : name;
    writeFileSync(path.join(directory, name + '.json'), JSON.stringify(bundle[key]));
  }
  assert.deepEqual(readStudy(directory, expected), data);
  writeFileSync(path.join(directory, 'viewer.html'), html);
});


class Element {
  children = [];
  dataset = {};
  style = {};
  attributes = {};
  callbacks = {};
  textContent = '';
  value = '';

  setAttribute(key, value) { this.attributes[key] = value; }
  append(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(event, callback) { this.callbacks[event] = callback; }
  fire(name) { this.callbacks[name](); }
}

test('view controls switch real/control, project, action and record without executing a repository', () => {
  const bundle = fixture();
  const data = studyData(bundle, bundle.plan.seal);
  const nodes = {};
  const document = {
    querySelector: () => ({ textContent: JSON.stringify(data) }),
    getElementById: key => nodes[key] ??= new Element(),
    createElement: () => new Element(),
  };
  const JS = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  new vm.Script(JS).runInNewContext({ document });
  assert.match(nodes.summary.textContent, /真实版本 4 个输入/);
  assert.equal(nodes.bar.children.length, 3);
  assert.equal(nodes.verdict.dataset.tone, 'same');
  assert.equal(nodes.position.textContent, '1 / 4');
  nodes.next.fire('click');
  assert.match(nodes.unit.textContent, /#changed/);
  assert.match(nodes.actual.textContent, /8/);
  assert.equal(nodes.verdict.dataset.tone, 'changed');

  nodes.action.value = 'unknown';
  nodes.action.fire('change');
  assert.equal(nodes.cases.children.length, 2);
  assert.equal(nodes.verdict.dataset.tone, 'unknown');
  nodes.next.fire('click');
  assert.match(nodes.verdict.textContent, /入口缺失/);

  nodes.action.value = 'changed';
  nodes.action.fire('change');
  assert.equal(nodes.cases.children.length, 1);
  assert.match(nodes.detail.textContent, /完整输入/);
  assert.match(nodes.detail.textContent, /固定修订/);

  nodes.action.value = 'all';
  nodes.action.fire('change');
  nodes.kind.value = 'control';
  nodes.kind.fire('change');
  assert.match(nodes.summary.textContent, /人为对照 1 个输入/);
  nodes.projects.children[1].fire('click');
  assert.equal(nodes.projects.children[1].attributes['aria-pressed'], 'true');
  assert.equal(nodes.cases.disabled, true);
  assert.equal(nodes.position.textContent, '0 / 0');
  nodes.kind.value = 'real';
  nodes.kind.fire('change');
  assert.match(nodes.unit.textContent, /#independent/);
  assert.equal(nodes.position.textContent, '1 / 1');
});
