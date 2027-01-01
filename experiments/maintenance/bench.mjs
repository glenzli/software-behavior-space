import { benchmarkTransition } from '../../src/maintenance/maintain.mjs';
import { readMaintenance } from './registry.mjs';

export async function benchmarkMaintenance(id) {
  const { models } = await readMaintenance(id);
  const real = models.filter(({ kind }) => kind === 'real');
  const transitions = [];
  for (let i = 1; i < real.length; i++) transitions.push(benchmarkTransition(real[i - 1], real[i]));
  return {
    id, runtime: { node: process.version, platform: process.platform, arch: process.arch },
    summary: '同一求值器成对运行。时间仅是本机增量求值开销，单列原件执行、提取与独立冷验。',
    transitions,
  };
}
