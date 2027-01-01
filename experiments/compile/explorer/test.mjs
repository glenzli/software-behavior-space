import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { publishedPlan, readArchives, schedulerData } from '../projection/archives.mjs';

function node() {
  const listeners = new Map();
  return { textContent: '', className: '', hidden: false, dataset: {}, children: [],
    addEventListener(name, callback) { listeners.set(name, callback); },
    dispatch(name) { listeners.get(name)(); },
    append(child) { this.children.push(child); },
    replaceChildren() { this.children = []; } };
}

test('the offline explorer applies the documented controls to the actual 512 pairs', () => {
  const sample = schedulerData(readArchives(publishedPlan));
  const names = ['fields', 'groups', 'conflicts', 'classes', 'witness', 'pair', 'summary', 'verdict',
    'reset', 'keepAll', 'minimize', 'seal'];
  const elements = new Map(names.map(name => [name, node()]));
  const template = readFileSync(new URL('template.html', import.meta.url), 'utf8');
  const checkboxes = [...template.matchAll(/data-field="([A-Za-z_]+)"( checked)?><span class="fieldName">([^<]+)<\/span>/g)]
    .map(([, field, checked, label]) => ({ ...node(), dataset: { field }, checked: !!checked,
      closest: () => ({ querySelector: () => ({ textContent: label }) }) }));
  const radios = [{ ...node(), value: 'scope', checked: false }, { ...node(), value: 'both', checked: true }];
  const document = { getElementById: id => elements.get(id), createElement: node,
    querySelectorAll: selector => selector === '[data-field]' ? checkboxes : radios };
  new vm.Script(readFileSync(new URL('app.js', import.meta.url), 'utf8')).runInNewContext({ sample, document }, { timeout: 500 });

  const get = id => elements.get(id);
  const counts = () => names.slice(0, 4).map(name => Number(get(name).textContent));
  function observe(expected, hidden) {
    assert.deepEqual(counts(), expected);
    assert.equal(get('pair').hidden, hidden);
    assert.equal(get('verdict').dataset.ok, String(expected[2] === 0));
    if (!hidden) assert.equal(get('witness').children.slice(0, 9).filter(item => item.className === 'delta').length, 1);
  }
  function mode(index) {
    radios.forEach((radio, i) => { radio.checked = i === index; });
    radios[index].dispatch('change');
  }
  function omit(field) {
    const item = checkboxes.find(candidate => candidate.dataset.field === field);
    item.checked = false;
    item.dispatch('change');
  }

  observe([7, 128, 1, 3], false);
  mode(0);
  observe([7, 128, 0, 2], true);
  omit('active');
  observe([6, 64, 1, 2], false);
  get('reset').dispatch('click');
  observe([7, 128, 0, 2], true);
  get('minimize').dispatch('click');
  observe([7, 128, 0, 2], true);
  mode(1);
  get('minimize').dispatch('click');
  observe([9, 512, 0, 3], true);
  omit('scope_pending');
  observe([8, 256, 1, 3], false);
  get('keepAll').dispatch('click');
  observe([9, 512, 0, 3], true);
  assert.equal(get('seal').textContent, publishedPlan);
});
