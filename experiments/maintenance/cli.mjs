import { readFileSync } from 'node:fs';
import { captureMaintenance, runMaintenance, summary } from './core.mjs';
import { listMaintenance, maintenanceIds, readMaintenance } from './registry.mjs';
import { checkCertificate } from '../../src/maintenance/maintain.mjs';

const usage = '用法 npm run sbs -- maintain list | verify [id] | explain <id> | capture <id> | bench <id> | proof [--lean] | replay <id> <certificate.json|-> | policy [check <query.json|->] | reach';
const flags = process.argv.slice(3).filter((arg) => arg !== '--json');
const json = process.argv.includes('--json');
const [command = 'list', first, second, ...remaining] = flags;
const print = (data) => console.log(JSON.stringify(data, null, 2));

function report(study) {
  console.log(study.id, study.original?.summary ?? '');
  for (const { revision, transition, claims, work } of study.versions) {
    console.log(revision.slice(0, 12), transition?.type ?? 'initial',
      '重算 冷/文件/静态/动态/整查询', work.cold.evaluated, work.file.evaluated, work.static.evaluated,
      work.dynamic.evaluated, work.blocks.evaluated,
      '动态复用', work.dynamic.reused, '新增', work.dynamic.added, '退役', work.dynamic.retired);
    for (const { id, verdict, exists, hasBad, unknown } of claims) {
      console.log(' ', id, verdict, '非空', exists, '有坏后继', hasBad, '未知', unknown);
    }
  }
  for (const { id, revision, claims } of study.controls) {
    console.log('控制', id, revision.slice(0, 12), claims.map(({ verdict }) => verdict).join(', '));
  }
}

async function action() {
  if (remaining.length) throw Error(usage);
  if (['help', '--help'].includes(command) && !first) return console.log(usage);
  if (command === 'list' && !first) {
    const state = await listMaintenance();
    if (json) print(state);
    else for (const { id, status, question } of state) console.log(id, status, question ?? '');
    return;
  }
  if (command === 'verify' && !second) {
    const checked = [];
    const configured = first ? [first] : maintenanceIds;
    for (const id of configured) {
      try {
        const study = await runMaintenance(id);
        checked.push({ ...summary(study), status: 'verified' });
      } catch (error) {
        checked.push({ id, status: 'failed', error: error.message });
        process.exitCode = 1;
      }
    }
    if (json) print(checked);
    else for (const study of checked) {
      if (study.status === 'verified') report(study);
      else console.error(study.id, study.error);
    }
    return;
  }
  if (command === 'explain' && first && !second) {
    const study = await runMaintenance(first);
    if (json) print(study);
    else report(study);
    return;
  }
  if (command === 'capture' && first && !second) {
    const result = await captureMaintenance(first);
    if (json) print(result);
    else {
      console.log(result.work, '固定版本模型与归档一致', result.modelsMatch);
      report(result);
    }
    return;
  }
  if (command === 'bench' && first && !second) {
    const { benchmarkMaintenance } = await import('./bench.mjs');
    print(await benchmarkMaintenance(first));
    return;
  }
  if (command === 'reach' && !first) {
    const { reachStudy } = await import('./reach.mjs');
    const results = reachStudy();
    if (json) print(results);
    else {
      console.log(results.scope, results.source.states, '状态', results.source.edges, '边');
      for (const label of ['removeOutsideTree', 'removeTreeWithDetour', 'closeAction', 'reopenAction']) {
        const { reaches, update } = results[label];
        console.log(label, reaches, '可达', '触及', update.touchedRows, '行，前向边', update.forwardEdges,
          '反向边', update.reverseEdges);
      }
      console.log('逐动作删除', results.actionSweep.length, '份，全部通过覆盖与有序路径证书核验');
    }
    return;
  }
  if (command === 'proof' && (!first || first === '--lean') && !second) {
    const { verifyProof } = await import('./proof.mjs');
    print(verifyProof({ lean: first === '--lean' }));
    return;
  }
  if (command === 'replay' && first && second) {
    const certificate = JSON.parse(readFileSync(second === '-' ? 0 : second, 'utf8'));
    const { models } = await readMaintenance(first);
    const model = models.find(({ id, revision, kind }) =>
      id === certificate.model?.id && revision === certificate.model.revision && kind === certificate.model.kind);
    if (!model) throw Error('证书未绑定该案例的已归档模型');
    const { replay } = checkCertificate(model, certificate);
    print({ verified: true, model: certificate.model, replay });
    return;
  }
  if (command === 'policy') {
    const { runPolicyCommand } = await import('./policy.mjs');
    const result = await runPolicyCommand(first, second);
    print(result);
    if (result.verdict === 'refused') process.exitCode = 1;
    return;
  }
  throw Error(usage);
}

try {
  await action();
} catch (error) {
  if (json) console.error(JSON.stringify({ error: error.message }));
  else console.error(error.message);
  process.exitCode = 1;
}
