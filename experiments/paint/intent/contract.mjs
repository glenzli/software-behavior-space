// Human-authored, provisional acceptance model. The collector never imports this file.
// The input bits describe a fixture, independent of a button's own disabled expression.
export function expectation(bits, exists) {
  if (!Number.isInteger(bits) || bits < 0 || bits > 15) throw Error('one parent expected');
  const editable = bits === 0;
  return { editable, create: editable && !exists, allowLoad: exists };
}
export const obligations = [
  {
    id: 'M1',
    title: '允许编辑时，普通点击应进入目标蒙版，缺失时创建',
    actions: ['编辑蒙版/添加蒙版', '编辑蒙版'],
    depends: ['locked', 'visible', 'mask', 'parentHidden', 'parentLocked'],
  },
  {
    id: 'M2',
    title: '受限时不进入、不写层，也不把普通编辑显示为可用',
    actions: ['编辑蒙版/添加蒙版', '编辑蒙版'],
    depends: ['locked', 'visible', 'mask', 'parentHidden', 'parentLocked'],
  },
  {
    id: 'M3',
    title: '保留已有蒙版的只读载入，不改图层',
    actions: ['编辑蒙版', '载入选区'],
    depends: ['mask', 'selection', 'locked', 'visible'],
  },
  {
    id: 'H1',
    title: '一次撤销恢复操作前的图层投影，重做恢复操作后投影',
    depends: ['layers', 'undoLabel', 'redoLabel'],
    actions: ['撤销', '重做'],
  },
  {
    id: 'F1',
    title: '清单与重新打开的图层投影一致',
    depends: [
      'layers',
      'mask',
      'feather',
      'locked',
      'visible',
      'opacity',
      'blendMode',
      'name',
      'isolation',
    ],
    actions: [],
  },
];

export function check(t) {
  const e = expectation(t.bits, t.mask);
  if (t.route === 'meta')
    return { M3: t.offered && t.loaded === e.allowLoad && !t.layerWrite && !t.active };
  return e.editable
    ? { M1: t.offered && t.q.value && t.layerWrite === e.create }
    : { M2: !t.offered && !t.active && !t.layerWrite };
}

export function decide(version) {
  const failures = Object.fromEntries(
    obligations.map((o) => [o.id, { trials: 0, failures: 0, example: null }]),
  );
  function record(id, ok, path) {
    const item = failures[id];
    item.trials++;
    if (!ok) {
      item.failures++;
      item.example ??= path;
    }
  }
  for (const t of version.matrix)
    for (const [id, ok] of Object.entries(check(t))) record(id, ok, [...t.path, t.id]);
  for (const r of version.carry) {
    record('H1', r.before !== r.expected && r.before === r.undo && r.redo === r.expected, r.path);
    record('F1', r.manifest === r.expected && r.decoded === r.expected, r.path);
  }
  return failures;
}

// Counterfactual routing only. No alternate Paint build is run.
export function routing(matrix) {
  const cases = matrix.filter((t) => t.route === 'row');
  if (!cases.length) return null;
  const result = {};
  for (const policy of ['current', 'disableBoth', 'split']) {
    let requiredLost = 0,
      unanswered = 0,
      readLost = 0;
    for (const t of cases) {
      const meta = matrix.find((m) => m.route === 'meta' && m.bits === t.bits && m.mask === t.mask);
      if (!meta) throw Error('missing paired load');
      const { editable } = expectation(t.bits, t.mask);
      const edit = t.offered && (policy === 'current' || editable);
      const load = meta.offered && (policy !== 'disableBoth' || editable);
      if (editable && !(edit && t.q.value)) requiredLost++;
      if (edit && !t.q.value) unanswered++;
      if (meta.loaded && !load) readLost++;
    }
    result[policy] = { cases: cases.length, requiredLost, unanswered, readLost };
  }
  return result;
}
