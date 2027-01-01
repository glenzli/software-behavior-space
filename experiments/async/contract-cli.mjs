import { readFileSync } from 'node:fs';
import { examine } from './public.mjs';
import { design, check } from './contract.mjs';
import { distinguish } from '../../src/contracts/finite.mjs';

const [policy = 'latest', version, script, schedule = 'held'] = process.argv.slice(3);
const spec = design(policy);
if (!spec.ok) {
  console.log('设计未通过', spec.issues.length, '个问题。首个问题', spec.issues[0]);
} else if (!version) {
  console.log('可达状态', spec.states.length, '合法转移', spec.transitions.length);
  console.log('区分两种设计的最短操作串', distinguish(design('latest'), design('first')));
} else if (version === '--file') {
  const traces = JSON.parse(readFileSync(script, 'utf8'));
  const { acceptance, hidden, timing } = examine(traces, policy);
  console.log(
    JSON.stringify(
      {
        acceptance,
        hidden,
        timing,
        traces: traces.map((t) => ({
          script: t.script,
          schedule: t.schedule,
          verdict: check(spec, t).verdict,
        })),
      },
      null,
      2,
    ),
  );
} else {
  const { evidence } = await import('./archive.mjs');
  const { history } = await import('./replay.mjs');
  const { materialize, align } = await import('./bridge.mjs');
  const row = Array.from(history(evidence, { until: Number(version) })).at(-1);
  if (row.v.n !== Number(version)) throw Error('expected 352, 353, 493, 559 or 651');
  const traces = materialize(row.actual);
  if (script === '--export') console.log(JSON.stringify(traces));
  else if (!script) {
    const { acceptance, hidden, timing } = examine(traces, policy);
    console.log(acceptance);
    console.log('改变时序后结果不同的组合', timing.length, '通过但提前等待会失败', hidden.length);
  } else {
    const i = traces.findIndex((t) => t.script === script && t.schedule === schedule);
    if (i < 0) throw Error('no recorded script/schedule');
    const result = check(spec, traces[i]);
    const mapped = align(traces[i], row.actual.mapped[i], result);
    console.log(version, policy, script, schedule, result.verdict);
    console.table(
      result.steps.map((s, j) => ({
        动作: s.action ?? '初始',
        抽象: s.state,
        实现映射: mapped[j].state,
        预期查询: s.expected.query || '空',
        实测查询: s.actual.query || '空',
        公开差异: s.wrong.join('、') || '无',
      })),
    );
  }
}
