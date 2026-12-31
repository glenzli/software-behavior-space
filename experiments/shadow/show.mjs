import { join } from 'node:path';
import { cases, path } from './cases.mjs';
import { archive, json, load, refs, short, unpack } from './study.mjs';

const { results, desktop } = json(join(archive, 'summary.json'));
const { data } = load(archive);
const requested = process.argv[3];
const ids =
  requested === 'bridge'
    ? []
    : requested === undefined
      ? Object.values(results.scores.example)
      : [Number(requested)];
const log = console.log;
log('SBS · Shadow · 导出任务与单项重试');
for (const id of ids) {
  if (!Number.isInteger(id) || !cases[id]) throw Error('请输入 0 至 ' + (cases.length - 1) + ' 的路径编号');
  log('\n#' + id, path(cases[id]).join(' → '));
  for (const [n, ref] of refs.entries()) {
    const { before: b, after: a, accepted } = data[n].rows[id];
    log(
      short(ref),
      '任务',
      b.job,
      '目标',
      b.target,
      '标记',
      b.retryable ?? '无',
      b.listed ? '已列出' : '未列出',
      accepted === null ? '' : accepted ? '允许重试' : '拒绝重试',
      '→',
      a.target,
      '第' + a.attempt + '次',
    );
  }
}
if (requested === 'bridge') {
  const { rows } = unpack(archive, 'bridge', desktop);
  log('4e0d9225 · 可重试失败 → 重开 → 取消整单 → 以失败原因重试');
  for (const r of rows.filter(
    (r) => r.mode === 'soft' && r.reopen && r.gap === 'cancel' && !r.conflictFlag,
  )) {
    const place = { absent: '空路径', file: '文件', directory: '目录', dangling: '悬空符号链接' }[
      r.destination
    ];
    log(
      place,
      r.exists ? '存在' : '不存在',
      r.entry ? '目录项占位' : '目录项空闲',
      r.matches ? '来源一致' : '来源已变',
      r.listed ? '清单可见' : '清单不可见',
      '→',
      { rejected: '拒绝', occupied: '未领取', claimed: '已领取' }[r.outcome],
      r.rendered ? '已得到像素' : '未得到像素',
    );
  }
} else {
  const { transfer, scores, bridge } = results;
  log('\n旧规则沿用', transfer.valid + '/' + transfer.total, '· 重试结果变化', scores.admission, '条');
  log('8 条预算，轮数共', scores.rounds, '· 发现领取变化 / 找全三种场景 / 取得单变量反例对');
  for (const name of [
    'triples',
    'quads',
    'retryTriples',
    'retryQuads',
    'frozen',
    'input',
    'feedback',
    'paired',
  ]) {
    const s = scores.stats[name][8];
    log(name, s.admission, s.allContexts, s.pair);
  }
  log(
    '队列列出',
    bridge.listed,
    '次，桌面服务实际领取',
    bridge.claimed,
    '次，得到像素',
    bridge.rendered,
    '次。',
  );
  log('包含错误的调用参数、占用路径和变更过的来源，仅作分层对照。');
}
