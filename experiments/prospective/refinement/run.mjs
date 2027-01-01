import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtures } from '../deck/fixtures.mjs';
import { exec, sha } from '../deck/source.mjs';
import { countFootprint, inspect } from './source.mjs';
import { verify } from './verify.mjs';

const corpus = fixtures.filter(entry => entry.kind === 'real'
  && ['grid', 'select_copies'].includes(entry.unit));
assert.equal(corpus.length, 18);
const support = ['Result', 'Failure', 'display', 'error', 'fail'];
const quote = value => JSON.stringify(value);
const opt = (value, encode = String) => value === null ? 'None' : 'Some(' + encode(value) + ')';

function options({ columns = null, rows = null, content = 'Quantities', cardId = null, copies = null }) {
  return 'Imposition { columns: ' + opt(columns) + ', rows: ' + opt(rows)
    + ', content: Content::' + content + ', card_id: ' + opt(cardId, id => quote(id) + '.into()')
    + ', copies: ' + opt(copies) + ' }';
}

function composition(cards) {
  return 'CardKitRequest { layout: None, canvas_width: 750, canvas_height: 1050, cards: vec!['
    + cards.map(card => 'CardKitCard { id: ' + quote(card.id) + '.into(), quantity: ' + card.quantity + ' }').join(', ')
    + '] }';
}

const tailCases = [
  ['c1-256', 1, 1, 256],
  ['c1-257', 1, 1, 257],
  ['c2-512', 2, 1, 512],
  ['c2-513', 2, 1, 513],
  ['c15-3840', 3, 5, 3840],
  ['c15-3841', 3, 5, 3841],
  ['c16-4096', 4, 4, 4096],
  ['c16-4097', 4, 4, 4097],
];

function olderCase(fixture) {
  if (fixture.unit === 'grid') {
    return 'emit(' + quote(fixture.id) + ', print_only(returned(grid(&' + options(fixture.input) + '), '
      + '|result| result.map(|(c,r)| format!("[{c},{r}]")).unwrap_or_else(|| "null".into()))));';
  }
  return 'emit(' + quote(fixture.id) + ', print_only(returned(select_copies(&' + composition(fixture.input.cards)
    + ', &' + options(fixture.input) + ', ' + fixture.input.capacity + '), copies_json)));';
}

const card = (id, quantity) => ({ id, quantity });

function crossCase([id, columns, rows, count], target, extra = null) {
  const imposition = extra ?? { columns, rows, content: 'Repeat', cardId: 'pear', copies: count };
  const cards = extra ? [card('pear', 3), card('apple', 0), card('fig', 2)] : [card('pear', 1)];
  const checkGrid = 'let (c, r) = grid(&imp).unwrap().unwrap();';
  const local = 'let local = returned(select_copies(&composition, &imp, c * r), '
    + (extra ? 'copies_json' : 'summarize_copies') + ');';
  const result = target ? [
    'let tail = returned(imposed_tail(&composition, &imp, c, r), copies_json);',
    'let negative = returned(no_page_gate(&composition, &imp, c, r), copies_json);',
    'emit(' + quote(id) + ', format!("{{\\"capacity\\":{},\\"local\\":{local},\\"targetTail\\":{tail},\\"controlNoGate\\":{negative}}}", c*r));',
  ] : [
    'emit(' + quote(id) + ', format!("{{\\"capacity\\":{},\\"local\\":{local}}}", c*r));',
  ];
  return ['{', 'let imp = ' + options(imposition) + ';', checkGrid,
    'let composition = ' + composition(cards) + ';', local, ...result, '}'].join('\n');
}

async function probeSources(analysis, index) {
  const target = index === 1;
  const source = analysis.versions[index].subjects;
  const [observe, printing] = await Promise.all(['observe.rs', 'printing.rs'].map(name =>
    readFile(new URL('../deck/' + name, import.meta.url), 'utf8')));
  const projection = 'struct Imposition { '
    + analysis.sourceProof.uses[index].fieldTypes.map(([name, type]) => name + ': ' + type).join(', ') + ' }';
  const tail = target ? [
    'use std::collections::BTreeMap;',
    'fn imposed_tail(composition: &CardKitRequest, imposition: &Imposition, columns: usize, rows: usize)'
      + ' -> Result<Vec<(String, u16)>> { ' + analysis.tail.original + ' }',
    'fn no_page_gate(composition: &CardKitRequest, imposition: &Imposition, columns: usize, rows: usize)'
      + ' -> Result<Vec<(String, u16)>> { ' + analysis.tail.without + ' }',
  ] : [];
  return [
    '#![allow(dead_code)]',
    'use std::{fmt, error::Error};',
    ...support.map(name => (name === 'Failure' ? '#[derive(Debug)]\n' : '') + source[name].code),
    '#[derive(Default, PartialEq, Eq)]\n' + source.Content.code,
    projection, observe, printing, source.grid.code, source.select_copies.code, ...tail,
    'fn summarize_copies(copies: Vec<(String,u16)>) -> String {',
    '    format!("{{\\"count\\":{},\\"first\\":{},\\"last\\":{}}}", copies.len(),',
    '      copies_json(copies.first().cloned().into_iter().collect()),',
    '      copies_json(copies.last().cloned().into_iter().collect()))',
    '}',
    'fn main() {',
    ...corpus.map(olderCase),
    ...tailCases.map(check => crossCase(check, target)),
    crossCase(['mixed-order', 2, 2, 5], target, { columns: 2, rows: 2, content: 'Quantities' }),
    '}',
  ].join('\n');
}

async function runRust(source, index, work) {
  const path = join(work, 'v' + index);
  await mkdir(path);
  await writeFile(join(path, 'probe.rs'), source);
  const env = { ...process.env, TMPDIR: path, TMP: path, TEMP: path, RUST_BACKTRACE: '0' };
  const start = process.hrtime.bigint();
  await exec('rustc', ['--edition=2024', '-C', 'codegen-units=1', '-C', 'overflow-checks=yes',
    'probe.rs', '-o', 'probe'], { cwd: path, env, timeout: 15000, maxBuffer: 2 ** 20 });
  const compiled = process.hrtime.bigint();
  const { stdout } = await exec(join(path, 'probe'), [], { cwd: path, env, timeout: 5000, maxBuffer: 2 ** 21 });
  const done = process.hrtime.bigint();
  return {
    projection: sha(source),
    rows: stdout.trim().split('\n').map(line => JSON.parse(line)),
    timing: { compileNs: Number(compiled - start), executionNs: Number(done - compiled) },
  };
}

export async function capture(repo) {
  const work = await mkdtemp(join(tmpdir(), 'sbs-deck-refinement-'));
  const analysis = await inspect(repo);
  const version = (await exec('rustc', ['--version'], { cwd: work, timeout: 3000 })).stdout.trim();
  const original = await runRust(await probeSources(analysis, 0), 0, work);
  const target = await runRust(await probeSources(analysis, 1), 1, work);
  return {
    format: 'sbs.deck-refinement/1', stage: 'post-audit',
    source: analysis.sourceProof, rustc: version,
    conditions: ['same positive capacity from an actual 1–8 explicit grid', 'prior Shape geometry succeeds'],
    corpus: corpus.map(({ id, unit, input }) => ({ id, unit, input })),
    arithmetic: countFootprint(),
    original, target,
  };
}

const current = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === current) {
  const repo = resolve(process.env.SBS_REPO_ROOT ?? resolve(import.meta.dirname, '../../../..'), 'deck');
  const archive = new URL('./evidence.json', import.meta.url);
  const command = process.argv[2];
  if (command === '--execute') {
    const evidence = await capture(repo);
    const summary = verify(evidence);
    let replayMatches;
    try {
      await writeFile(archive, JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
      replayMatches = null;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const previous = JSON.parse(await readFile(archive, 'utf8'));
      verify(previous);
      const stable = ({ original, target, ...context }) => {
        const { timing: _, ...before } = original;
        const { timing: __, ...after } = target;
        return { ...context, original: before, target: after };
      };
      assert.deepEqual(stable(evidence), stable(previous), 'replay differs from first archived execution');
      replayMatches = true;
    }
    console.log(JSON.stringify({ ...summary, replayMatches }, null, 2));
  } else if (command === '--check') {
    console.log(JSON.stringify(verify(JSON.parse(await readFile(archive, 'utf8'))), null, 2));
  } else {
    assert.equal(command, undefined, 'use --check or --execute');
    console.log(JSON.stringify({ source: (await inspect(repo)).sourceProof, arithmetic: countFootprint() }, null, 2));
  }
}
