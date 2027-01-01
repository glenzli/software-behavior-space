'use strict';

const study = JSON.parse(document.querySelector('#study-data').textContent);
const keys = ['projects', 'kind', 'action', 'summary', 'bar', 'counts', 'cases', 'position', 'prev', 'next',
  'unit', 'location', 'decision', 'input', 'old', 'selected', 'actual', 'verdict', 'detail', 'seal'];
const ui = Object.fromEntries(keys.map(name => [name, document.getElementById(name)]));
const projectNames = {
  'storybook-co-editor': 'Storybook', 'math-workspace': 'Math Workspace', rhythm: 'Rhythm', deck: 'Deck',
};
const actions = { reuse: '沿用旧答', evaluate: '选择执行', unknown: '未定或缺失', removed: '目标缺失', deferred: '预算延后' };
const reasons = {
  'equal-closed-definition': '完整定义指纹相同，旧版原件观察可沿用。',
  'equal-closed-path': '同一输入只走到相同的依赖与条件，旧版原件观察可沿用。',
  'changed-closed-or-projection': '闭包或执行路径的依据变化，选择运行新版原件。',
  'cannot-inherit-baseline': '旧版结果或静态前提不足，选择独立执行。',
  'baseline-model-disagreement': '旧版原件与模型不相符，重新实测新版。',
  'new-unit-or-input': '没有对应旧版观察，选择执行新版。',
  'fresh-external': '观察包含外部效果，沿用旧答的条件未成立。',
  'unknown-effect': '当前模型不足以判定效果，记录实际执行。',
  'target-not-runnable': '新版该项还没有可执行的隔离路径。',
  'target-absent': '固定目标修订中没有该入口。',
};

let project = study.projects[0];
let offset = 0;
let showing = [];
const buttons = new Map();

function element(tag, text) {
  const result = document.createElement(tag);
  if (text !== null) result.textContent = text;
  return result;
}

function text(id, value) {
  ui[id].textContent = value;
}

function group(action) {
  return action === 'reuse' || action === 'evaluate' ? action : 'unknown';
}

function abbreviate(value, limit) {
  if (value.length <= limit) return value;
  return value.slice(0, limit) + '…';
}

function compact(value, limit = 1000) {
  return abbreviate(JSON.stringify(value, null, 2), limit);
}

function makeProjectButtons() {
  for (const item of study.projects) {
    const button = element('button', projectNames[item.repo] ?? item.repo);
    button.type = 'button';
    button.dataset.project = item.id;
    button.setAttribute('aria-pressed', String(project === item));
    button.addEventListener('click', () => {
      project = item;
      offset = 0;
      refresh();
    });
    ui.projects.append(button);
    buttons.set(item.id, button);
  }
}

function distribution(cohort) {
  const counts = { reuse: 0, evaluate: 0, unknown: 0 };
  for (const entry of cohort) counts[group(entry.decision.action)]++;
  ui.bar.replaceChildren();
  ui.counts.replaceChildren();
  for (const [name, count] of Object.entries(counts)) {
    const fill = element('span', null);
    fill.className = name;
    fill.style.width = (cohort.length ? 100 * count / cohort.length : 0) + '%';
    ui.bar.append(fill);
    const caption = element('span', actions[name] + ' ' + count);
    caption.className = name;
    ui.counts.append(caption);
  }
  const audit = ui.kind.value === 'control' ? project?.controls : project?.real;
  const label = ui.kind.value === 'control' ? '人为对照' : '真实版本';
  text('summary', label + ' ' + cohort.length + ' 个输入'
    + (audit ? ' · 新旧可比 ' + audit.comparable + ' · 全量发现差异 ' + audit.changed : ''));
}

function refresh() {
  for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(project?.id === id));
  const cohort = project?.cases.filter(entry => entry.kind === ui.kind.value) ?? [];
  distribution(cohort);
  showing = cohort.filter(entry => ui.action.value === 'all'
    || (ui.action.value === 'changed' ? entry.review.comparison === 'changed' : group(entry.decision.action) === ui.action.value));
  offset = Math.max(0, Math.min(offset, showing.length - 1));
  ui.cases.replaceChildren();
  for (const [index, entry] of showing.entries()) {
    const option = element('option', (index + 1) + ' · ' + entry.unit + ' · ' + abbreviate(JSON.stringify(entry.input), 54));
    option.value = String(index);
    ui.cases.append(option);
  }
  ui.cases.disabled = showing.length === 0;
  move(offset);
}

function observation(row, empty, prefix = '') {
  if (!row) return empty;
  if (Object.hasOwn(row, 'error')) return prefix + '执行记录缺失：' + row.error;
  return prefix + compact(row.value);
}

function verdict(review) {
  const agreement = review.action === 'reuse' ? review.comparison : review.selectedRepeat;
  if (agreement === 'changed') return ['changed', '增量答复与新版全量核对不同。'];
  if (review.comparison === 'changed') {
    const more = agreement === 'same' ? '增量答复与新版全量核对相符。' : '本次增量答复缺少可比记录。';
    return ['changed', '新版与旧版的观察不同。' + more];
  }
  if (review.comparison === 'same' && agreement === 'same') return ['same', '新版全量核对与旧版观察相符，也与增量答复相符。'];
  if (review.action === 'removed') return ['unknown', '目标入口缺失，无法比较新旧原件。'];
  if (review.comparison === 'same') return ['unknown', '新版全量核对与旧版相符。增量阶段缺少可比答复。'];
  if (agreement === 'same') return ['unknown', '增量答复与新版全量核对相符。旧版记录不足，无法判断版本差异。'];
  return ['unknown', '观察不足，无法核对这项决定。'];
}

function locationOf(descriptor) {
  return descriptor ? descriptor.file + ' 第 ' + descriptor.line + ' 行' : '缺少入口';
}

function move(index) {
  offset = index;
  const entry = showing[offset];
  ui.prev.disabled = !entry || offset === 0;
  ui.next.disabled = !entry || offset + 1 === showing.length;
  text('position', entry ? (offset + 1) + ' / ' + showing.length : '0 / 0');
  if (!entry) {
    text('unit', '没有符合条件的输入');
    for (const id of ['location', 'decision', 'input', 'old', 'selected', 'actual', 'detail']) text(id, '—');
    text('verdict', '可以切换项目、样本或决定类型。');
    ui.verdict.dataset.tone = 'unknown';
    return;
  }
  ui.cases.value = String(offset);
  text('unit', entry.unit);
  text('location', '旧版：' + locationOf(entry.before) + ' · 新版：' + locationOf(entry.after));
  const { decision, review } = entry;
  const reason = reasons[decision.reason] ?? decision.reason;
  const qualifier = decision.action === 'deferred' ? '本轮预算耗尽，未选入执行。' : '';
  text('decision', actions[decision.action] + '。' + qualifier + reason);
  text('input', compact(entry.input, 2200));
  text('old', observation(entry.old, '没有旧版原件记录'));
  text('selected', observation(entry.selected, '没有增量答复', decision.action === 'reuse' ? '沿用旧版原件记录\n' : ''));
  text('actual', observation(entry.actual, '没有新版全量观察'));
  const [tone, verdictText] = verdict(review);
  ui.verdict.dataset.tone = tone;
  text('verdict', verdictText);
  text('detail', JSON.stringify({
    项目: project.repo, 仓库范围: project.scope, 固定修订: project.revisions,
    候选: entry.id, 样本: entry.kind, 完整输入: entry.input, 决定: decision, 审计: review,
    旧版来源: entry.before, 新版来源: entry.after, 判定依赖: entry.dependency,
    旧版原件: entry.old, 增量答复: entry.selected, 新版全量: entry.actual,
  }, null, 2));
}

ui.kind.value = 'real';
ui.action.value = 'all';
ui.kind.addEventListener('change', () => { offset = 0; refresh(); });
ui.action.addEventListener('change', () => { offset = 0; refresh(); });
ui.cases.addEventListener('change', () => move(Number(ui.cases.value)));
ui.prev.addEventListener('click', () => { if (!ui.prev.disabled) move(offset - 1); });
ui.next.addEventListener('click', () => { if (!ui.next.disabled) move(offset + 1); });
text('seal', study.plan.slice(0, 16));
ui.seal.title = study.plan;
makeProjectButtons();
refresh();
