import { access } from 'node:fs/promises';

export const transferIds = Object.freeze(['rhythm', 'wave', 'storybook', 'paint', 'shadow', 'vox']);

function files(id) {
  if (!transferIds.includes(id)) throw Error('未知跨仓实验 ' + JSON.stringify(id));
  return {
    adapter: new URL('./' + id + '/adapter.mjs', import.meta.url),
    evidence: new URL('./' + id + '/evidence.json', import.meta.url),
  };
}

async function present(file) {
  try {
    await access(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function openTransfer(id) {
  const { adapter: file, evidence } = files(id);
  if (!(await present(file))) throw Error(id + ' 缺少 adapter.mjs');
  const adapter = await import(file.href);
  if (adapter.spec?.id !== id) throw Error(id + ' 适配器的 spec.id 不匹配');
  for (const key of ['capture', 'verify', 'challenges']) {
    if (typeof adapter[key] !== 'function') throw Error(id + ' 适配器缺少 ' + key);
  }
  return { adapter, evidence };
}

export async function listTransfers() {
  const result = [];
  for (const id of transferIds) {
    const { adapter: file, evidence } = files(id);
    if (!(await present(file))) {
      result.push({ id, status: 'missing-adapter' });
      continue;
    }
    const { adapter } = await openTransfer(id);
    result.push({ ...adapter.spec, status: (await present(evidence)) ? 'available' : 'missing-evidence' });
  }
  return result;
}
