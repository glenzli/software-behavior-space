import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareModel } from '../../src/maintenance/ir.mjs';
import { maintainSeries } from '../../src/maintenance/maintain.mjs';
import { readMaintenance } from './registry.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));
export const runs = join(project, 'runs', 'maintenance', 'core');

export function summary({ versions, controls, ...rest }) {
  const prune = ({ certificate, ...details }) => details;
  return { ...rest, versions: versions.map(prune), controls: controls.map(prune) };
}

export async function runMaintenance(id) {
  const { validation, models } = await readMaintenance(id);
  return { id, context: '已通过适配器对原件归档的验证，公式结论只限模型作用域',
    original: validation, ...maintainSeries(models) };
}

export async function captureMaintenance(id) {
  const { adapter, models: archived } = await readMaintenance(id);
  const repo = resolve(process.env.SBS_REPO_ROOT ?? dirname(project), adapter.spec.repo);
  await mkdir(runs, { recursive: true });
  const work = await mkdtemp(join(runs, id + '-'));
  const evidence = await adapter.capture({ repo, work });
  const validation = adapter.verify(evidence);
  const models = adapter.models(evidence);
  const result = maintainSeries(models);
  const relativeWork = relative(project, work);
  await writeFile(join(work, 'captured-evidence.json'), JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
  await writeFile(join(work, 'maintenance-study.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  assert.deepEqual(models.map((model) => prepareModel(model).digest), archived.map((model) => prepareModel(model).digest),
    '新采集与归档公式或来源不同，已保留在 ' + relativeWork);
  return { id, work: relativeWork, modelsMatch: true, original: validation, ...summary(result) };
}
