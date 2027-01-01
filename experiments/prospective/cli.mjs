import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { archive, archiveDirectory, freeze, readConfig, stagePlan, stageTarget, verifyDirectory } from './core.mjs';
import { checkSeal } from '../../src/prospective/plan.mjs';
import { project } from './registry.mjs';

const usage = '用法 npm run sbs -- prospective list | freeze [--budget N] | plan --freeze <file> | run <dir> --seal <sha> | audit <dir> --seal <sha> | verify [dir] [--seal <sha>] | archive <dir> --seal <sha> | all --freeze <file> [--no-audit] | proof [--lean]';
const [command = 'list', ...tokens] = process.argv.slice(3);
const options = {};
const positionals = [];
const booleans = ['json', 'no-audit', 'lean', 'supplement'];
const strings = ['freeze', 'seal', 'repo', 'base', 'target', 'adapter', 'scope', 'budget', 'contract'];
for (const [index, token] of tokens.entries()) {
  if (index && strings.includes(tokens[index - 1].slice(2)) && tokens[index - 1].startsWith('--')) continue;
  if (!token.startsWith('--')) {
    positionals.push(token);
    continue;
  }
  const name = token.slice(2);
  assert(!Object.hasOwn(options, name), '参数不能重复 ' + token);
  assert(booleans.includes(name) || strings.includes(name), '未知参数 ' + token);
  if (booleans.includes(name)) options[name] = true;
  else {
    assert(tokens[index + 1] && !tokens[index + 1].startsWith('--'), '参数缺少值 ' + token);
    options[name] = tokens[index + 1];
  }
}
if (options.budget !== undefined) {
  assert(/^\d+$/.test(options.budget), '预算须为非负整数');
  options.budget = Number(options.budget);
}

function permitted(names, positionalCount) {
  assert(positionals.length === positionalCount
    && Object.keys(options).every((name) => name === 'json' || names.includes(name)), usage);
}

function checkSeed() {
  assert(options.freeze, '需要独立冻结文件 --freeze');
  const frozen = JSON.parse(readFileSync(options.freeze, 'utf8'));
  checkSeal(frozen, 'freeze', options.seal);
  if (options.budget !== undefined) assert.equal(options.budget, frozen.config.budget, '新预算需要新冻结');
}

function isolated(phase, args) {
  const output = execFileSync(process.execPath, ['scripts/sbs.mjs', 'prospective', phase, ...args, '--json'], {
    cwd: project, encoding: 'utf8', timeout: 180_000, maxBuffer: 10_485_760,
  });
  return JSON.parse(output);
}

async function execute() {
  switch (command) {
    case 'help':
    case '--help': return { usage,
      custom: 'prospective freeze --repo <name> --adapter <typescript|deck> --base <sha> --target <sha> --scope <dir> [--budget N] [--contract <file>]',
      repoRoot: '自定义目录解析可用 SBS_REPO_ROOT，证据只保存仓名' };
    case 'list':
      permitted([], 0);
      return readConfig();
    case 'freeze':
      permitted(['budget', 'repo', 'base', 'target', 'adapter', 'scope', 'contract'], 0);
      return freeze(options);
    case 'plan':
      permitted(['freeze', 'seal', 'budget'], 0);
      checkSeed();
      return stagePlan(resolve(options.freeze));
    case 'run':
    case 'audit':
      permitted(['seal'], 1);
      return stageTarget(resolve(positionals[0]), options.seal, command === 'audit');
    case 'verify':
      assert(positionals.length <= 1, usage);
      permitted(['seal'], positionals.length);
      return verifyDirectory(positionals.length ? resolve(positionals[0]) : archiveDirectory, options.seal);
    case 'archive':
      permitted(['seal', 'supplement'], 1);
      return archive(resolve(positionals[0]), options.seal, { supplement: options.supplement });
    case 'all': {
      const custom = ['budget', 'repo', 'base', 'target', 'adapter', 'scope', 'contract'];
      permitted(['freeze', 'seal', 'no-audit', ...custom], 0);
      if (!options.freeze) {
        assert(!options.seal && options.repo, '自动入口需要明确的自定义源码对或 --freeze');
        const args = custom.filter((name) => options[name] !== undefined)
          .flatMap((name) => ['--' + name, String(options[name])]);
        options.freeze = isolated('freeze', args).seed;
      } else {
        assert(custom.every((name) => name === 'budget' || options[name] === undefined),
          '对冻结案例运行时不能覆盖源码对、作用域或契约');
      }
      checkSeed();
      const plan = isolated('plan', ['--freeze', options.freeze, ...(options.seal ? ['--seal', options.seal] : [])]);
      const args = [plan.directory, '--seal', plan.plan];
      const run = isolated('run', args);
      const audit = options['no-audit'] ? null : isolated('audit', args);
      return { plan, run, audit, verify: isolated('verify', args) };
    }
    case 'proof': {
      permitted(['lean'], 0);
      const { verifyProof } = await import('./proof.mjs');
      return verifyProof({ lean: options.lean });
    }
    default: throw Error(usage);
  }
}

try {
  console.log(JSON.stringify(await execute(), null, 2));
} catch (error) {
  console.error(options.json ? JSON.stringify({ error: error.message }) : error.message);
  process.exitCode = 1;
}
