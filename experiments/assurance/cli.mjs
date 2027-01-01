import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { displayPath, planTrack, published, readContract, registration, runTrack, verifyBundle } from './engine.mjs';

const options = Object.fromEntries([
  ...['json', 'extract', 'audit', 'all', 'offline', 'help'].map(name => [name, { type: 'boolean' }]),
  ...['budget', 'contract', 'dir', 'from', 'seal', 'run-seal', 'audit-seal'].map(name => [name, { type: 'string' }]),
]);
const usage = [
  'node scripts/assure.mjs plan [history|writer] [--budget K] [--contract FILE] [--extract] [--dir DIR]',
  'node scripts/assure.mjs run <history|writer> --seal PLAN [--dir DIR] [--audit]',
  'node scripts/assure.mjs check [history|writer] [--offline] [--all] [--seal PLAN] [--run-seal RUN] [--audit-seal AUDIT]',
  'node scripts/assure.mjs report [history|writer] [--contract FILE] [--dir DIR] [--json]',
].join('\n');

function description(result) {
  return {
    track: result.plan.track, directory: displayPath(result.directory), plan: result.plan.seal,
    budget: result.plan.budget, cases: result.plan.forecast.map(({ revision, rows, preview, work }) => ({
      revision, inputs: rows.length, model: work, preview: preview.selected,
    })),
    ...(result.alreadyRecorded && { alreadyRecorded: true }),
  };
}

export async function main(args = process.argv.slice(2)) {
  const { positionals: [command, track, ...tail], values } = parseArgs({ args, allowPositionals: true, options });
  if (!command || values.help) { process.stdout.write(usage + '\n'); return; }
  assert(!tail.length && ['plan', 'run', 'check', 'report'].includes(command), usage);
  assert(track === undefined || Object.hasOwn(registration, track), usage);
  const axes = track ? [track] : Object.keys(registration);
  assert(track || !(values.dir || values.contract || values.from || values.seal || values['run-seal'] || values['audit-seal']), usage);
  assert(!values.all || command === 'check' && !track, usage);
  assert(!(values.budget || values.extract || values.from) || command === 'plan', usage);
  assert(!values.audit || command === 'run', usage);
  assert(!values.offline || (command !== 'run' && !values.extract), '离线模式不执行原件或重抽外部源码');
  assert(!values.contract || ['plan', 'report'].includes(command), usage);
  if (values.budget !== undefined) assert(/^(0|[1-9][0-9]{0,2})$/.test(values.budget), '预算须是非负整数');
  const anchors = { plan: values.seal, run: values['run-seal'], audit: values['audit-seal'] };
  const results = [];
  for (const id of axes) {
    const directory = values.dir ?? published(id);
    if (command === 'plan') {
      const source = values.from ?? published(id);
      const pinned = values.extract ? {} : (await import('./check.mjs')).anchorsFor(id, source, anchors);
      results.push(description(await planTrack(id, { budget: values.budget === undefined ? 4 : Number(values.budget),
        contractFile: values.contract, directory: values.dir, extract: values.extract, from: values.from, anchors: pinned })));
      continue;
    }
    if (command === 'run') {
      assert(track, '单次原件阶段须选择一条轨道');
      const outcome = await runTrack(id, directory, values.seal, values.audit);
      results.push({ track: id, plan: outcome.plan.seal, run: outcome.run.seal, audit: outcome.audit?.seal ?? null,
        rows: (outcome.audit?.stages ?? outcome.run.stages).map(stage => ({
          revision: stage.revision, requested: stage.requests, observed: stage.captures.filter(row => row.observed !== null).length,
        })),
      });
      continue;
    }
    if (command === 'check') {
      const { checkTrack } = await import('./check.mjs');
      results.push(checkTrack(id, directory, anchors));
    } else {
      const { report } = await import('./report.mjs');
      const { anchorsFor } = await import('./check.mjs');
      results.push(report(verifyBundle(directory, id, anchorsFor(id, directory, anchors)), values.contract ? readContract(id, values.contract) : undefined));
    }
  }
  if (values.all) {
    const { checkOlder } = await import('./check.mjs');
    results.push(...checkOlder());
  }
  process.stdout.write(JSON.stringify(track ? results[0] : results, null, values.json ? 2 : 1) + '\n');
}
