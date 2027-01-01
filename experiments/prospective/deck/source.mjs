import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';

export const baseRevision = '2367804e784a80edeac43ef3fb7063e9ec1e43a1';
export const deckScope = 'apps/deck-cli/src';
export const printFile = deckScope + '/print.rs';
export const stageFile = deckScope + '/files.rs';
export const mainFile = deckScope + '/main.rs';
export const units = ['grid', 'um', 'fit_grid', 'select_copies', 'ProjectStage', 'action', 'plan'];
export const exec = promisify(execFile);
export const sha = content => createHash('sha256').update(content).digest('hex');

export async function git(repo, args) {
  return (await exec('git', ['--no-optional-locks', '--no-replace-objects', '-C', repo, ...args],
    { env: { ...process.env, GIT_NO_LAZY_FETCH: '1' }, maxBuffer: 2 ** 22 })).stdout;
}

export async function tree(repo, revision, scope) {
  const list = await git(repo, ['ls-tree', '-rz', revision, '--', scope]);
  return Object.fromEntries(list.split('\0').filter(Boolean).map(row => {
    const match = row.match(/^100(?:644|755) blob ([a-f0-9]+)\t(.+)$/s);
    assert.ok(match, 'expected a regular tracked source file');
    return [match[2], match[1]];
  }));
}

export const read = (repo, revision, path) =>
  git(repo, ['show', '--no-ext-diff', '--no-textconv', revision + ':' + path]);

function tokenAt(source, offset) {
  const rest = source.slice(offset);
  const raw = rest.match(/^(?:br|cr|r)(#*)"/);
  if (raw) {
    const end = source.indexOf('"' + raw[1], offset + raw[0].length);
    assert.ok(end >= 0, 'unterminated raw string');
    return source.slice(offset, end + 1 + raw[1].length);
  }
  const quoted = rest.match(/^(?:b|c)?"(?:\\[\s\S]|[^"\\])*"/);
  if (quoted) return quoted[0];
  const char = rest.match(/^(?:b)?'(?:\\(?:u\{[0-9a-fA-F]+\}|x[0-9a-fA-F]{2}|.)|[^'\\\n])'/);
  if (char) return char[0];
  const id = rest.match(/^[\p{ID_Start}_][\p{ID_Continue}]*/u);
  if (id) return id[0];
  const number = rest.match(/^(?:0x[\da-fA-F_]+|0b[01_]+|0o[0-7_]+|[\d][\d_]*(?:\.[\d][\d_]*)?(?:[eE][+-]?[\d][\d_]*)?)/);
  if (number) return number[0];
  return rest.match(/^(?:\.\.=|::|->|=>|\.\.|==|!=|>=|<=|&&|\|\||\+=|-=|\?)/)?.[0] ?? rest[0];
}

// Preserve literal spelling and balanced groups. Comments cannot alter an observed branch.
export function tokens(source) {
  const out = [];
  let offset = 0;
  while (offset < source.length) {
    if (/\s/.test(source[offset])) { offset++; continue; }
    if (source.startsWith('//', offset)) {
      const end = source.indexOf('\n', offset);
      offset = end < 0 ? source.length : end + 1;
      continue;
    }
    if (source.startsWith('/*', offset)) {
      let depth = 1;
      offset += 2;
      while (offset < source.length && depth > 0) {
        if (source.startsWith('/*', offset)) { depth++; offset += 2; }
        else if (source.startsWith('*/', offset)) { depth--; offset += 2; }
        else offset++;
      }
      assert.equal(depth, 0, 'unterminated block comment');
      continue;
    }
    const value = tokenAt(source, offset);
    out.push({ value, at: offset, end: offset + value.length });
    offset += value.length;
  }
  return out;
}

const text = collection => collection.map(token => token.value);
const closes = { '(': ')', '[': ']', '{': '}' };

function groupEnd(all, start) {
  const stack = [closes[all[start].value]];
  assert.ok(stack[0], 'expected balanced group');
  for (let i = start + 1; i < all.length; i++) {
    const next = all[i].value;
    if (closes[next]) stack.push(closes[next]);
    if ([')', ']', '}'].includes(next)) {
      assert.equal(next, stack.pop(), 'mismatched token group');
      if (stack.length === 0) return i;
    }
  }
  throw Error('unterminated source group');
}

function attributes(all, index) {
  if (all[index - 1]?.value === 'pub') index--;
  const out = [];
  while (all[index - 1]?.value === ']') {
    let start = index - 2;
    let depth = 1;
    for (; start >= 0 && depth > 0; start--) {
      if (all[start].value === ']') depth++;
      else if (all[start].value === '[') depth--;
    }
    if (depth !== 0 || all[start]?.value !== '#') return out;
    out.unshift(text(all.slice(start, index)));
    index = start;
  }
  return out;
}

function importsAndDirectives(all) {
  const out = [];
  for (let i = 0; i < all.length; i++) {
    const value = all[i].value;
    if (value === '#' && all[i + 1]?.value === '!' && all[i + 2]?.value === '[') {
      const end = groupEnd(all, i + 2);
      out.push(text(all.slice(i, end + 1)));
      i = end;
    } else if (value === 'use') {
      const end = all.findIndex((token, index) => index > i && token.value === ';');
      assert.ok(end > i, 'unclosed use item');
      out.push(text(all.slice(i, end + 1)));
      i = end;
    } else if (closes[value]) {
      i = groupEnd(all, i);
    }
  }
  return out;
}

function slice(file, source, all, prefix, { semicolon = false } = {}) {
  const found = [];
  for (let i = 0; i < all.length; i++) {
    if (prefix.every((part, offset) => all[i + offset]?.value === part)) found.push(i);
  }
  if (found.length !== 1) return null;
  const first = found[0];
  let cursor = first + prefix.length;
  for (; cursor < all.length; cursor++) {
    const token = all[cursor].value;
    if (semicolon && token === ';') break;
    if (!semicolon && token === '{') { cursor = groupEnd(all, cursor); break; }
    if (closes[token]) cursor = groupEnd(all, cursor);
  }
  assert.ok(cursor < all.length, 'missing item end');
  const start = all[first].at;
  const code = source.slice(start, all[cursor].end);
  return {
    file, line: source.slice(0, start).split('\n').length, source: sha(code), code,
    tokens: text(all.slice(first, cursor + 1)), attrs: attributes(all, first),
  };
}

function readItems(source, file, requests) {
  if (source === undefined) return {};
  const all = tokens(source);
  return Object.fromEntries(Object.entries(requests)
    .map(([name, prefix]) => [name, slice(file, source, all, prefix, { semicolon: name === 'Result' })]));
}

export function supportedSource(contents) {
  const printing = readItems(contents[printFile], printFile, {
    grid: ['fn', 'grid'], um: ['fn', 'um'], fit_grid: ['fn', 'fit_grid'],
    select_copies: ['fn', 'select_copies'], action: ['fn', 'action'], plan: ['fn', 'plan'],
    Content: ['enum', 'Content'], Imposition: ['struct', 'Imposition'],
  });
  const staging = readItems(contents[stageFile], stageFile, {
    ProjectStage: ['struct', 'ProjectStage'], stageMethods: ['impl', 'ProjectStage'],
    stageDrop: ['impl', 'Drop', 'for', 'ProjectStage'],
  });
  const caller = readItems(contents[mainFile], mainFile, {
    Result: ['type', 'Result'], Failure: ['struct', 'Failure'], fail: ['fn', 'fail'],
    display: ['impl', 'fmt', '::', 'Display', 'for', 'Failure'],
    error: ['impl', 'Error', 'for', 'Failure'],
  });
  return { ...printing, ...staging, ...caller };
}

export async function inventorySources(repo, revision, scoped) {
  const sources = {};
  const functions = [];
  for (const file of Object.keys(scoped).filter(name => name.endsWith('.rs')).sort()) {
    const source = await read(repo, revision, file);
    sources[file] = source;
    const all = tokens(source);
    for (const [i, token] of all.entries()) {
      const next = all[i + 1];
      if (token.value === 'fn' && next && /^[a-zA-Z_]\w*$/.test(next.value)) {
        functions.push({ file, name: next.value, line: source.slice(0, token.at).split('\n').length });
      }
    }
  }
  const imports = Object.fromEntries([printFile, mainFile, stageFile].flatMap(file => sources[file] === undefined
    ? [] : [[file, sha(JSON.stringify(importsAndDirectives(tokens(sources[file]))))]]));
  return { sources, functions, imports, subjects: supportedSource(sources) };
}

export const sameTokens = (left, right) =>
  Boolean(left && right) && JSON.stringify([left.tokens, left.attrs]) === JSON.stringify([right.tokens, right.attrs]);

export const num = token => token === undefined ? Number.NaN : Number(token.replaceAll('_', ''));
