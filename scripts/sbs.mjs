import { archive, readData, readJSON } from '../experiments/paint/discovery/storage.mjs';
import { decide, obligations, routing } from '../experiments/paint/intent/contract.mjs';
import { panel, rowButton } from '../experiments/paint/discovery/queries.mjs';
import { hash } from '../experiments/paint/load.mjs';
import { vocabulary } from '../experiments/paint/intent/evolution.mjs';

const args = process.argv.slice(2);
const flag = args.find((a) => a.startsWith('--ref='));
const [cmd = 'mask', ...rest] = args.filter((a) => a !== flag);
const name = flag?.slice(6) ?? 'worktree';
const { findings, changes } = readData(archive, 'index.json.gz');
const index = findings.findIndex((s) => s.ref === name || s.ref.slice(0, 7) === name);
if (index < 0)
  throw Error('选择版本 ' + findings.map((s) => s.ref.slice(0, 7)).join(' / ') + ' / worktree');
const v = findings[index];
const raw = readData(archive, readJSON(archive, 'manifest.json').inputs[index]);
const results = decide(raw);
const log = console.log;
const show = (path) => path?.join(' → ') ?? '尚无路径';
const list = (values) => (values?.length ? values.join('、') : '无');
const actions = v.inventory.actions;
log('SBS · Paint', v.ref, '· 组件实验 · 验收口径待产品确认');
function promise(o) {
  const { trials, failures, example } = results[o.id];
  log(o.id, o.title, '·', trials ? trials + ' 项中 ' + failures + ' 项不符' : '未检查');
  if (example) log('  反例', show(example));
}
function action(key) {
  if (!Object.hasOwn(actions, key)) throw Error('可查动作 ' + list(Object.keys(actions)));
  const a = actions[key];
  log(key, a.file + ':' + a.line, '·', a.guard || '无局部禁用条件', '·', a.handler);
  if (a.implementation)
    log(
      '  回调',
      a.implementation.file + ':' + a.implementation.line,
      ...a.implementation.guards.map((g) => g.expression),
    );
  log('  用例', show(a.firstChange));
  log('  普通探测', a.observed, '次，图层序列化值改变', a.writes, '次');
  for (const [title, q] of [
    ['入口', v.access.rules[key]],
    ['写层', v.writes.rules[key]],
    ['进入编辑', v.entry[key]?.fit],
  ]) {
    if (!q) continue;
    log(
      '  ' + title,
      q.table ? list(q.table.features) : '训练冲突',
      '· 留出正确',
      q.compact.correct,
      '错',
      q.compact.wrong,
      '未知',
      q.compact.unknown,
    );
  }
  if (key === rowButton && v.acceptance.extension)
    log('  补测后', list(v.acceptance.extension.final.table?.features));
  log('  伴随变化', list(a.fields));
  const witness = raw.carry.find((r) => r.action === key);
  if (witness)
    log(
      '  H1 / F1',
      show(witness.path),
      '→ 撤销 → 重做，另读工程清单及回读文档',
      witness.bytes.slice(0, 12),
    );
  for (const o of obligations.filter((o) => o.actions.includes(key))) promise(o);
}
function impact(key) {
  if (!key) throw Error('指定一个状态字段，例如 visible');
  const match = (k) => k.toLowerCase().includes(key.toLowerCase());
  const read = [],
    write = [];
  for (const [name, a] of Object.entries(actions)) {
    const fields = [
      v.access.rules[name],
      v.writes.rules[name],
      v.entry[name]?.fit,
      name === rowButton ? v.acceptance.extension?.final : null,
    ].flatMap((r) => r?.table?.features ?? []);
    if (
      [a.guard, ...a.when, ...fields, ...(a.implementation?.guards ?? []).map((g) => g.expression)].some(
        match,
      )
    )
      read.push(name);
    if (a.fields.some(match)) write.push(name);
  }
  log('匹配字段', list(Object.keys(raw.fields).filter(match)));
  log('曾伴随字段变化', list(write));
  log('守卫或已学规则提及', list(read));
  for (const o of obligations.filter((o) => o.depends.some(match))) promise(o);
  const cases = raw.carry.filter((t) => [...write, ...read].includes(t.action));
  for (const r of cases.slice(0, 4)) log('  重验 H1 / F1', show(r.path));
  log('这是优先复测范围，未命中仍可能受影响。');
}
async function replay(path) {
  const { driver } = await import('../experiments/paint/discovery/driver.mjs');
  const { snapshot, compiler } = await import('../experiments/paint/discovery/source.mjs');
  const repo = snapshot(v.ref);
  if (compiler().sha !== readJSON(archive, 'manifest.json').typescript.sha) throw Error('编译器已变化');
  for (const [file, sha] of Object.entries(raw.source.files))
    if (hash(repo.read(file)) !== sha) throw Error('源码已变化 ' + file);
  const d = driver(repo);
  let at = d.replay([]);
  function print(label) {
    const app = at.observed.App;
    log(
      label,
      JSON.stringify({
        选中: app.layer?.name,
        锁定: app.layer?.locked,
        可见: app.layer?.visible,
        父级隐藏: app.parentHidden,
        父级锁定: app.parentLocked,
        有蒙版: !!app.layer?.mask,
        编辑中: !!app.activeMaskEdit,
        载入选区: !!app.selection,
      }),
    );
  }
  print('初态');
  for (const op of path) {
    const id = op.replace(/^⌘/, '');
    const a = at.controls.get(id);
    if (!a) throw Error('未出现 ' + id + '，可见入口 ' + list([...at.controls.keys()]));
    if (a.disabled) {
      log(id, '已禁用，停止');
      break;
    }
    at = d.step(at, id, { metaKey: op.startsWith('⌘') });
    print(op);
  }
  repo.provenance();
}

switch (cmd) {
  case 'mask': {
    for (const o of obligations) promise(o);
    for (const key of [panel, rowButton]) {
      const a = actions[key],
        r = v.entry[key];
      if (!a || !r) continue;
      log(key, a.file + ':' + a.line, '· 短路径解释', list(r.fit.table?.features));
      if (r.train.example) log('  自动反例', show(r.train.example));
    }
    const e = v.acceptance.extension;
    if (e) {
      log(
        '深入父子关系后',
        list(e.final.table?.features),
        '· 双层组正确',
        e.final.compact.correct + '/' + e.final.compact.total,
      );
      log('图层行的设计推演，第一行来自实测，另两行仅改变入口分派');
      for (const [id, r] of Object.entries(routing(raw.matrix)))
        log(
          { current: '原样', disableBoth: '整体禁用', split: '分开编辑与载入' }[id],
          '可点但未进入',
          r.unanswered,
          '丢失已有载入',
          r.readLost,
          '丢失应有编辑',
          r.requiredLost,
        );
    }
    break;
  }
  case 'action':
    action(rest[0]);
    break;
  case 'impact':
    impact(rest[0]);
    break;
  case 'diff': {
    const c = changes[index - 1];
    if (!c) throw Error('最早样本没有前驱');
    log('上一快照', c.from);
    const previous = readData(archive, readJSON(archive, 'manifest.json').inputs[index - 1]);
    const ablation = vocabulary(previous, raw);
    if (ablation?.restricted.unresolved) {
      log('旧字段无法区分以下蒙版路径');
      for (const r of ablation.restricted.unresolved) log('  ', show(r.path), r.value ? '进入' : '未进入');
      log(
        '新规则所需的新增字段',
        list(ablation.additions),
        '· 留出正确',
        ablation.augmented.compact.correct + '/' + ablation.augmented.compact.total,
      );
    }
    log('新绑定', list(c.added));
    log('不再绑定', list(c.gone));
    log('源码线索变化', list(c.edited));
    log('共同前缀', c.commonPaths, '条');
    for (const r of Object.values(c.changed))
      log(show(r.path), r.before, '→', r.after, '写层', r.wroteBefore, '→', r.wroteAfter);
    log('旧规则在新输入上，正确', c.transfer.correct, '错', c.transfer.wrong, '未知', c.transfer.unknown);
    break;
  }
  case 'list':
    log(list(Object.keys(actions)));
    break;
  case 'replay':
    await replay(rest);
    break;
  default:
    throw Error('mask | action | impact | diff | list | replay [--ref=a506f02]');
}
