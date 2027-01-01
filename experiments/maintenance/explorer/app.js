'use strict';

const { requirements } = JSON.parse(document.querySelector('#policy-data').textContent);
const titles = {
  'paint.ack.exact': ['准确判断草稿', '只看提交成败'],
  'paint.readback.exact': ['准确判断草稿', '加入独立读回'],
  'paint.ack.cleanup': ['允许多清理一次', '只看提交成败'],
  'paint.ack.minimal': ['仅有草稿才清理', '只看提交成败'],
  'shadow.rating.safe': ['阻止过期写入', '只看标记与星级'],
  'shadow.rating.exact': ['有效就放行', '只看标记与星级'],
  'shadow.head.exact': ['有效就放行', '加入头版本比较'],
};
const actions = { present: '回答有草稿', absent: '回答无草稿', clear: '清理', skip: '跳过清理', allow: '放行', block: '拒绝' };
const historyNames = {
  'expanded-project:head-directory': 'HEAD 发布受阻',
  'expanded-project:legacy-directory': '旧草稿清理受阻',
  'expanded-project:success': '正常提交',
  'cbc18af5/single-clean': '当前头与预期匹配',
  'cbc18af5/single-aba': '头版本变过，星级恢复',
};
const conclusions = {
  'policy-impossible': ['conflict', '×', '存在冲突', '至少一组相同观察下，共同反应的交集为空。'],
  unknown: ['unknown', '?', '仍未知', '已见各组都有共同反应。要判断整个情景，还缺全部允许历史的覆盖。'],
  'policy-feasible': ['feasible', '✓', '样本内可行', '仅在已归档的有限历史内，每组都可以选一个共同允许的反应。'],
};
const elements = Object.fromEntries(
  ['requirements', 'requirement-title', 'scope', 'verdict', 'groups', 'histories', 'common', 'provenance']
    .map(id => [id, document.getElementById(id)]),
);
const scenarios = [...document.querySelectorAll('[data-case]')];
const lenses = [...document.querySelectorAll('[data-mode]')];
const lastSelection = { paint: 'paint.ack.exact', shadow: 'shadow.rating.exact' };
let scene = 'paint';
let mode = 'lower';
let groupIndex = 0;

function node(tag, text, attributes = {}) {
  const result = document.createElement(tag);
  if (text !== null) result.textContent = text;
  for (const [key, value] of Object.entries(attributes)) result.setAttribute(key, value);
  return result;
}

function setPressed(button, pressed) {
  button.setAttribute('aria-pressed', String(pressed));
}

function activeRequirement() {
  return requirements.find(requirement => requirement.id === lastSelection[scene]);
}

function chooseRequirement() {
  const firstConflict = activeRequirement().groups.findIndex(group => group.common.length === 0);
  groupIndex = Math.max(0, firstConflict);
  render();
}

function observe(observation) {
  const labels = {
    ok: value => value ? '提交成功' : '提交失败',
    present: value => value ? '读回有草稿' : '读回无草稿',
    flag: value => value === 'picked' ? '标记为精选' : '标记 ' + value,
    rating: value => value + ' 星',
    headEqual: value => value ? '头版本匹配' : '头版本不匹配',
  };
  return Object.entries(observation)
    .map(([key, value]) => labels[key] ? labels[key](value) : key + ' ' + String(value))
    .join(' · ');
}

function permissions(values) {
  const set = node('span', null, { class: 'action-set' });
  for (const value of values) set.append(node('span', actions[value] ?? value, { class: 'action' }));
  return set;
}

function truthText(truth) {
  if (scene === 'paint') return truth ? '草稿可读' : '草稿不可读';
  return truth ? '写入有效' : '写入已过期';
}

function renderControls(requirement) {
  for (const button of scenarios) setPressed(button, button.dataset.case === scene);
  for (const button of lenses) setPressed(button, button.dataset.mode === mode);
  elements.requirements.replaceChildren();
  for (const item of requirements.filter(value => value.case === scene)) {
    const [title, projection] = titles[item.id] ?? [item.id, item.projection];
    const button = node('button', null, { type: 'button', class: 'requirement', 'data-requirement': item.id });
    setPressed(button, item.id === requirement.id);
    button.append(node('b', title), node('small', projection));
    button.addEventListener('click', () => {
      lastSelection[scene] = item.id;
      chooseRequirement();
      elements.requirements.querySelector('[aria-pressed="true"]').focus();
    });
    elements.requirements.append(button);
  }
}

function renderGroups(requirement) {
  elements.groups.replaceChildren();
  for (const [index, group] of requirement.groups.entries()) {
    const conflict = group.common.length === 0;
    const button = node('button', null, { type: 'button', class: 'group', 'data-fiber': index, 'data-conflict': conflict });
    button.append(
      node('span', observe(group.observation), { class: 'group-title' }),
      node('span', group.histories.length + ' 条历史' + (conflict ? ' · 有冲突' : ''), { class: 'group-detail' }),
    );
    setPressed(button, index === groupIndex);
    button.addEventListener('click', () => {
      groupIndex = index;
      renderGroupDetail(requirement);
      for (const peer of elements.groups.children) setPressed(peer, peer === button);
    });
    elements.groups.append(button);
  }
}

function renderGroupDetail(requirement) {
  const group = requirement.groups[groupIndex];
  const headers = node('tr', null);
  for (const label of ['历史', '归档复核', '允许反应']) headers.append(node('th', label, { scope: 'col' }));
  const head = node('thead', null);
  head.append(headers);
  const body = node('tbody', null);
  for (const id of group.histories) {
    const history = requirement.histories.find(row => row.id === id);
    const conflict = group.conflict.includes(id);
    const row = node('tr', null, { 'data-history': id, 'data-conflict': conflict });
    const description = node('td', null);
    description.append(node('span', historyNames[id] ?? id, { class: 'history-name' }));
    if (conflict) description.append(node('small', '冲突见证', { class: 'conflict-note' }));
    const allowed = node('td', null);
    allowed.append(permissions(history.allow));
    row.append(description, node('td', truthText(history.truth)), allowed);
    body.append(row);
  }
  const table = node('table', null, { class: 'history-table', 'aria-label': '选定观察组的历史和许可' });
  table.append(head, body);
  elements.histories.replaceChildren(table);

  const empty = group.common.length === 0;
  elements.common.className = 'common ' + (empty ? 'tone-conflict' : 'tone-feasible');
  elements.common.replaceChildren(
    node('b', '共同反应'),
    empty ? node('span', '∅  交集为空', { class: 'empty' }) : permissions(group.common),
  );

  const details = [
    ['归档 SHA-256', requirement.evidenceId],
    ['要求 SHA-256', requirement.requirementId],
    ['本组历史 ID', group.histories.join(' · ')],
  ];
  elements.provenance.replaceChildren(...details.flatMap(([name, value]) => [node('dt', name), node('dd', value)]));
}

function render() {
  const requirement = activeRequirement();
  const [title] = titles[requirement.id] ?? [requirement.id];
  elements['requirement-title'].textContent = title;
  elements.scope.textContent = requirement.scope;
  const verdict = requirement.verdict[mode];
  const [tone, mark, headline, description] = conclusions[verdict];
  elements.verdict.className = 'verdict tone-' + tone;
  elements.verdict.dataset.result = verdict;
  const copy = node('span', null);
  copy.append(node('b', headline), node('small', description));
  elements.verdict.replaceChildren(node('span', mark, { class: 'verdict-mark', 'aria-hidden': 'true' }), copy);
  renderControls(requirement);
  renderGroups(requirement);
  renderGroupDetail(requirement);
}

for (const button of scenarios) button.addEventListener('click', () => {
  scene = button.dataset.case;
  chooseRequirement();
});

for (const button of lenses) button.addEventListener('click', () => {
  mode = button.dataset.mode;
  render();
});

chooseRequirement();
