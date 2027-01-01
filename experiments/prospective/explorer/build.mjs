import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyBundle } from '../../../src/prospective/records.mjs';

const location = name => new URL(name, import.meta.url);
const local = name => readFileSync(location(name), 'utf8');

function byId(entries) {
  return new Map(entries.map(entry => [entry.id, entry]));
}

function rowValue(row) {
  if (!row) return null;
  if (Object.hasOwn(row, 'value')) return { value: row.value };
  return { error: row.error };
}

export function studyData(bundle, expectedSeal) {
  assert.match(expectedSeal, /^[a-f0-9]{64}$/, '需要另行发布的计划摘要');
  const { frozen, plan, run, audit } = bundle;
  assert(frozen && plan && run && audit, '查看器需要完整的四件套');
  const verified = verifyBundle(bundle, expectedSeal);
  assert.equal(verified.stage, 'audit');
  const checked = byId(verified.result.pairs);
  const decisions = byId(plan.decisions.pairs);
  const selections = byId(run.batches);
  const full = byId(audit.batches);
  const dependencies = new Map();
  for (const row of verified.result.dependencies.update) {
    if (!dependencies.has(row.pair)) dependencies.set(row.pair, new Map());
    dependencies.get(row.pair).set(row.id, row);
  }
  const projects = plan.pairs.map(entry => {
    const { pair } = entry;
    const result = checked.get(pair.id);
    const before = byId(entry.old.result.rows);
    const incremental = byId(selections.get(pair.id).target.result.rows);
    const auditRows = byId(full.get(pair.id).target.result.rows);
    const prior = byId(decisions.get(pair.id).decisions);
    const audited = byId(result.rows);
    return {
      id: pair.id, repo: pair.repo, adapter: pair.adapter, scope: pair.scope,
      revisions: { before: pair.base, after: pair.target },
      real: result.real, controls: result.controls,
      discovery: result.discovery,
      cases: entry.static.cases.map(item => {
        const decision = prior.get(item.id);
        const review = audited.get(item.id);
        const old = rowValue(before.get(item.id));
        const chosen = rowValue(incremental.get(item.id));
        assert(decision && review && dependencies.get(pair.id)?.has(item.id));
        return {
          id: item.id, kind: item.kind, unit: item.unit, input: item.input,
          decision, review, before: item.before, after: item.after,
          old, selected: decision.action === 'reuse' ? old : chosen,
          actual: rowValue(auditRows.get(item.id)),
          dependency: dependencies.get(pair.id).get(item.id),
        };
      }),
    };
  });
  return { schema: 1, plan: verified.plan, run: verified.run, audit: verified.audit, projects };
}

export function readStudy(directory, expectedSeal) {
  function read(name) {
    return JSON.parse(readFileSync(path.join(directory, name + '.json'), 'utf8'));
  }
  return studyData({ frozen: read('freeze'), plan: read('plan'), run: read('run'), audit: read('audit') }, expectedSeal);
}

export function isolatedJson(value) {
  const escapes = { '<': '\\u003c', '>': '\\u003e', '&': '\\u0026', '\u2028': '\\u2028', '\u2029': '\\u2029' };
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, character => escapes[character]);
}

function replaceOnce(original, token, text) {
  assert(original.split(token).length === 2, '模板插槽不唯一 ' + token);
  return original.replace(token, () => text);
}

export function renderPage(data) {
  const encoded = isolatedJson(data);
  assert.deepEqual(JSON.parse(encoded), data);
  const withStyle = replaceOnce(local('template.html'), '/* PROSPECTIVE STYLE */', local('style.css'));
  const withApp = replaceOnce(withStyle, '/* PROSPECTIVE APP */', local('app.js'));
  return replaceOnce(withApp, 'PROSPECTIVE_DATA', encoded);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [directory, expectedSeal, flag] = process.argv.slice(2);
  assert(directory && expectedSeal && process.argv.length <= 5 && (!flag || flag === '--check'),
    '用法 node build.mjs <四件套目录> <独立发布的计划摘要> [--check]');
  const data = readStudy(path.resolve(directory), expectedSeal);
  const html = renderPage(data);
  if (flag) assert.equal(local('index.html'), html, '展示页和已验封存记录不一致');
  else writeFileSync(location('index.html'), html);
  console.log('离线查看器 ' + data.projects.length + ' 个项目，'
    + data.projects.reduce((total, project) => total + project.cases.length, 0) + ' 个记录');
}
