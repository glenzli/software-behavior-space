'use strict';

(() => {
  const get = id => document.getElementById(id);
  const options = [...document.querySelectorAll('[data-field]')];
  const modes = [...document.querySelectorAll('input[name="mode"]')];
  const positions = new Map(sample.fields.map((name, index) => [name, index]));
  const names = new Map(options.map(option => [option.dataset.field, option.closest('label').querySelector('.fieldName').textContent]));
  const bitsKey = bits => bits.map(Number).join('');
  const rowsByBits = new Map(sample.rows.map(row => [bitsKey(row.bits), row]));
  const answer = (row, mode) => mode === 'scope' ? String(Number(row.scope)) : bitsKey([row.scope, row.warmup]);

  function flipped(row, index) {
    const changed = row.bits.slice();
    changed[index] = !changed[index];
    return rowsByBits.get(bitsKey(changed));
  }

  function witness(groups, kept, mode) {
    const omitted = sample.fields.flatMap((_, index) => kept.includes(index) ? [] : [index]);
    for (const group of groups) {
      for (const row of group) {
        for (const index of omitted) {
          const other = flipped(row, index);
          if (answer(row, mode) !== answer(other, mode)) return [row, other];
        }
      }
    }
    return null;
  }

  function paintWitness(pair) {
    const table = get('witness');
    table.replaceChildren();
    get('pair').hidden = !pair;
    if (!pair) return;
    const [left, right] = pair;
    function row(label, a, b) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = label;
      tr.append(th);
      for (const bit of [a, b]) {
        const td = document.createElement('td');
        td.textContent = bit ? '是' : '否';
        tr.append(td);
      }
      if (a !== b) tr.className = 'delta';
      table.append(tr);
    }
    for (const [index, field] of sample.fields.entries()) row(names.get(field), left.bits[index], right.bits[index]);
    row('允许显示分析', left.scope, right.scope);
    row('允许空闲预热', left.warmup, right.warmup);
  }

  function currentMode() {
    return modes.find(mode => mode.checked).value;
  }

  function render() {
    const kept = options.filter(input => input.checked).map(input => positions.get(input.dataset.field));
    const mode = currentMode();
    const groups = new Map();
    const answers = new Set();
    for (const record of sample.rows) {
      const signature = bitsKey(kept.map(index => record.bits[index]));
      if (!groups.has(signature)) groups.set(signature, []);
      groups.get(signature).push(record);
      answers.add(answer(record, mode));
    }
    const conflicts = [...groups.values()].filter(group => new Set(group.map(record => answer(record, mode))).size > 1);
    get('fields').textContent = kept.length;
    get('groups').textContent = groups.size;
    get('conflicts').textContent = conflicts.length;
    get('classes').textContent = answers.size;
    get('verdict').dataset.ok = String(conflicts.length === 0);
    get('summary').textContent = conflicts.length
      ? `有 ${conflicts.length} 组把不同答案合在一起。下面这两个状态只差一个未保留的字段。`
      : `同组输入的答案都相同。保留的 ${kept.length} 个字段足以区分当前问题的所有录制答案。`;
    paintWitness(witness(conflicts, kept, mode));
  }

  function selectFields(namesToKeep) {
    for (const option of options) option.checked = namesToKeep.includes(option.dataset.field);
    render();
  }

  for (const option of [...options, ...modes]) option.addEventListener('change', render);
  get('reset').addEventListener('click', () => selectFields(sample.initialFields));
  get('keepAll').addEventListener('click', () => selectFields(sample.fields));
  get('minimize').addEventListener('click', () => {
    const mode = currentMode();
    const needed = sample.fields.filter((_, index) => sample.rows.some(row => answer(row, mode) !== answer(flipped(row, index), mode)));
    selectFields(needed);
  });
  get('seal').textContent = sample.plan;
  render();
})();
