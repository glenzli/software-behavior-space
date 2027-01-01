import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildLaws } from '../laws.mjs';
import { readJSON } from '../verify.mjs';

const relative = name => new URL(name, import.meta.url);
const read = name => readFileSync(relative(name), 'utf8');

function sequenceLabels(alphabet, last, maxLength) {
  const name = { undo: '撤销', redo: '重做' };
  const labels = {};
  let prefixes = [[]];
  let index = 1;
  for (let length = 1; length <= maxLength; length++) {
    for (const prefix of prefixes) labels['seq_' + index++] = [...prefix, last].map(move => name[move]).join(' → ');
    prefixes = prefixes.flatMap(prefix => alphabet.map(move => [...prefix, move]));
  }
  return labels;
}

export function renderPage() {
  const source = readJSON(relative('../evidence/laws.json'));
  assert.deepEqual(buildLaws(), source, '研究页面与已封存的观测结果不符');
  const inputs = readJSON(relative('../contracts/resume.json'));
  const labels = sequenceLabels(inputs.alphabet, inputs.last, inputs.maxLength);
  const data = {
    seal: source.seal,
    snapshots: Object.fromEntries(inputs.initial.map(({ id, state }) => [id,
      Array.from({ length: state.length }, (_, index) => state['entry_' + index])])),
    resume: source.resume.profiles.map(({ id, inspected, groups }) => ({ id, inspected, groups, labels })),
    policy: source.policy.profiles,
  };
  const encoded = JSON.stringify(data).replace(/[<>&]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  return read('./template.html')
    .replace('/* RETRY_CSS */', () => read('./style.css'))
    .replace('RETRY_DATA', () => encoded)
    .replace('/* RETRY_APP */', () => read('./app.js'));
}

const [mode, ...rest] = process.argv.slice(2);
assert((mode === undefined || mode === '--check') && !rest.length, 'node experiments/retry/explorer/build.mjs [--check]');
const html = renderPage();
if (mode === '--check') assert.equal(read('./index.html'), html, '生成页与证据不符');
else writeFileSync(relative('./index.html'), html);
process.stdout.write(JSON.stringify({ verified: true }) + '\n');
