import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifySeal } from '../verify.mjs';
import { analyzeProjection } from './analyze.mjs';
import { recordSummary } from './records.mjs';

const oldPlan = '52ac3bbb574ae2c927f2f096492a8be3282f752bfa2376ce0e08a78c42f6dded';
const plan = JSON.parse(readFileSync(new URL('../evidence/attempt1/plan.json', import.meta.url), 'utf8'));
verifySeal(plan, 'plan', oldPlan);
const root = plan.cases.find(item => item.id === 'shadow_scope');
const { extraction, revision } = root.revisions.at(-1);
assert(extraction.ok && extraction.analysis.closed && !extraction.analysis.externalEffects.length && !extraction.analysis.unresolved.length);
const diagnostics = Array.from({ length: 40 }, (_, index) => ({ name: 'diagnostic_' + index, type: 'bool' }));
const state = [...extraction.ir.state, ...diagnostics];
const ir = { ...extraction.ir, state };
const actions = [{ id: 'display_with_synthetic_diagnostics', closed: extraction.analysis.closed, ir }];
const compact = analyzeProjection({ actions, observe: [], budget: 4096 });
const all = analyzeProjection({ actions, observe: state.map(({ name }) => name), budget: 4096 });
assert.equal(compact.status, 'computed');
assert.equal(compact.counts.theoreticalStates, String(2n ** 49n));
assert.equal(compact.counts.reducedStates, '128');
assert.equal(compact.classes, 2);
assert(diagnostics.every(({ name }) => compact.dropped.includes(name)));
assert.equal(all.status, 'unknown');
assert.equal(all.reason, 'reduced-domain-exceeds-budget');
assert(!Object.hasOwn(all.timing, 'finiteMs'), '全保留路径不得枚举');
const summary = { kind: 'shadow-with-synthetic-unused-fields', plan: plan.seal, revision,
  added: diagnostics.length, budget: 4096, reduced: { counts: compact.counts, timing: compact.timing, classes: compact.classes },
  all: { status: all.status, reason: all.reason, counts: all.counts, timing: all.timing } };
const args = process.argv.slice(2);
assert(args.length === 0 || (args.length === 1 && ['--record', '--check'].includes(args[0])));
recordSummary(new URL('./scale.json', import.meta.url), summary, args[0]?.slice(2));
console.log(JSON.stringify(summary));
