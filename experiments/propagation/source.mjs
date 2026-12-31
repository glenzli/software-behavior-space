import assert from 'node:assert/strict';
import { git, hash } from '../blind/native.mjs';

export const files = {
  s: 'ReviewSelectionState.qml',
  c: 'ReviewComparisonState.qml',
  d: 'ReviewCullingState.qml',
};
const path = 'apps/desktop/qml/';
const start = '514b9f7495b889ada1e4bbf7f3fb0677ddca4680';
const end = 'cbc18af56eeef1a584e92fabc4081fe6d8af2423';
export function revisions() {
  const history = git('rev-list', '--first-parent', '--reverse', end).split('\n');
  const changes = git(
    'rev-list',
    '--first-parent',
    '--reverse',
    start + '..' + end,
    '--',
    ...Object.values(files).map((f) => path + f),
  ).split('\n');
  const refs = new Set([start, ...changes, end]);
  const versions = history.flatMap((sha, i) => (refs.has(sha) ? [{ sha, n: i + 1 }] : []));
  assert.equal(versions.length, refs.size);
  return versions;
}
export function sources({ sha }) {
  assert.match(sha, /^[a-f0-9]{40}$/);
  return Object.fromEntries(
    Object.entries(files).map(([id, name]) => [id, git('show', sha + ':' + path + name) + '\n']),
  );
}

// This recognizer is deliberately restricted to the three pinned QtObjects.
const methods = /^    function (\w+)\([^\n]*\) *\{.*?^    \}/gms;
const props =
  /^    (readonly )?property (var|bool|string|int|real|double) (\w+):[^\n]*(?:\n(?:        [^\n]*|    \}))*/gm;
export function instrument(src, owner) {
  return src
    .replace(/^QtObject \{/m, 'QtObject {\n    property var sbsCalls: []')
    .replace(methods, (block, name) =>
      block.replace('{\n', '{\n        sbsCalls.push("' + owner + '.' + name + '")\n'),
    );
}
export function catalog(texts) {
  const units = {},
    files = {},
    fields = [];
  for (const [owner, text] of Object.entries(texts)) {
    files[owner] = hash(text);
    const bodies = [...text.matchAll(methods)];
    assert.equal(bodies.length, [...text.matchAll(/^    function /gm)].length);
    const attributes = [...text.matchAll(props)];
    assert.equal(
      attributes.length,
      [...text.matchAll(/^    (?:readonly )?property (?!Timer |Connections )/gm)].length,
    );
    for (const [block, name] of bodies) units[owner + '.' + name] = block;
    for (const [block, readonly, , name] of attributes) {
      const field = owner + '.' + name;
      if (!readonly) fields.push(field);
      units[field] = block;
    }
  }
  const byName = new Map();
  for (const id of Object.keys(units)) {
    const name = id.slice(2);
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(id);
  }
  const index = {};
  for (const [id, body] of Object.entries(units)) {
    // Follow property references, including derived bindings. Calls themselves
    // come from observed entries, not all syntactically possible branches.
    const refs = new Set();
    for (const word of body.match(/\b\w+\b/g) ?? [])
      for (const ref of byName.get(word) ?? []) {
        if (ref !== id && !units[ref].startsWith('    function ')) refs.add(ref);
      }
    index[id] = { hash: hash(body), refs: [...refs].sort() };
  }
  return { files, index, fields: fields.sort() };
}
