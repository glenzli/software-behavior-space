import assert from 'node:assert/strict';

const prefixes = ['rewound', 'tip'];
const drafts = ['same', 'metadata', 'keys', 'nestedKeys', 'edit'];
const clones = ['ok', 'before', 'after'];
export const cases = prefixes.flatMap(prefix => drafts.flatMap(draft =>
  clones.map(clone => ({ id: [prefix, draft === 'nestedKeys' ? 'nested-keys' : draft, clone].join('-'),
    input: { prefix, draft, clone } }))));

const project = script => ({ project_name: 'project', last_modified: '1', global_script: script,
  layout: { columns: 2, margin: 4 }, pages: [{ text: 'synthetic', enabled: true }] });

export function fixture(input) {
  assert(prefixes.includes(input.prefix) && drafts.includes(input.draft) && clones.includes(input.clone));
  const history = ['past', 'present', 'future'].map(project);
  const active = history[input.prefix === 'rewound' ? 1 : 2];
  let draft = { ...active };
  if (input.draft === 'metadata') draft = { ...active, project_name: 'renamed-project', last_modified: '2' };
  if (input.draft === 'keys') draft = Object.fromEntries(Object.entries(active).reverse());
  if (input.draft === 'nestedKeys') draft = { ...active, layout: Object.fromEntries(Object.entries(active.layout).reverse()) };
  if (input.draft === 'edit') draft = { ...active, global_script: 'edited' };
  return { history, rewind: input.prefix === 'rewound', draft, clone: input.clone };
}
