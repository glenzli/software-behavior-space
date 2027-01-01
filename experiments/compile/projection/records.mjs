import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { portable } from '../verify.mjs';

function measured(value) {
  if (!value || typeof value !== 'object') return;
  for (const [name, child] of Object.entries(value)) {
    if (name === 'timing') {
      assert(child && Object.values(child).every(value => Number.isFinite(value) && value >= 0), '计时记录无效');
    } else measured(child);
  }
}

export function recordSummary(file, summary, mode) {
  portable(summary);
  measured(summary);
  if (mode === 'record') writeFileSync(file, JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
  if (mode === 'check') {
    const saved = portable(JSON.parse(readFileSync(file, 'utf8')));
    measured(saved);
    const withoutTime = value => JSON.parse(JSON.stringify(value, (name, child) => name === 'timing' ? undefined : child));
    assert.deepEqual(withoutTime(summary), withoutTime(saved), '归档与重新求出的稳定投影不同');
  }
}
