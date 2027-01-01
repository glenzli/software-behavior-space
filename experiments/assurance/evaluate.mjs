import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { verifyAudit, verifyPlan, verifyRun } from '../../src/assurance/archive.mjs';
import { bounds } from '../../src/assurance/bounds.mjs';
import { sha256 } from '../../src/assurance/model.mjs';
import { select } from '../../src/assurance/select.mjs';
import { sourcePath } from '../../src/retry/ir.mjs';
import { jsonDigest } from '../../src/transfer/challenge.mjs';
import { portable } from '../compile/verify.mjs';
import { anchorsFor } from './check.mjs';
import { project, published, readContract, readJSON, registration } from './engine.mjs';
import { report } from './report.mjs';

const phases = ['pass', 'violation', 'inapplicable', 'open'];
const usage = 'node scripts/evaluate.mjs [history|writer] [--contract FILE] [--json] [--audit]';

export function loadBudgetEvidence(track, read = readJSON) {
  assert(Object.hasOwn(registration, track), '请指定 history 或 writer');
  const directory = published(track);
  const anchors = anchorsFor(track, directory);
  assert.match(anchors.plan, sha256, '缺少独立公布的计划摘要');
  assert.match(anchors.run, sha256, '缺少独立公布的增量证据摘要');
  const archive = name => portable(read(path.join(directory, name)));
  const plan = verifyPlan(archive('plan.json'), anchors.plan, registration[track].versions);
  assert.equal(plan.track, track, '归档轨道不同');
  for (const section of [plan.program.core, plan.program.adapter]) {
    for (const [file, expected] of Object.entries(section)) {
      const actual = createHash('sha256').update(readFileSync(path.join(project, sourcePath(file)))).digest('hex');
      assert.equal(actual, expected, '本地程序字节与封存不同 ' + file);
    }
  }
  assert.deepEqual(plan.execution.adapter, plan.program.adapter, '原件执行身份未绑定前端');
  assert.equal(readContract(track).contractBytes, plan.contractBytes, '默认验收契约字节与封存不同');
  const run = verifyRun(plan, archive('run.json'), anchors.run);
  for (const stage of run.stages) {
    assert.deepEqual(archive(`selection-${stage.revision}.json`), stage.plan, '事前选测记录与增量批不同');
    assert.deepEqual(archive(`stage-${stage.revision}.json`), stage, '阶段原件证据与增量批不同');
  }
  return { plan, run };
}

export function loadColdEvidence({ plan, run }, read = readJSON) {
  const directory = published(plan.track);
  const { audit } = anchorsFor(plan.track, directory);
  assert.match(audit, sha256, '缺少独立公布的冷对照摘要');
  return verifyAudit(plan, run, portable(read(path.join(directory, 'audit.json'))), audit);
}

function openCells(rules) {
  return rules.reduce((total, rule) => total + rule.open.length, 0);
}

function totals(versions) {
  const rules = versions.flatMap(version => version.rules);
  const count = name => rules.filter(rule => rule.status === name).length;
  return {
    initialOpen: versions.reduce((total, version) => total + version.progress.initialOpen, 0),
    budgetOpen: openCells(rules),
    ...(versions.every(version => version.audit) && { coldOpen: openCells(rules.map(rule => rule.audit)) }),
    violations: {
      lower: rules.reduce((total, rule) => total + rule.lower, 0),
      upper: rules.reduce((total, rule) => total + rule.upper, 0),
    },
    refuted: count('refuted'), confirmedInTable: count('confirmed-in-table'), open: count('open'), unexercised: count('unexercised'),
  };
}

function nextProbe(view, earlier, contract, rules, affected) {
  const known = new Set(view.rows.filter(row => row.observed !== null).map(row => row.id));
  const openByCase = new Map();
  for (const rule of rules) for (const id of rule.open) {
    if (known.has(id)) continue;
    if (!openByCase.has(id)) openByCase.set(id, []);
    openByCase.get(id).push(rule.id);
  }
  if (!openByCase.size) return null;
  const maximum = Math.max(...Array.from(openByCase.values(), names => names.length));
  const candidates = view.rows.filter(row => openByCase.get(row.id)?.length === maximum).map(row => ({
    id: row.id, relevant: row.judgments.filter(rule => rule.status !== 'not-applicable' && openByCase.get(row.id).includes(rule.id)).length,
  }));
  const relevant = Math.max(...candidates.map(candidate => candidate.relevant));
  const tied = candidates.filter(candidate => candidate.relevant === relevant).map(({ id }) => id).sort();
  const risk = select(view.rows, contract, earlier?.rows, known, 1, affected);
  const suggested = risk.selected[0];
  const id = tied.includes(suggested) ? suggested : tied[0];
  const row = view.rows.find(candidate => candidate.id === id);
  const pairs = risk.tasks.filter(task => task.kind === 'pair' && task.ids.includes(id));
  const pair = pairs.find(task => task.ids.some(member => known.has(member))) ?? pairs[0];
  const peer = view.rows.find(candidate => pair?.ids.includes(candidate.id) && candidate.id !== id);
  return {
    id, input: row.input, predicted: row.predicted, maximumOpenCells: maximum, modelRelevantCells: relevant,
    rules: row.judgments.filter(item => openByCase.get(id).includes(item.id)).map(({ id: rule, status, reason }) =>
      ({ id: rule, model: status, ...(reason && { reason }) })),
    selection: id === suggested ? risk.chosen[0] : null,
    conflict: peer ? {
      rule: pair.rule, observation: row.observation,
      peer: peer.id, peerMeasured: known.has(peer.id),
      model: Object.fromEntries([row, peer].map(item => [item.id, item.judgments.find(judgment => judgment.id === pair.rule).status])),
    } : null,
  };
}

export function evaluateBudget({ plan, run }, replacement) {
  const contract = replacement?.contract ?? plan.contract;
  const views = report({ plan, run }, replacement);
  const initial = bounds(plan, [], { contract });
  const available = bounds(plan, run.stages, { contract });
  const revisions = plan.versions.map((edition, index) => {
    const view = views.versions[index];
    const stage = run.stages[index];
    const start = initial[index].rules;
    const budget = available[index].rules;
    const affected = new Set(view.rows.filter(row => row.modelStatus === 'withdrawn').map(row => row.id));
    return {
      revision: edition.revision, sources: edition.sources, sourceDigest: jsonDigest(edition.sources),
      boundary: edition.ir?.boundary ?? edition.ir?.boundaries ?? null,
      model: {
        ...view.model, status: view.verdict, withdrawn: [...affected],
        unknown: view.rows.flatMap(row => {
          const rules = row.judgments.filter(rule => rule.status === 'unknown').map(({ id, reason }) => ({ id, reason }));
          return rules.length ? [{ id: row.id, rules }] : [];
        }),
      },
      evidence: {
        selection: stage.plan.seal, stage: stage.seal, requested: stage.plan.selected,
        conflicts: view.original.pairs,
        acquired: Object.fromEntries(['new', 'reused', 'unmeasured'].map(kind => [
          kind, view.rows.filter(row => row.reading === kind).map(row => row.id),
        ])),
        mismatches: view.original.mismatch,
      },
      rules: budget.map((rule, position) => ({ ...rule, initial: start[position] })),
      progress: { initialOpen: openCells(start), budgetOpen: openCells(budget) },
      next: nextProbe(view, views.versions[index - 1], contract, budget, affected),
    };
  });
  return {
    format: 'sbs.assurance.evaluation/1', track: plan.track, scope: views.scope, budget: plan.budget,
    plan: plan.seal, run: run.seal, feedback: run.feedback, additionalOriginalRequests: 0,
    contract: { sha256: views.contract, semantic: views.judgment, replacement: Boolean(replacement), definition: contract },
    versions: revisions, totals: totals(revisions),
  };
}

function compareBounds(budget, cold) {
  const changed = phases.slice(0, -1).flatMap(name => {
    const same = new Set(cold[name]);
    return budget[name].filter(id => !same.has(id)).map(id => ({ id, budget: name,
      cold: phases.find(phase => cold[phase].includes(id)) }));
  });
  return { ...cold, changed, withinBudget: cold.lower >= budget.lower && cold.upper <= budget.upper && changed.length === 0 };
}

export function addCold(evaluation, { plan }, audit) {
  const cold = bounds(plan, audit.stages, { contract: evaluation.contract.definition });
  const versions = evaluation.versions.map((version, index) => {
    const rules = version.rules.map((rule, position) => ({ ...rule, audit: compareBounds(rule, cold[index].rules[position]) }));
    const next = version.next;
    const pending = next ? rules.filter(rule => rule.open.includes(next.id)) : [];
    const newViolations = pending.filter(rule => rule.audit.violation.includes(next.id));
    const probe = next && {
      id: next.id,
      resolved: pending.filter(rule => !rule.audit.open.includes(next.id)).map(rule => rule.id),
      newViolations: newViolations.map(rule => rule.id),
      firstRefutations: newViolations.filter(rule => rule.lower === 0).map(rule => rule.id),
    };
    return {
      ...version, rules,
      progress: { ...version.progress, coldOpen: openCells(cold[index].rules) },
      audit: { observed: audit.stages[index].rows.filter(row => row.observed !== null).length, probe },
    };
  });
  return { ...evaluation, versions, totals: totals(versions), audit: { seal: audit.seal, feedback: audit.feedback,
    withinBudget: versions.every(version => version.rules.every(rule => rule.audit.withinBudget)) } };
}

const short = hash => hash.slice(0, 12);
const outcomeNames = { refuted: '已反证', open: '未决', 'confirmed-in-table': '表内确认', unexercised: '未适用',
  pass: '满足', violation: '违反', unknown: '未知', 'not-applicable': '不适用' };

function renderTotals(summary) {
  const progress = [summary.initialOpen, summary.budgetOpen, summary.coldOpen].filter(value => value !== undefined).join(' → ');
  return `预算证据合计 · 违反数 [${summary.violations.lower}, ${summary.violations.upper}] · 未决 ${progress}（按规则和输入计） · 按版本计，已反证 ${summary.refuted} 项，表内确认 ${summary.confirmedInTable} 项，未决 ${summary.open} 项，未适用 ${summary.unexercised} 项`;
}

function textReport(report) {
  const auditDigest = report.audit ? ` · 冷对照 ${short(report.audit.seal)}` : '';
  const lines = [`${report.track} · 每版预算 ${report.budget} · 约束 ${short(report.contract.sha256)} · 计划 ${short(report.plan)} · 证据 ${short(report.run)}${auditDigest}`];
  for (const version of report.versions) {
    const { acquired } = version.evidence;
    const { initialOpen, budgetOpen, coldOpen } = version.progress;
    const progress = [initialOpen, budgetOpen, coldOpen].filter(value => value !== undefined).join(' → ');
    lines.push(`${short(version.revision)} · ${version.sources.length} 个源文件 ${short(version.sourceDigest)} · 新测 ${acquired.new.length} · 沿用 ${acquired.reused.length} · 未测 ${acquired.unmeasured.length} · 未决格 ${progress}`);
    const model = version.model;
    lines.push(`  模型 ${model.rules.filter(rule => rule.status === 'violation').length} 条规则有预测反例，${model.unknown.length} 个输入含未知，${model.withdrawn.length} 个输入撤回`);
    for (const rule of version.rules) {
      const list = rule.open.length ? ` · 待查 ${rule.open.slice(0, 2).join('、')}${rule.open.length > 2 ? ' 等 ' + rule.open.length + ' 项' : ''}` : '';
      const checked = rule.audit ? ` · 冷对照 [${rule.audit.lower}, ${rule.audit.upper}]${rule.audit.withinBudget ? '' : ' 与预算证据冲突'}` : '';
      lines.push(`  ${rule.id}  违反数 [${rule.lower}, ${rule.upper}]  ${outcomeNames[rule.status]}${list}${checked}`);
    }
    const witnessed = version.evidence.conflicts[0];
    const pair = witnessed ?? model.pairs[0];
    if (pair) lines.push(`  同观察${witnessed ? '原件' : '模型'}分歧 ${pair.rule} · ${pair.pass} 满足 / ${pair.violation} 违反`);
    if (version.next) {
      const { next } = version;
      const goals = next.rules.map(rule => `${rule.id}(${outcomeNames[rule.model]})`).join('、');
      const peer = next.conflict ? ` · 模型给出同观察对照 ${next.conflict.peer}${next.conflict.peerMeasured ? '，已测' : '，待测'}` : '';
      lines.push(`  下一探针 ${next.id} · 待裁定（括号内为模型预测） ${goals}${peer}`);
      const contrast = version.audit?.probe;
      if (contrast) lines.push(`  该探针的冷对照 · 消去 ${contrast.resolved.length} 个未决格 · 新违反见证 ${contrast.newViolations.length} 项 · 首次反驳 ${contrast.firstRefutations.length} 条规则`);
    }
  }
  if (report.audit?.feedback.withdrawn.length) lines.push(`冷对照另有 ${report.audit.feedback.withdrawn.length} 个模型输入须撤回`);
  lines.push('数值适用于已登记的受控夹具。完整未决清单、规则定义和来源见 --json。');
  return lines.join('\n');
}

export function main(args = process.argv.slice(2)) {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options: {
    contract: { type: 'string' }, json: { type: 'boolean' }, audit: { type: 'boolean' }, help: { type: 'boolean' },
  } });
  if (values.help) { process.stdout.write(usage + '\n'); return true; }
  const [track] = positionals;
  assert(positionals.length <= 1 && (track === undefined || Object.hasOwn(registration, track)), usage);
  assert(values.contract === undefined || track && values.contract.length > 0, '--contract 必须指定一个轨道和合同文件');
  const reports = (track ? [track] : Object.keys(registration)).map(id => {
    const bundle = loadBudgetEvidence(id);
    const replacement = values.contract === undefined ? undefined : readContract(id, values.contract);
    const evaluated = evaluateBudget(bundle, replacement);
    return values.audit ? addCold(evaluated, bundle, loadColdEvidence(bundle)) : evaluated;
  });
  const output = values.json ? JSON.stringify(track ? reports[0] : reports, null, 2)
    : [renderTotals(totals(reports.flatMap(item => item.versions))), ...reports.map(textReport)].join('\n\n');
  process.stdout.write(output + '\n');
  return reports.every(item => item.audit?.withinBudget !== false);
}
