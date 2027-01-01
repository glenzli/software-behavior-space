import { access, readFile } from 'node:fs/promises';

export const maintenanceIds = Object.freeze(['paint', 'shadow', 'storybook']);

function paths(id) {
  if (!maintenanceIds.includes(id)) throw Error('未知维护案例 ' + JSON.stringify(id));
  return {
    entry: new URL('./' + id + '/adapter.mjs', import.meta.url),
    evidence: new URL('./' + id + '/evidence.json', import.meta.url),
  };
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function listMaintenance() {
  return Promise.all(maintenanceIds.map(async (id) => {
    const { entry, evidence } = paths(id);
    if (!await exists(entry)) return { id, status: 'missing-adapter' };
    const { spec } = await import(entry.href);
    return { ...spec, status: await exists(evidence) ? 'available' : 'missing-evidence' };
  }));
}

export async function readMaintenance(id) {
  const { entry, evidence: file } = paths(id);
  const adapter = await import(entry.href);
  if (adapter.spec?.id !== id || !/^[A-Za-z0-9_-]+$/.test(adapter.spec?.repo ?? '')) throw Error('适配器 ID 或仓库名无效');
  for (const method of ['capture', 'verify', 'models']) {
    if (typeof adapter[method] !== 'function') throw Error(id + ' 缺少 ' + method);
  }
  const evidence = JSON.parse(await readFile(file, 'utf8'));
  const validation = adapter.verify(evidence);
  if (typeof validation?.summary !== 'string') throw Error(id + ' 原件证据缺少验证结论');
  return { adapter, evidence, validation, models: adapter.models(evidence) };
}
