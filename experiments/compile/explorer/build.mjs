import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { publishedPlan, readArchives, schedulerData } from '../projection/archives.mjs';

const load = name => readFileSync(new URL(name, import.meta.url), 'utf8');

function replace(html, mark, value) {
  assert.equal(html.split(mark).length, 2, '页面占位须唯一 ' + mark);
  return html.replace(mark, () => value);
}

export function render(data) {
  let html = load('template.html');
  const fields = [...html.matchAll(/data-field="([A-Za-z_]+)"/g)].map(match => match[1]);
  assert.deepEqual(fields.toSorted(), data.fields.toSorted(), '页面字段与封存的数据轴不同');
  assert.equal(data.rows.length, 512);
  const encoded = JSON.stringify(data).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
  html = replace(html, '/* SBS_STYLE */', load('style.css'));
  html = replace(html, '/* SBS_APP */', load('app.js'));
  return replace(html, '/* SBS_DATA */', 'const sample=' + encoded + ';');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const checking = args[0] === '--check';
  if (checking) args.shift();
  let expected = publishedPlan;
  if (args[0] === '--seal') expected = args.splice(0, 2)[1];
  let directory;
  if (args[0] === '--from') {
    const path = args.splice(0, 2)[1];
    assert(path, '--from 需要归档目录');
    directory = new URL('./', pathToFileURL(resolve(path, 'plan.json')));
  }
  assert.equal(args.length, 0, '用法 node build.mjs [--check] [--seal <plan sha>] [--from <archive directory>]');
  const sample = schedulerData(readArchives(expected, directory));
  const page = render(sample);
  const target = new URL('./index.html', import.meta.url);
  if (checking) assert.equal(readFileSync(target, 'utf8'), page, '交互页与封存归档重建不同');
  else writeFileSync(target, page);
  console.log(JSON.stringify({ status: checking ? 'verified' : 'built', rows: sample.rows.length,
    plan: sample.plan, run: sample.run, asset: dirname(fileURLToPath(target)).split('/').at(-1) + '/index.html' }));
}
