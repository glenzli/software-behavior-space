import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { exec, sha } from './source.mjs';
import { cargoHome, rustixVersion } from './offline.mjs';
import { modifiedDrop, supportTypes } from './semantics.mjs';

const now = () => process.hrtime.bigint();
const ns = start => Number(now() - start);
const status = (error, fallback) => typeof error?.code === 'number'
  ? fallback + ' exited ' + error.code : fallback + ' did not complete';

export async function fixturesCode() {
  const [output, print, stage, generator, files, support] = await Promise.all(
    ['observe.rs', 'printing.rs', 'staging.rs', 'run.mjs', 'fixtures.mjs', 'offline.mjs'].map(name =>
      readFile(new URL('./' + name, import.meta.url), 'utf8')));
  return { output, print, stage, generatorHash: sha(generator), caseHash: sha(files), externalRunnerHash: sha(support) };
}

const literal = value => JSON.stringify(value);
const float = value => value === 'positiveInfinity' ? 'f64::INFINITY' : String(value) + 'f64';
const optional = (value, encode = String) => value === null ? 'None' : 'Some(' + encode(value) + ')';

function argsImposition(input) {
  return 'Imposition { columns: ' + optional(input.columns ?? null) + ', rows: ' + optional(input.rows ?? null)
    + ', content: Content::' + (input.content ?? 'Quantities') + ', card_id: '
    + optional(input.cardId ?? null, value => literal(value) + '.into()') + ', copies: '
    + optional(input.copies ?? null) + ' }';
}

function argsComposition(input) {
  const canvas = input.canvas ?? [750, 1050];
  const cards = (input.cards ?? []).map(({ id, quantity }) =>
    'CardKitCard { id: ' + literal(id) + '.into(), quantity: ' + quantity + ' }');
  return 'CardKitRequest { layout: ' + (input.canvas ? 'Some(())' : 'None') + ', canvas_width: '
    + canvas[0] + ', canvas_height: ' + canvas[1] + ', cards: vec![' + cards.join(', ') + '] }';
}

function fitExpression(input) {
  const { paper, marginMm, gapMm, offsetMm, lengthMm, strokeMm, widthMm, heightMm, columns, rows } = input;
  return [
    'let mut options = CardPrintRequestOptions { paper: CardPrintPaper::' + paper,
    ', margin_mm: ' + float(marginMm) + ', gap_mm: ' + float(gapMm),
    ', crop_mark_offset_mm: ' + float(offsetMm) + ', crop_mark_length_mm: ' + float(lengthMm),
    ', stroke_width_mm: ' + float(strokeMm) + ', card_width_mm: Some(' + float(widthMm)
      + '), card_height_mm: Some(' + float(heightMm) + ') };',
    'let composition = ' + argsComposition(input) + ';',
    'let before = pair_mm(options.card_width_mm, options.card_height_mm);',
    'let result = fit_grid(&mut options, &composition, ' + columns + ', ' + rows + ');',
    'let after = pair_mm(options.card_width_mm, options.card_height_mm);',
    'observation(returned(result, |_| "null".into()), format!("[{{\\"resource\\":\\"card_dimensions_mm\\",\\"before\\":{before},\\"after\\":{after}}}]"))',
  ].join('\n');
}

function expression(fixture, slot) {
  const { unit, input, kind } = fixture;
  if (unit === 'grid') {
    return 'print_only(returned(grid(&' + argsImposition(input)
      + '), |result| result.map(|(c,r)| format!("[{c},{r}]")).unwrap_or_else(|| "null".into())))';
  }
  if (unit === 'um') return 'print_only(returned(um(' + float(input.mm) + '), f64_json))';
  if (unit === 'select_copies') {
    return 'print_only(returned(select_copies(&' + argsComposition(input) + ', &' + argsImposition(input)
      + ', ' + input.capacity + '), copies_json))';
  }
  if (unit === 'fit_grid') return fitExpression(input);
  assert.equal(unit, 'ProjectStage');
  const module = kind === 'control' && fixture.mutated ? 'control' : 'original';
  return module + '::stage_probe(&case_root.join("' + slot + '"), ' + literal(input.action) + ')';
}

function dispatcher(cases, external) {
  return [
    'fn main() {',
    ...(external ? ['let case_root = std::path::PathBuf::from(std::env::args().nth(1).unwrap());'] : []),
    ...cases.map((fixture, i) => {
      const id = literal(fixture.id);
      return 'match std::panic::catch_unwind(|| { ' + expression(fixture, i) + ' }) { '
        + 'Ok(value) => emit(' + id + ', value), Err(_) => println!("{{\\\"id\\\":{},\\\"error\\\":\\\"rust-panic\\\"}}", quote(' + id + ')), }';
    }),
    '}',
  ].join('\n');
}

function common(subjects) {
  return ['#![allow(dead_code)]', 'use std::{error::Error, fmt};',
    ...supportTypes.map(name => (name === 'Failure' ? '#[derive(Debug)]\n' : '') + subjects[name].code)].join('\n');
}

function printProgram(subjects, fixtures, code) {
  const names = new Set(fixtures.map(fixture => fixture.unit));
  if (names.has('fit_grid')) names.add('um');
  const content = names.has('grid') || names.has('select_copies') ?
    '#[derive(Default, PartialEq, Eq)]\n' + subjects.Content.code + '\n' + subjects.Imposition.code : '';
  return [common(subjects), code.output, code.print, content, ...Array.from(names, name => subjects[name].code),
    dispatcher(fixtures, false)].join('\n');
}

function stageProgram(subjects, fixtures, code) {
  function module(name, drop) {
    return ['mod ' + name + ' {', 'use super::*;', code.stage.replace('fn stage_probe(', 'pub(super) fn stage_probe('),
      subjects.ProjectStage.code, subjects.stageMethods.code, drop.code, '}'].join('\n');
  }
  return [common(subjects), code.output,
    ...(fixtures.some(fixture => fixture.kind === 'real' || !fixture.mutated) ? [module('original', subjects.stageDrop)] : []),
    ...(fixtures.some(fixture => fixture.kind === 'control' && fixture.mutated) ? [module('control', modifiedDrop(subjects.stageDrop))] : []),
    dispatcher(fixtures, true),
  ].join('\n');
}

const emptyTiming = profile => ({ profile, preparationNs: 0, compileNs: 0, executionNs: 0,
  compilations: 0, originalCalls: 0, controlCalls: 0 });

async function group(work, cases, profile, subjects, code, locks) {
  const timing = emptyTiming(profile);
  const external = profile === 'stage-cargo';
  const dir = join(work, profile);
  let binary;
  let raw;
  try {
    const start = now();
    await mkdir(dir);
    raw = external ? stageProgram(subjects, cases, code) : printProgram(subjects, cases, code);
    const env = { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir, RUST_BACKTRACE: '0' };
    if (external) {
      await mkdir(join(dir, 'src'));
      await mkdir(join(dir, 'cases'));
      await Promise.all(cases.map((_, i) => mkdir(join(dir, 'cases', String(i)))));
      await writeFile(join(dir, 'src', 'main.rs'), raw);
      await writeFile(join(dir, 'Cargo.toml'), '[package]\nname = "sbs-deck-stage"\nversion = "0.0.0"\nedition = "2024"\n[dependencies]\n'
        + 'rustix = { version = "=' + rustixVersion + '", features = ["fs"] }\n');
      await writeFile(join(dir, 'Cargo.lock'), locks);
      env.CARGO_HOME = await cargoHome(dir, locks);
      env.CARGO_TARGET_DIR = join(dir, 'target');
      env.CARGO_NET_OFFLINE = 'true';
      env.CARGO_BUILD_JOBS = '1';
      env.CARGO_INCREMENTAL = '0';
      binary = join(dir, 'target', 'debug', 'sbs-deck-stage');
    } else {
      await writeFile(join(dir, 'probe.rs'), raw);
      binary = join(dir, 'probe');
    }
    timing.preparationNs = ns(start);
    const compile = now();
    timing.compilations = 1;
    const command = external ? 'cargo' : 'rustc';
    const flags = external ? ['build', '--offline', '-j', '1']
      : ['--edition=2024', '-C', 'codegen-units=1', '-C', 'overflow-checks=yes', 'probe.rs', '-o', 'probe'];
    try {
      await exec(command, flags, { cwd: dir, env, timeout: 45000, maxBuffer: 2 ** 20 });
    } finally {
      timing.compileNs = ns(compile);
    }
    const execute = now();
    let stdout;
    try {
      ({ stdout } = await exec(binary, external ? [join(dir, 'cases')] : [],
        { cwd: dir, env, timeout: 10000, maxBuffer: 2 ** 23 }));
    } finally {
      timing.executionNs = ns(execute);
    }
    const rows = stdout.trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(rows.map(row => row.id), cases.map(fixture => fixture.id));
    timing.originalCalls = cases.filter(fixture => fixture.kind === 'real').length;
    timing.controlCalls = cases.length - timing.originalCalls;
    return { rows, timing };
  } catch (error) {
    await writeFile(join(dir, 'error.log'), String(error.stack ?? error) + '\n').catch(() => {});
    return { rows: cases.map(fixture => ({ id: fixture.id, error: status(error, profile) })), timing };
  }
}

export async function runCases(work, selected, subjects, code, lock) {
  const groups = ['print-rustc', 'stage-cargo'];
  const wanted = new Map();
  const results = new Map();
  for (const profile of groups) wanted.set(profile, []);
  for (const { fixture, descriptor } of selected) {
    if (!descriptor?.runnable) {
      results.set(fixture.id, { id: fixture.id, error: descriptor?.reason ?? 'missing subject' });
    } else {
      wanted.get(fixture.unit === 'ProjectStage' ? 'stage-cargo' : 'print-rustc').push(fixture);
    }
  }
  const timings = [];
  for (const [profile, cases] of wanted) {
    if (cases.length === 0) continue;
    const result = await group(work, cases, profile, subjects, code, lock);
    for (const row of result.rows) results.set(row.id, row);
    timings.push(result.timing);
  }
  const summary = Object.fromEntries(Object.keys(emptyTiming('')).filter(key => key !== 'profile')
    .map(key => [key, timings.reduce((total, group) => total + group[key], 0)]));
  return { rows: selected.map(({ fixture }) => results.get(fixture.id)), timing: { groups: timings, ...summary } };
}
