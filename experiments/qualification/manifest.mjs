import assert from 'node:assert/strict';
import { jsonDigest } from '../../src/transfer/challenge.mjs';

export const before = 'd239a90dee69f36868fcbebce42dd54719b0dd51';
export const after = '20acd8960ae4be26166aeda07c6f507dee2dc8bd';
export const file = 'app/src/project/pageSettings.ts';
export const helper = 'app/src/project/storyboard.ts';
export const entry = 'canRepaginatePlaceholder';
export const compiler = '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39';
export const targets = ['history', 'controlled', 'partial'];
const requirement = {
  title: ['planned', 'legacy'], printableOthers: ['planned'], printOnlyOthers: [],
};
const roles = ['cover', 'title', 'body'];
const tags = ['A', 'B', '猫', '%'];
const observations = ['synchronous boolean returned by the selected declaration'];
const assumptions = [
  'Isolated TS declarations, no module initialization outside this slice',
  'Fresh standard ECMAScript intrinsics, primitive arguments, no concurrent intervention',
  'Deterministic, total and effect-free within the supported fragment',
  'AST lowering and TS transpilation preserve the selected primitives and lexical bindings',
  'One native witness per changed supported trace class, none credited to an opaque trace',
];

export function variant(seed) {
  assert.match(seed, /^[a-f0-9]{32}$/);
  return { prefix: 'blank://empty-' + tags[parseInt(seed.slice(0, 2), 16) % tags.length],
    suffix: '-' + tags[parseInt(seed.slice(2, 4), 16) % tags.length] };
}

// Authored categories, independent of any compiled or observed target value.
export function domain(seed) {
  const { prefix, suffix } = variant(seed);
  const sources = {
    planned: ['blank://story-', 'blank://story-1', 'blank://story-猫', 'blank://story-' + seed],
    protected: ['blank://empty-', ...tags.map(tag => 'blank://empty-' + tag), prefix + seed],
    legacy: ['blank://', 'blank://empty', 'blank://story', 'blank://other', 'blank://other' + suffix,
      'blank://legacy-' + seed + suffix, 'blank://EMPTY-x'],
    ordinary: ['', 'photo.png', 'blank:/', ' blank://empty-A', 'BLANK://story-', 'file://image' + suffix],
  };
  const rows = [];
  for (const [category, strings] of Object.entries(sources)) for (const source of strings) {
    for (const role of roles) for (const printOnly of [false, true]) {
      const rule = role === 'title' ? 'title' : (printOnly ? 'printOnlyOthers' : 'printableOthers');
      rows.push({ id: 'r' + rows.length, args: [source, role, printOnly], rule, category,
        expect: requirement[rule].includes(category) });
    }
  }
  assert.equal(new Set(rows.map(row => jsonDigest(row.args))).size, rows.length);
  return rows;
}

function replaceOnce(text, from, to) {
  assert.equal(text.split(from).length, 2, '受控变更的源锚不唯一');
  return text.replace(from, () => to);
}

// These are overlays of the target Git object in RAM, never new app commits.
export function overlay(modules, name, seed) {
  assert(targets.includes(name));
  const { prefix, suffix } = variant(seed);
  const result = { ...modules };
  if (name !== 'history') result[helper] = replaceOnce(result[helper],
    "const PLACEHOLDER_PREFIX = 'blank://story-';", "const PLACEHOLDER_PREFIX = '" + prefix + "';");
  if (name === 'partial') {
    const guard = '!source.startsWith(BLANK_PAGE_PREFIX)';
    result[file] = replaceOnce(result[file], guard, guard + " && !source.endsWith('" + suffix + "')");
  }
  return result;
}

export function contract(seed) {
  return { format: 'sbs.qualification/1', seed, variant: variant(seed), before, after, file, helper, entry,
    compiler, requirement, observations, assumptions, rows: domain(seed), targets };
}

export function bind(spec, source) {
  return { source: jsonDigest(source), requirement: jsonDigest(spec.requirement),
    observations: jsonDigest(spec.observations), domain: jsonDigest(spec.rows),
    assumptions: jsonDigest({ assumptions: spec.assumptions, compiler: spec.compiler, entry: spec.entry }) };
}
