const data = JSON.parse(document.querySelector('#retry-data').textContent);
const byId = id => document.getElementById(id);
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const starts = { beforeMove: '游标移动前', afterMove: '游标移动后' };
const moves = { undo: '撤销', redo: '重做' };
const strategies = { retryExpected: '按原预期重试', retarget: '改用当前头写入', confirm: '确认已保存', reportConflict: '报告冲突' };
const alternatives = { unwritten: '本次未写入', published: '本次已发布', superseded: '另一方已写入' };
const clauses = {
  returned: '正常返回', oncePosition: '最终游标在 B', boundedEffects: '至多复制一次',
  receipt: '回执与事实一致', publishOnce: '本次落盘次数正确', preserve: '保留他人的修改', noStaleAttempt: '不发出陈旧请求',
};
let at = 0;

function highlight(section) {
  for (const name of ['history', 'policy']) {
    byId(name).hidden = section !== name;
    byId('nav-' + name).setAttribute('aria-pressed', String(section === name));
  }
}

function describeCore(holder, minimum, labels) {
  const core = minimum?.cores?.[0];
  if (!core) { holder.replaceChildren(); return; }
  const details = element('details');
  details.append(element('summary', '展开一组最小冲突及逐项删除的见证'));
  const list = element('ol');
  for (const removed of core.deletion) {
    const { start, clause } = removed.removed;
    const witness = labels[removed.witness] ?? removed.witness;
    const name = starts[start] ?? alternatives[start] ?? start;
    list.append(element('li', '取消「' + name + ' · ' + (clauses[clause] ?? clause) + '」后，可选 ' + witness));
  }
  details.append(list);
  holder.replaceChildren(details);
}

function trail(trace) {
  const node = element('article', undefined, 'row');
  node.append(element('h3', starts[trace.start]));
  const moment = trace.steps[at - 1];
  const cursor = moment?.index ?? trace.initial;
  const cells = element('div', undefined, 'cells');
  for (const [index, value] of data.snapshots[trace.start].entries()) {
    const cell = element('span', value, 'cell');
    cell.setAttribute('aria-current', String(index === cursor));
    cells.append(cell);
  }
  const copies = trace.steps.slice(0, at).reduce((total, frame) => total + frame.clones, 0);
  const receipt = at ? (moment.result === null ? '无快照返回' : '返回 ' + moment.result) : '等待第一步';
  node.append(cells, element('p', '游标 ' + cursor + '　·　累计复制 ' + copies + ' 次　·　' + receipt));
  return node;
}

function renderHistory(restoreFocus = false) {
  const profile = data.resume.find(item => item.id === byId('profile').value);
  const group = profile.groups.find(item => item.id === byId('checkpoint').value);
  const winner = group.witnesses[0];
  const playback = winner ?? group.reference;
  const outcome = byId('outcome');
  outcome.dataset.status = group.status;
  outcome.textContent = winner ? '最短 ' + group.shortest + ' 步。适用于当前可能的起点。'
    : group.status === 'conflict' ? '已比较 ' + profile.inspected + ' 个候选。当前要求下没有共同方案。' : '当前范围尚无可核实的结论。';
  byId('timeline').hidden = !playback;
  describeCore(byId('history-core'), group.minimum, profile.labels);
  if (!playback) return;
  byId('trail-title').textContent = winner ? '最短动作串' : '反例 · 这条路线超出复制预算';
  at = Math.min(at, playback.moves.length);
  byId('step-label').textContent = '第 ' + at + ' / ' + playback.moves.length + ' 步';
  byId('prev').disabled = at === 0;
  byId('next').disabled = at === playback.moves.length;
  const buttons = ['起点', ...playback.moves.map(move => moves[move])].map((name, index) => {
    const button = element('button', name);
    button.setAttribute('aria-pressed', String(index === at));
    button.onclick = () => { at = index; renderHistory(true); };
    return button;
  });
  byId('moves').replaceChildren(...buttons);
  byId('rows').replaceChildren(...playback.traces.map(trail));
  if (restoreFocus) buttons[at].focus();
}

function renderPolicy() {
  const selected = [];
  if (byId('head').checked) selected.push('headMoved');
  if (byId('receipt').checked) selected.push('matchedReceipt');
  const profile = data.policy[Number(byId('strict').checked)];
  const result = profile.combinations.find(value => JSON.stringify(value.observations) === JSON.stringify(selected));
  const allowed = result.groups.filter(group => group.status === 'feasible').length;
  const message = byId('policy-result');
  message.dataset.status = allowed === result.groups.length ? 'feasible' : 'conflict';
  message.textContent = result.groups.length + ' 个观测组，' + allowed + ' 个组存在共同处置。';
  byId('groups').replaceChildren(...result.groups.map(group => {
    const card = element('article', undefined, 'group');
    card.append(element('h3', group.starts.map(id => alternatives[id]).join(' / ')));
    const routes = group.possible.map(id => strategies[id]);
    card.append(element('p', routes.length ? '可选　' + routes.join('、') : '没有共同处置'));
    const core = element('div');
    describeCore(core, group.minimum, strategies);
    card.append(core);
    return card;
  }));
}

byId('seal').textContent = data.seal.slice(0, 12);
byId('nav-history').onclick = () => highlight('history');
byId('nav-policy').onclick = () => highlight('policy');
byId('prev').onclick = () => { at--; renderHistory(); };
byId('next').onclick = () => { at++; renderHistory(); };
for (const name of ['checkpoint', 'profile']) byId(name).onchange = () => { at = 0; renderHistory(); };
for (const name of ['head', 'receipt', 'strict']) byId(name).onchange = renderPolicy;
renderHistory();
renderPolicy();
