import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const controlSeal = 'a3f0c9af53c487f1660a52a31d6bb54a211d40c86c91d93877902ea3d867ea60';
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function boundedControl(plan, name) {
  const bytes = readFileSync(new URL('./control-plan.json', import.meta.url));
  assert.equal(sha256(bytes), controlSeal, '追加对照计划与预先公布的摘要不同');
  const sealed = JSON.parse(bytes);
  assert.equal(sealed.format, 'sbs.compile-isolated-controls/1');
  const spec = sealed[name];
  const item = plan.cases.find(item => item.id === spec.case);
  const at = item.revisions.find(candidate => candidate.revision === spec.revision);
  assert.deepEqual([item.file, item.entry], [spec.file, spec.entry]);
  assert(at.extraction.sources.some(source => source.file === item.file && source.sha256 === spec.sourceSha256),
    '追加对照未绑定主批的固定原件');
  return { spec, item, at };
}
