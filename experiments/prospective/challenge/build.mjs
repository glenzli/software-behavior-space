import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readStudy, renderPage } from '../explorer/build.mjs';

const plan = '52606abe11fe744b43f1275a2f8df937ea3d24f394a2c9fd64c8ddef193bfc1a';
const directory = fileURLToPath(new URL('./evidence/', import.meta.url));
const target = new URL('./index.html', import.meta.url);
const selection = JSON.parse(readFileSync(new URL('./selection.json', import.meta.url), 'utf8'));
const { pair: chosen } = selection.layers.find(layer => layer.outcome === 'matched');
const data = readStudy(directory, plan);
assert.equal(data.projects.length, 1);
const [project] = data.projects;
const index = project.cases.findIndex(item => item.kind === 'real' && item.unit === chosen.unit);
assert(index >= 0, '追加计划缺少所选入口');
const [first] = project.cases.splice(index, 1);
project.cases.unshift(first);
const html = renderPage(data)
  .replace('第十四期</span>', '第十四期 · AST 追加样本</span>')
  .replace('<p>先看执行前的判断，再对照同一输入在新版上的独立运行结果。</p>',
    '<p>先按 AST 闭包变化选择一组历史，再对照封存计划和新版实际结果。此页独立于主样本。</p>');
const args = process.argv.slice(2);
assert(args.length === 0 || (args.length === 1 && args[0] === '--check'), '用法 node build.mjs [--check]');
if (args.length) assert.equal(readFileSync(target, 'utf8'), html, '追加页面与经验证据不符');
else writeFileSync(target, html);
console.log('追加页面共 ' + project.cases.length + ' 项，默认入口 ' + first.unit);
