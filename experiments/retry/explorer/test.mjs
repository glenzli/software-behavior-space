import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

class Element {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.attributes = new Map();
    this.dataset = {};
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(key, value) { this.attributes.set(key, value); }
  focus() { this.focused = true; }
  click() { if (!this.disabled) this.onclick(); }
}

function fixture() {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const nodes = new Map([...html.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\sid="([^"]+)"/g)]
    .map(([, tag, id]) => [id, new Element(tag)]));
  const byId = id => nodes.get(id);
  byId('retry-data').textContent = /id="retry-data">([^<]*)<\/script>/.exec(html)[1];
  byId('checkpoint').value = 'locationHidden';
  byId('profile').value = 'pure';
  for (const id of ['head', 'receipt', 'strict']) byId(id).checked = false;
  const source = /<script>([\s\S]+)<\/script>/.exec(html)[1];
  vm.runInNewContext(source, {
    document: { createElement: tag => new Element(tag), getElementById: byId, querySelector: id => byId(id.slice(1)) },
  }, { timeout: 300 });
  const select = (id, value) => { byId(id).value = value; byId(id).onchange(); };
  const toggle = id => { byId(id).checked = !byId(id).checked; byId(id).onchange(); };
  return { byId, select, toggle };
}

test('step both trajectories and reveal the copied snapshots and budget conflict', () => {
  const { byId, select } = fixture();
  assert.match(byId('outcome').textContent, /最短 4 步/);
  assert.equal(byId('rows').children.length, 2);
  byId('moves').children[4].click();
  assert(byId('moves').children[4].focused);
  const pairs = byId('rows').children.map(card => ({
    snapshot: card.children[1].children.find(cell => cell.attributes.get('aria-current') === 'true').textContent,
    summary: card.children[2].textContent,
  }));
  assert.deepEqual(pairs.map(row => row.snapshot), ['B', 'B']);
  assert.match(pairs[0].summary, /复制 4 次/);
  assert.match(pairs[1].summary, /复制 3 次/);
  select('profile', 'counted');
  assert.equal(byId('outcome').dataset.status, 'conflict');
  assert.match(byId('trail-title').textContent, /反例/);
  assert.equal(byId('history-core').children[0].tagName, 'details');
  select('checkpoint', 'beforeMove');
  assert.match(byId('outcome').textContent, /最短 1 步/);
  assert.equal(byId('rows').children.length, 1);
});

test('policy filters refine the groups while stronger requirements may need more information', () => {
  const { byId, toggle } = fixture();
  byId('nav-policy').click();
  assert(byId('history').hidden && !byId('policy').hidden);
  assert.equal(byId('policy-result').dataset.status, 'conflict');
  toggle('receipt');
  assert.equal(byId('policy-result').dataset.status, 'feasible');
  toggle('strict');
  assert.equal(byId('policy-result').dataset.status, 'conflict');
  toggle('head');
  assert.equal(byId('policy-result').dataset.status, 'feasible');
  assert.equal(byId('groups').children.length, 3);
});
