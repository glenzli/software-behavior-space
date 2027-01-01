import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { checkPortable, verifyBundle } from '../../src/prospective/records.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { codeIdentity } from './registry.mjs';
import { measure } from './measure.mjs';
import { verifyProof } from './proof.mjs';
import { renderPage, studyData } from './explorer/build.mjs';
import { verify as verifyRefinement } from './refinement/verify.mjs';
import { buildActual } from './separation/actual.mjs';

const workspace = new URL('../../', import.meta.url);
const workPath = fileURLToPath(workspace);
const prefix = 'experiments/prospective/';
const exec = promisify(execFile);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const hash64 = /^[a-f0-9]{64}$/;
const sha40 = /^[a-f0-9]{40}$/;
const stages = ['freeze', 'plan', 'run', 'audit'];
const frontierPlanAnchor = '762946dfde41c12ff2857a52040f9b898363871da32439084af10e88209a0f54';
const challengeUnit = 'app/src/utils/fonts.ts#getFontFamilyStack';
const boundary = '通过表示封存记录完整且可离线复算，软件全行为和未观察项目仍在验收范围之外。';

// Published independently of the plan.json files being verified. Sources:
// report.md's main and history sections, and the pinned anchors in archive/measure tests.
export const archives = Object.freeze([
  { id: '主试验', directory: 'evidence', planSeal: 'df043660434e4e691659a0b297461d56c07d4b363a10b7857e80fa2ec31ebe24' },
  { id: '小预算补充', directory: 'supplement', planSeal: 'd8e360ef9a9a496cc984c4837f0bb44070b029a497eed82ff167039a925c0017' },
  { id: '历史挑战', directory: 'challenge/evidence', planSeal: '52606abe11fe744b43f1275a2f8df937ea3d24f394a2c9fd64c8ddef193bfc1a' },
].map(spec => Object.freeze(spec)));

const missing = paths => Object.assign(Error('缺少 ' + paths.join('、')), { code: 'ARCHIVE_MISSING', paths });
const leaks = /(?:^|[\s"'`])(?:[A-Za-z]:[\\/]|\\\\[A-Za-z0-9._-]+\\[A-Za-z0-9$]|\/(?:Volumes|mnt|root)\/)/;

function inside(root, path) {
  const rel = relative(root, path);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
}

async function localPath(name, root = workspace) {
  const rootReal = await realpath(fileURLToPath(root));
  const url = new URL(name, root);
  if (url.protocol !== 'file:' || !inside(fileURLToPath(root), fileURLToPath(url))) {
    throw Error('引用超出工作区：' + name);
  }
  try {
    const path = await realpath(fileURLToPath(url));
    assert(inside(rootReal, path), '引用指向工作区外部');
    return path;
  } catch (error) {
    if (error.code === 'ENOENT') throw missing([name]);
    throw error;
  }
}

async function raw(name, root = workspace) {
  return readFile(await localPath(name, root), 'utf8');
}

export function validatePortable(value, label = '归档') {
  checkPortable(value);
  const visit = item => {
    if (typeof item === 'string') assert(!leaks.test(item), label + ' 含敏感绝对路径形状');
    else if (item && typeof item === 'object') {
      for (const [key, value] of Object.entries(item)) {
        assert(!leaks.test(key), label + ' 的键含敏感绝对路径形状');
        visit(value);
      }
    }
  };
  visit(value);
  return value;
}

async function loadJson(name, root = workspace) {
  let value;
  try {
    value = JSON.parse(await raw(name, root));
  } catch (error) {
    if (error instanceof SyntaxError) throw Error(name + ' 不是有效 JSON');
    throw error;
  }
  return validatePortable(value, name);
}

export async function verifyArchiveAt(root, planSeal, folder = '') {
  assert.match(planSeal, hash64, '需要独立发布的计划锚点');
  const docs = {};
  const absent = [];
  for (const phase of stages) {
    const path = folder + phase + '.json';
    try {
      docs[phase === 'freeze' ? 'frozen' : phase] = await loadJson(path, root);
    } catch (error) {
      if (error.code !== 'ARCHIVE_MISSING') throw error;
      absent.push(path);
    }
  }
  if (absent.length > 0) throw missing(absent);
  const verified = verifyBundle(docs, planSeal);
  assert.equal(verified.stage, 'audit', '四个阶段都须完整');
  return { ...docs, verified };
}

function summarizeTrack(track, rows) {
  const unresolved = rows.filter(row => row.unknowns.length || row.comparison === 'unavailable').length;
  return { inputs: track.inputs, targetObserved: track.targetObserved, comparable: track.comparable,
    changed: track.changed, selected: track.selected, reused: track.carried, deferred: track.deferred,
    unavailable: track.unavailableComparisons, unresolved };
}

function summarizeBundle(bundle, id) {
  const { plan, verified: { result } } = bundle;
  return {
    id, plan: plan.seal,
    real: result.pairs.reduce((n, row) => n + row.real.inputs, 0),
    controls: result.pairs.reduce((n, row) => n + row.controls.inputs, 0),
    pending: result.dependencies.update.filter(row => row.verdict === 'pending-reverification').length,
    revoked: result.dependencies.update.filter(row => row.verdict === 'revoked').length,
    incomplete: result.incomplete,
    pairs: result.pairs.map(({ id: pair, rows, real, controls, discovery }) => ({
      pair, real: summarizeTrack(real, rows.filter(row => row.kind === 'real')),
      controls: summarizeTrack(controls, rows.filter(row => row.kind === 'control')),
      discovery,
    })),
  };
}

async function checkIdentity(bundle) {
  const { frozen } = bundle;
  // codeIdentity only hashes SBS files. It does not resolve configured repositories.
  const current = await codeIdentity(frozen.config);
  assert.deepEqual(current, frozen.identity, '当前项目代码指纹与冻结身份不同');
  const protocol = await raw(prefix + 'protocol.md');
  assert.equal(frozen.identity.protocol, digest(protocol), '协议 SHA-256 与冻结记录不同');
  return { interpreter: current.interpreter, protocol: current.protocol };
}

async function mainCohort(bundle) {
  const { config } = bundle.frozen;
  const registration = prefix + 'cohort.json';
  const cohort = await loadJson(registration);
  assert.equal(config.selectedBy, 'registered-cohort');
  assert.equal(config.cohortSha256, digest(await raw(registration)), '主样本登记的 SHA-256 不同');
  assert.deepEqual(config.pairs, cohort.pairs, '主样本版本对偏离登记');
  assert.deepEqual(config.contract, cohort.contract, '主样本观察契约偏离登记');
  return { pairs: cohort.pairs.length, budget: config.budget };
}

async function checkDashboard(bundle) {
  const data = studyData(bundle, archives[0].planSeal);
  assert.equal(renderPage(data), await raw(prefix + 'explorer/index.html'), '看板字节与归档重建不同');
  return { projects: data.projects.length, records: data.projects.reduce((total, pair) => total + pair.cases.length, 0) };
}

async function checkChallengeDashboard(bundle) {
  const data = studyData(bundle, archives[2].planSeal);
  assert.equal(data.projects.length, 1);
  const [project] = data.projects;
  const index = project.cases.findIndex(item => item.kind === 'real' && item.unit === challengeUnit);
  assert(index >= 0, '追加查看器缺少命中的入口');
  const [first] = project.cases.splice(index, 1);
  project.cases.unshift(first);
  const html = renderPage(data)
    .replace('第十四期</span>', '第十四期 · AST 追加样本</span>')
    .replace('<p>先看执行前的判断，再对照同一输入在新版上的独立运行结果。</p>',
      '<p>先按 AST 闭包变化选择一组历史，再对照封存计划和新版实际结果。此页独立于主样本。</p>');
  assert.equal(html, await raw(prefix + 'challenge/index.html'), '追加查看器与归档重建不同');
  return { records: project.cases.length, initialUnit: first.unit };
}

async function checkMeasurement() {
  const { warm, ...saved } = await loadJson(prefix + 'measurements.json');
  assert.deepEqual(await measure(), saved, '计量记录与归档复算不同');
  assert.equal(warm.warmups, 6);
  assert.equal(warm.samplesNs.length, 21);
  assert(warm.samplesNs.every(n => Number.isSafeInteger(n) && n >= 0), '重判样本耗时无效');
  const ordered = warm.samplesNs.toSorted((a, b) => a - b);
  assert.deepEqual(warm.quartilesNs, { q1: ordered[5], median: ordered[10], q3: ordered[15] }, '重判样本四分位数不同');
  return { samples: ordered.length, medianNs: ordered[10] };
}

async function checkRecordedProof(path, invocation, file, sha256, claims) {
  const { invocation: toolchain, file: name, sha256: recordedHash, claims: registration } = await loadJson(path);
  assert.deepEqual({ toolchain, name, recordedHash, registration },
    { toolchain: invocation, name: file, recordedHash: sha256, registration: claims }, path + ' 的 Lean 登记不同');
  const directory = path.slice(0, path.lastIndexOf('/') + 1);
  const source = await raw(directory + file);
  assert.equal(digest(source), sha256, '追加 Lean 源码指纹不同');
  assert.doesNotMatch(source, /\b(sorry|admit|axiom|unsafe|native_decide)\b/);
  assert.deepEqual([...source.matchAll(/^#print axioms ([\w.]+)$/gm)].map(row => row[1]), Object.keys(claims),
    '追加 Lean 声明清单不同');
  return Object.keys(claims).length;
}

async function checkProofs() {
  const primary = verifyProof({ lean: false });
  assert.equal(primary.liveLean, false);
  const guard = await checkRecordedProof(prefix + 'guard-proof.json', primary.invocation, 'GuardMove.lean',
    'dce9615e0460e65984e8cd0d531771a6cbee475551e6b1a3854cb993131ca15f', {
      'SBS.Prospective.GuardMove.move_pure_guard': [],
      'SBS.Prospective.GuardMove.move_guard_across_middle': ['propext'],
      'SBS.Prospective.GuardMove.logging_before_reject_is_observable': [],
    });
  const frontier = await checkRecordedProof(prefix + 'frontier/proof.json', primary.invocation, 'Guards.lean',
    'e47dfeddbe9c01beea9fc5cc6ee2442b1615882c2da74128f32c461f7c1b4a2d', {
      'SBS.Prospective.Frontier.insertion_nonmatch': ['propext'],
      'SBS.Prospective.Frontier.matching_guard_can_change': [],
    });
  return { primary: Object.keys(primary.claims).length, guard, frontier, liveLean: false };
}

async function checkChallenge(bundle) {
  const { seal, ...selector } = await loadJson(prefix + 'challenge/selector-freeze.json');
  assert.equal(seal, '08b7f0ee75d41b862756fc568493db38d4f23c34290b89b5a3ba2215573f9905');
  assert.equal(seal, jsonDigest(selector), '历史选择器封印不同');
  assert.equal(selector.format, 'sbs.prospective-history-freeze/1');
  const frontendFile = prefix + 'typescript/freeze.json';
  const sources = {
    selector: prefix + 'challenge/select.mjs',
    registration: prefix + 'challenge/registration.json',
    frontend: frontendFile,
    canonicalDigest: 'src/transfer/challenge.mjs',
  };
  const identity = {};
  for (const [name, file] of Object.entries(sources)) identity[name] = digest(await raw(file));
  assert.deepEqual(selector.identity, identity, '历史选择器的现有代码指纹不同');
  const frontend = await loadJson(frontendFile);
  for (const [file, expected] of Object.entries(frontend.files)) {
    assert.equal(digest(await raw(prefix + 'typescript/' + file)), expected, 'TypeScript 前端冻结文件不同');
  }

  const { selection, ...record } = await loadJson(prefix + 'challenge/selection.json');
  assert.equal(selection, 'a045935b5f471194b8761e920ea92937bc36c43ef92c79ce5e015d35c1ef0dd2');
  assert.equal(selection, jsonDigest(record), '历史选择记录封印不同');
  assert.equal(record.format, 'sbs.prospective-history-selection/1');
  assert.equal(record.freeze, seal);
  const config = await loadJson(sources.registration);
  assert.equal(record.layers.length, config.layers.length);
  for (const [index, layer] of record.layers.entries()) {
    const declared = config.layers[index];
    const { counts, edgeLog, compared } = layer;
    assert.deepEqual([layer.layer, layer.repo, layer.scope, layer.anchor],
      [declared.id, declared.repo, declared.scope, declared.anchor], '挑战分层偏离登记');
    assert.equal(counts.edges, edgeLog.length);
    assert.equal(counts.fileCandidates, compared.length);
    assert(counts.edges <= declared.maximumEdges && counts.fileCandidates <= config.limits.filePairsPerRepository
      && Number.isSafeInteger(counts.sourceBytes) && counts.sourceBytes >= 0
      && counts.sourceBytes <= config.limits.sourceBytesPerRepository, '挑战计量超出登记搜索边界');
  }

  const witness = await loadJson(prefix + 'challenge/plan-witness.json');
  const matched = record.layers.filter(layer => layer.outcome === 'matched');
  assert.equal(matched.length, 1);
  const [chosen] = matched;
  const { pair } = chosen;
  assert.equal(pair.unit, challengeUnit);
  assert.equal(witness.selection, selection);
  assert.equal(witness.layer, chosen.layer);
  assert.deepEqual(witness.match, pair, '历史配对见证与封存选择不同');
  assert.equal(witness.plan.plan, archives[2].planSeal);
  assert.equal(witness.plan.freeze, bundle.frozen.seal);
  assert.equal(witness.freeze.seal, bundle.frozen.seal);
  assert.equal(witness.freeze.noRepositoryRead, true);
  assert.equal(witness.freeze.protocol, bundle.frozen.identity.protocol);
  const registered = bundle.frozen.config.pairs;
  assert.equal(registered.length, 1);
  assert.deepEqual([registered[0].repo, registered[0].scope, registered[0].base, registered[0].target],
    [chosen.repo, chosen.scope, pair.base, pair.target], '历史选择与挑战版对不一致');
  assert([pair.base, pair.target].every(sha => sha40.test(sha)));
  assert.deepEqual(chosen.compared.at(-1).match, { unit: pair.unit, before: pair.before, after: pair.after },
    '历史选择不是最后一条匹配记录');

  const { verified } = bundle;
  const recordedSummary = await loadJson(prefix + 'challenge/evidence/verification-summary.json');
  const result = verified.result.pairs.map(({ id, real, controls, costs }) => ({ id, real, controls, costs }));
  const { reuseRefuted, incomplete } = verified.result;
  assert.deepEqual(recordedSummary, { plan: verified.plan, run: verified.run, audit: verified.audit,
    stage: verified.stage, result, reuseRefuted, incomplete }, '挑战摘要与已验审计不同');
  return { layers: record.layers.length, matched: chosen.layer, unit: pair.unit, siblingReads: false };
}

function observedString(row) {
  assert.equal(row?.value?.return?.kind, 'string', '封存缺少字符串观察');
  assert.equal(typeof row.value.return.value, 'string');
  assert.deepEqual(row.value.effects, [], '字符串对照只覆盖空效果投影');
  return row.value.return.value;
}

async function checkIndependentChallenge(bundle) {
  const recorded = await loadJson(prefix + 'challenge/independent.json');
  const [entry] = bundle.plan.pairs;
  const inputs = entry.static.cases.filter(row => row.kind === 'real' && row.unit === challengeUnit);
  assert.equal(inputs.length, 12);
  const source = recorded.fullModules;
  for (const [side, module] of Object.entries(source)) {
    assert(['before', 'after'].includes(side));
    assert.match(module.outputSha256, hash64);
    let previous = 0;
    for (const init of module.entries) {
      assert(Number.isSafeInteger(init.line) && init.line >= previous && init.line > 0, '顶层初始化来源行无效');
      previous = init.line;
      if (init.kind === 'type-only import') assert.deepEqual(Object.keys(init).sort(), ['kind', 'line']);
      else {
        assert(['literal', 'function creation', 'native Set of literal strings'].includes(init.kind));
        assert.match(init.binding, /^[A-Za-z_$][\w$]*$/);
      }
    }
  }
  const byId = rows => new Map(rows.map(row => [row.id, row]));
  const baseline = byId(entry.old.result.rows);
  const selected = byId(bundle.run.batches[0].target.result.rows);
  const full = byId(bundle.audit.batches[0].target.result.rows);
  const decisions = byId(bundle.plan.decisions.pairs[0].decisions);
  const checks = inputs.map(({ id, input, before, after }) => {
    assert.deepEqual([source.before.sha256, source.before.entryLine], [before.source, before.line], '两个旧版源锚不同');
    assert.deepEqual([source.after.sha256, source.after.entryLine], [after.source, after.line], '两个新版源锚不同');
    const old = observedString(baseline.get(id));
    const now = observedString(full.get(id));
    const { action } = decisions.get(id);
    const targetSelected = selected.has(id);
    if (action === 'reuse') {
      assert.equal(targetSelected, false);
      assert.equal(old, now, '沿用项在全量审计中不同');
    } else {
      assert.equal(action, 'evaluate');
      assert.equal(now, observedString(selected.get(id)), '选跑与全量字符串不同');
    }
    return { id, input, action, before: old, after: now, same: old === now, targetSelected, matchesOriginalAudit: true };
  });
  const ran = checks.filter(row => row.targetSelected).length;
  const counts = { inputs: checks.length, originalInvocations: checks.length * 2,
    selected: ran, reused: checks.length - ran, changed: checks.filter(row => !row.same).length };
  assert.deepEqual(recorded, { schema: 1, plan: archives[2].planSeal, audit: bundle.verified.audit,
    compiler: { version: '6.0.3', sha256: '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39' },
    unit: challengeUnit, revisions: { before: entry.pair.base, after: entry.pair.target },
    fullModules: source, counts, checks }, '完整模块录制与封存逐项不符');
  return counts;
}

async function checkRefinement() {
  const result = verifyRefinement(await loadJson(prefix + 'refinement/evidence.json'));
  return { local: result.localCasesCompared, cross: result.crossCasesCompared, differences: result.localDivergences.length };
}

async function checkSeparation() {
  const saved = await loadJson(prefix + 'separation/actual.json');
  assert.deepEqual(await buildActual(), saved, '区分样本与封存原件记录不同');
  return { samples: Object.keys(saved.samples).length,
    indistinguishable: Object.values(saved.samples).filter(row => row.fixed.status === 'indistinguishable').length };
}

const relatedDocs = [
  'README.md', 'SKELETON.md', 'docs/research.md', 'docs/prospective.md',
  prefix + 'protocol.md', prefix + 'report.md', prefix + 'deck/notes.md', prefix + 'typescript/notes.md',
  prefix + 'challenge/notes.md',
  prefix + 'refinement/notes.md', prefix + 'separation/notes.md',
];

export function localLinks(markdown) {
  const outsideCode = markdown.replace(/(?:^|\n)(?:\x60{3,}|~{3,})[^\n]*\n[\s\S]*?\n(?:\x60{3,}|~{3,})(?=\n|$)/g, '');
  const paths = new Set();
  for (const [, reference] of outsideCode.matchAll(/\[[^\]\n]*\]\((<[^>\n]+>|[^\s)]+)(?:[ \t]+"[^"\n]*")?\)/g)) {
    const link = reference.replace(/^<|>$/g, '');
    if (/^(?:https?:|mailto:|#)/i.test(link)) continue;
    const target = link.split(/[?#]/, 1)[0];
    if (target) paths.add(decodeURIComponent(target));
  }
  return Array.from(paths);
}

async function checkLinks() {
  const broken = [];
  const documents = [...relatedDocs];
  for (const note of ['frontier/notes.md', 'frontier/README.md']) {
    try {
      await localPath(prefix + note);
      documents.push(prefix + note);
    } catch (error) {
      if (error.code !== 'ARCHIVE_MISSING') throw error;
    }
  }
  let count = 0;
  for (const name of documents) {
    const source = await raw(name);
    if (/file:\/\/|\/(?:Users|home|private|Volumes)\//.test(source)) {
      throw Error(name + ' 含敏感绝对路径形状');
    }
    for (const target of localLinks(source)) {
      count++;
      try {
        const url = new URL(target, new URL(name, workspace));
        assert.equal(url.protocol, 'file:');
        const folder = relative(workPath, fileURLToPath(url)).split(sep).join('/');
        await stat(await localPath(folder));
      } catch {
        broken.push(name + ' → ' + target);
      }
    }
  }
  assert.deepEqual(broken, [], '存在断开或越出工作区的链接：' + broken.join('、'));
  return { documents: documents.length, links: count };
}

async function checkFrontier() {
  const base = prefix + 'frontier/';
  const required = ['cli.mjs', 'plan.json', 'evidence.json'];
  const absent = [];
  for (const file of required) {
    try {
      await localPath(base + file);
    } catch (error) {
      if (error.code !== 'ARCHIVE_MISSING') throw error;
      absent.push(base + file);
    }
  }
  if (absent.length > 0) throw missing(absent);
  assert.match(frontierPlanAnchor, hash64);
  const plan = await loadJson(base + 'plan.json');
  assert.equal(plan.seal, frontierPlanAnchor, 'Frontier 计划与独立公布的锚点不同');
  const evidence = await loadJson(base + 'evidence.json');
  const { stdout } = await exec(process.execPath, [base + 'cli.mjs', '--check'],
    { cwd: workPath, timeout: 15000, encoding: 'utf8', maxBuffer: 500000 });
  const result = validatePortable(JSON.parse(stdout), 'frontier --check');
  assert.equal(result.status, 'verified');
  assert.equal(result.plan, frontierPlanAnchor, 'Frontier 复验结果未绑定独立计划');
  assert.match(result.evidence, hash64);
  assert.equal(result.evidence, evidence.seal, 'Frontier 复验结果未绑定证据');
  assert.deepEqual(result.summary, evidence.summary, 'Frontier 复验结果未绑定摘要');
  return result;
}

function diagnostic(error) {
  if (error.code === 'ARCHIVE_MISSING') return { status: '缺失', files: error.paths };
  const text = error instanceof Error ? error.message : '校验异常';
  if (/\/(?:Users|home|private|Volumes)\/|file:\/\//.test(text) || leaks.test(text)) {
    return { status: '失败', message: '校验出错，诊断中的绝对路径已省略' };
  }
  return { status: '失败', message: text.split('\n', 1)[0].slice(0, 350) };
}

export async function check() {
  const summaries = [];
  const checks = [];
  async function step(label, branch) {
    try {
      checks.push({ label, status: '通过', detail: await branch() });
    } catch (error) {
      checks.push({ label, ...diagnostic(error) });
    }
  }
  for (const archive of archives) {
    let bundle;
    await step(archive.id + ' 封存及代码身份', async () => {
      bundle = await verifyArchiveAt(workspace, archive.planSeal, prefix + archive.directory + '/');
      summaries.push(summarizeBundle(bundle, archive.id));
      return checkIdentity(bundle);
    });
    const requireBundle = fn => async () => {
      if (!bundle) throw Error('需要可校验的 ' + archive.directory + ' 四阶段封存');
      return fn(bundle);
    };
    if (archive.directory === 'evidence') {
      await step('主协议登记', requireBundle(mainCohort));
      await step('看板', requireBundle(checkDashboard));
    } else if (archive.directory === 'challenge/evidence') {
      await step('历史挑战选择与摘要', requireBundle(checkChallenge));
      await step('挑战独立完整模块录制', requireBundle(checkIndependentChallenge));
      await step('挑战追加查看器', requireBundle(checkChallengeDashboard));
    }
  }
  await step('计量归档', checkMeasurement);
  await step('主与追加 Lean 记录', checkProofs);
  await step('Deck 字段和页数加细', checkRefinement);
  await step('有限区分求解', checkSeparation);
  await step('文档本地链接', checkLinks);
  await step('Frontier 独立记录', checkFrontier);
  return { verified: checks.every(check => check.status === '通过'), summaries, checks, scope: boundary };
}

function render(result) {
  const track = value => [value.inputs, value.selected, value.reused, value.targetObserved,
    value.comparable, value.changed, value.deferred, value.unresolved].join('/');
  for (const batch of result.summaries) {
    console.log(batch.id + ' · 真实 ' + batch.real + ' · 控制 ' + batch.controls
      + ' · 待验 ' + batch.pending + ' · 撤销 ' + batch.revoked);
    console.log('  各组依次为输入／选跑／沿用／目标已观测／可比／变化／延后／未解决');
    for (const pair of batch.pairs) console.log('  ' + pair.pair + ' · 真实 ' + track(pair.real) + ' · 控制 ' + track(pair.controls));
  }
  for (const { label, status, message, files, detail } of result.checks) {
    console.log(status + ' · ' + label + (message ? ' · ' + message : '') + (files ? ' · ' + files.join('、') : ''));
    if (label === '挑战独立完整模块录制' && status === '通过') {
      console.log('  真实输入 ' + detail.inputs + ' · 两版原件调用 ' + detail.originalInvocations
        + ' · 选跑 ' + detail.selected + ' · 沿用 ' + detail.reused + ' · 改变 ' + detail.changed);
    }
    if (label === '文档本地链接' && status === '通过') {
      console.log('  文档 ' + detail.documents + ' 份 · 本地链接 ' + detail.links + ' 条');
    }
    if (label === 'Frontier 独立记录' && status === '通过') {
      for (const [kind, name] of [['real', '真实'], ['control', '控制']]) {
        const row = detail.summary[kind];
        console.log('  ' + name + ' · 双侧可比 ' + row.paired + ' · 改变 ' + row.changed + ' · 未得观察 ' + row.unavailable);
      }
    }
  }
  console.log(result.scope);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const flags = process.argv.slice(2);
  if (flags.length > 1 || flags.some(flag => flag !== '--json')) {
    console.error('用法 node experiments/prospective/check.mjs [--json]');
    process.exitCode = 1;
  } else {
    const result = await check();
    if (flags.includes('--json')) console.log(JSON.stringify(result, null, 2));
    else render(result);
    if (!result.verified) process.exitCode = 1;
  }
}
