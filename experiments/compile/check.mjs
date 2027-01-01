import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishedPlan } from './projection/archives.mjs';
import { sha256 } from './projection/controls.mjs';
import { safeRelative, verifySeal } from './verify.mjs';

const workspace = fileURLToPath(new URL('../../', import.meta.url));
const prefix = 'experiments/compile/';
const evidence = prefix + 'evidence';
const original = '52ac3bbb574ae2c927f2f096492a8be3282f752bfa2376ce0e08a78c42f6dded';
const observedRounds = {
  [original]: ['062dc339e65808b6198c88d396f75f04a6d59beefd63fb2e7cc5b30ce53b5222',
    '573d217dc48ee7a00f9be76a48a0bb6621828bb24c021b4b21671a0bbf5469b8'],
  [publishedPlan]: ['720e960405644ed4f3b19af1fbf25464d714bf864e22066f521a0a1620fbf9e1',
    '0ee40eaac4e14df7af2da842d9e892edf6eda2ea35a53cfb2ceaac0a2b5c56e9'],
};
const continuation = { plan: 'b45b6a43b5f7918659d56b2d68c7f7fef1bd23f3998d5b41aebe58f86af31599',
  evidence: 'af992fe0c12eff632f106d60c2f702d4800e293ea14871f4a49656d94c51ebc5' };
const contracts = [['views/tempo.sbs.txt', 'contracts/tempo.json'], ['views/request.sbs.txt', 'contracts/request.json']];
const privatePath = /(?:file:\/\/|\/(?:Users|home|private|tmp|Volumes)\/\S+|\b[A-Za-z]:[\\/]\S+)/g;

function document(relative) {
  return JSON.parse(readFileSync(resolve(workspace, relative), 'utf8'));
}

function localBytes(relative) {
  safeRelative(relative, '封存的本地绑定');
  const path = realpathSync(resolve(workspace, relative));
  assert(path.startsWith(realpathSync(workspace) + sep), '封存的本地绑定须留在 SBS 仓内');
  return readFileSync(path);
}

function checkBindings(directory, expected, initialAttempt) {
  const plan = document(directory + '/plan.json');
  const freeze = document(directory + '/freeze.json');
  verifySeal(plan, 'plan', expected);
  verifySeal(freeze, 'freeze', plan.freeze);
  const registration = document(prefix + 'cohort.json');
  assert.equal(registration.format, 'sbs.compile-cohort/1');
  assert.deepEqual(registration.budget, freeze.config.budget, '当前预算与登记不同');
  assert.deepEqual(registration.cases, freeze.config.cases.map(({ contractPath, contractSha256, contract, ...rest }) =>
    ({ ...rest, contract: contractPath })), '当前入口和固定提交与登记不同');
  const contracts = new Set();
  for (const item of freeze.config.cases) {
    const bytes = localBytes(prefix + item.contractPath);
    assert.equal(sha256(bytes), item.contractSha256, '当前合同字节与封存摘要不同 ' + item.contractPath);
    assert.deepEqual(JSON.parse(bytes), item.contract, '当前合同 AST 与封存内容不同 ' + item.contractPath);
    contracts.add(item.contractPath);
  }
  const bindings = Object.entries(freeze.program);
  assert(bindings.length > 0, '主程序缺少冻结文件');
  const host = prefix + 'cpp/host.mjs';
  if (initialAttempt) assert(freeze.program[host], '首次主批缺少旧 Qt/C++ 工具字节绑定');
  for (const [file, hash] of bindings) {
    const artifact = initialAttempt && file === host ? prefix + 'continuation/attempt1-host.mjs.txt' : file;
    assert.equal(sha256(localBytes(artifact)), hash, '本地程序与冻结字节不同 ' + file);
  }
  return { contracts: contracts.size, programFiles: bindings.length, archivedHost: initialAttempt };
}

function verifyCommand(file, ...args) {
  return execFileSync(process.execPath, [prefix + file, ...args], {
    cwd: workspace, encoding: 'utf8', timeout: 30000, maxBuffer: 6_000_000,
    env: { PATH: process.env.PATH ?? '/usr/bin:/bin', LANG: 'C.UTF-8' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function readMain(directory, seal) {
  const result = JSON.parse(verifyCommand('cli.mjs', 'verify', directory, '--seal', seal));
  assert.equal(result.phase, 'audit', '主批缺少真实或冷复核归档');
  assert.equal(result.plan, seal);
  assert.equal(result.cases, 16);
  assert.equal(result.revisions, 27);
  assert.deepEqual([result.first.seal, result.cold.seal], observedRounds[seal], '原件轮次或冷复验摘要偏离已归档值');
  return { plan: result.plan, cases: result.cases, revisions: result.revisions,
    first: result.first.samples, cold: result.cold.samples, agreement: result.first.comparison,
    coldAgreement: result.cold.comparison };
}

function paths(directory) {
  return ['freeze', 'plan', 'run', 'audit'].map(stage => directory + '/' + stage + '.json');
}

export function check() {
  const checks = [];
  function step(label, required, execute) {
    const missing = required.filter(path => !existsSync(resolve(workspace, path)));
    if (missing.length) {
      checks.push({ label, status: '缺失', paths: missing });
      return;
    }
    try {
      checks.push({ label, status: '通过', detail: execute() });
    } catch (error) {
      const message = ((error.stderr || error.message || '校验失败').trim().split('\n', 1)[0] || '校验失败')
        .replace(privatePath, '<work>').slice(0, 450);
      checks.push({ label, status: '失败', message });
    }
  }
  step('首次主批', paths(evidence + '/attempt1'), () => readMain(evidence + '/attempt1', original));
  step('重封主批', paths(evidence), () => readMain(evidence, publishedPlan));
  step('登记、合同与主程序字节', [...paths(evidence + '/attempt1'), ...paths(evidence), prefix + 'cohort.json',
    prefix + 'continuation/attempt1-host.mjs.txt'], () => ({
    initial: checkBindings(evidence + '/attempt1', original, true),
    current: checkBindings(evidence, publishedPlan, false),
  }));
  step('工具恢复对照', [evidence + '/runtime-recovery.json', prefix + 'recovery-compare.mjs'], () => {
    verifyCommand('recovery-compare.mjs', evidence + '/attempt1', evidence, '--check', evidence + '/runtime-recovery.json');
  });
  step('合成依赖、前提和越界更新', [prefix + 'projection/test.mjs'], () => {
    verifyCommand('projection/test.mjs');
    return { tests: 4 };
  });
  step('共同 IR 与合同观察单测', ['test/compile-core.test.mjs', prefix + 'views/test.mjs'], () => {
    verifyCommand('../../test/compile-core.test.mjs');
    verifyCommand('views/test.mjs');
    return { tests: 11 };
  });
  step('状态空间预算', [prefix + 'projection/scale.mjs', prefix + 'projection/scale.json', evidence + '/attempt1/plan.json'],
    () => JSON.parse(verifyCommand('projection/scale.mjs', '--check')));
  step('真实状态投影', [evidence + '/plan.json', evidence + '/run.json', prefix + 'projection/evidence.json'], () => {
    const result = JSON.parse(verifyCommand('projection/archives.mjs', '--check'));
    assert.equal(result.seals.plan, publishedPlan);
    return { scheduled: [result.scheduler.displayByReturn.classes, result.scheduler.combinedByReturn.classes,
      result.scheduler.synthetic.projection.classes], autosave: result.autosave.projection.classes,
    stitched: result.autosave.stitchedRequestThenClear.length };
  });
  step('草稿日志的合成八点', [prefix + 'projection/flush/evidence.json'], () =>
    JSON.parse(verifyCommand('projection/flush/check.mjs', '--check')));
  for (const [file, name] of [['python', 'Python 方向异常'], ['storybook', 'Storybook 游标和注入回调']]) {
    const base = 'projection/' + file + '-boundary';
    step(name, [prefix + base + '.json', prefix + 'projection/control-plan.json'], () =>
      JSON.parse(verifyCommand(base + '.mjs', '--check')));
  }
  step('调度交互页', [prefix + 'explorer/index.html', evidence + '/run.json'], () =>
    JSON.parse(verifyCommand('explorer/build.mjs', '--check')));
  step('交互脚本的离线 DOM 夹具', [prefix + 'explorer/test.mjs', evidence + '/run.json'], () => {
    verifyCommand('explorer/test.mjs');
    return { tests: 1, browser: false };
  });
  step('实际连续动作与计时器', [prefix + 'continuation/plan.json', prefix + 'continuation/evidence.json'], () => {
    assert(continuation.plan && continuation.evidence, '缺少独立公布的续行计划与证据摘要');
    const plan = document(prefix + 'continuation/plan.json');
    assert.equal(plan.main, publishedPlan, '续行缺少对重封主计划的绑定');
    return JSON.parse(verifyCommand('continuation/cli.mjs', 'verify', '--seal', continuation.plan,
      '--evidence-seal', continuation.evidence));
  });
  step('合同观察分析', [prefix + 'views/cli.mjs', prefix + 'views/evidence.json'], () => {
    verifyCommand('views/cli.mjs', evidence, '--seal', publishedPlan, '--check', prefix + 'views/evidence.json');
    return { cases: document(prefix + 'views/evidence.json').cases.length };
  });
  step('可读合同等价', [prefix + 'contract-text.mjs', ...contracts.flatMap(pair => pair.map(name => prefix + name))], () => {
    assert(contracts.length, '缺少原合同与可读写法的已登记对照');
    for (const [text, ast] of contracts) verifyCommand('contract-text.mjs', prefix + text, '--check', prefix + ast);
    return { contracts: contracts.length };
  });
  return { verified: checks.every(item => item.status === '通过'), checks,
    scope: '离线核对封存记录和局部观察。未观察的软件行为仍在本次范围之外。' };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  assert(args.length === 0 || (args.length === 1 && args[0] === '--json'), '用法 node experiments/compile/check.mjs [--json]');
  const result = check();
  if (args.length) console.log(JSON.stringify(result, null, 2));
  else {
    for (const row of result.checks) {
      const detail = row.paths?.join('、') ?? row.message;
      console.log(row.status + ' · ' + row.label + (detail ? ' · ' + detail : ''));
      if (row.detail?.first && row.detail?.cold) console.log('  首次 ' + JSON.stringify(row.detail.first) + ' · 冷复核 ' + JSON.stringify(row.detail.cold));
    }
    console.log(result.scope);
  }
  if (!result.verified) process.exitCode = 1;
}
