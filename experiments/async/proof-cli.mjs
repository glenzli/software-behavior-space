import { readFileSync } from 'node:fs';
import { proofs } from './proofs.mjs';
import { explain } from './logic.mjs';
const [policy, file, offset = '0'] = process.argv.slice(3);
if (policy && !file) throw Error('expected prove [policy file.json [index]]');
if (file) {
  const record = JSON.parse(readFileSync(file, 'utf8'))[Number(offset)];
  if (!record) throw Error('unknown record');
  console.log(JSON.stringify(explain(policy, record.script, record.samples), null, 2));
} else {
  const p = proofs();
  for (const t of [p.clash, p.weaker, p.restored]) {
    console.log(t.policy, t.script, t.diagnosis, t.observed.kind);
    if (t.observed.kind === 'sat') console.log('可行路径', t.observed.witness);
    else {
      console.log('不可再删的冲突条件', t.observed.core);
      console.log('逐步剩余的状态集合', t.observed.reachable);
    }
  }
  for (const [n, { certificate: c }] of Object.entries(p.versions)) {
    console.log(n, c.kind, c.script ?? c.pairs.length, c.schedule ?? c.tests);
  }
}
