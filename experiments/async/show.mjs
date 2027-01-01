import { evidence, read } from './archive.mjs';
import { history } from './replay.mjs';
import { blocked } from './challenge.mjs';
import { anchor } from './update.mjs';
import { words } from './cases.mjs';
const [value, word] = process.argv.slice(3);
const saved = read(evidence, 'summary');
if (!value) {
  console.table(
    saved.rows.map((row) => ({
      提交: row.n,
      不宜恢复: row.held.byPolicy.always.unsafe,
      仅看空闲错放: row.held.byPolicy.idle.unsafe,
      学习后错放: row.held.byPolicy.learned.unsafe,
      实测动作: row.incremental.actions,
      同版重建: row.rebuild.actions,
      错边: row.errors.all,
    })),
  );
} else {
  const n = Number(value);
  if (!saved.rows.some((v) => v.n === n)) throw Error('expected 352, 353, 493, 559 or 651');
  for (const tick of history(evidence, { until: n })) {
    if (tick.v.n !== n) continue;
    const { graph, model } = tick.result;
    console.log('用于区分后续的候选', model.selected, '阻止恢复的条件，任一成立', model.rule);
    console.table(
      model.witnesses.map((w) => ({
        历史一: w.words[0],
        历史二: w.words[1],
        区分字段: w.split.join('、'),
      })),
    );
    if (word === undefined) continue;
    const trial = [...tick.result.training, ...tick.actual.trials].find((t) => t.word === word);
    const id = words.indexOf(word);
    if (trial) {
      console.table(
        trial.route.map((f, i) => ({
          操作: i ? 'PFPFP'[i - 1] : '检查点',
          原件忙: f.ui.busy,
          恢复后忙: trial.restored[i].ui.busy,
          原件查询: f.ui.query,
          恢复后查询: trial.restored[i].ui.query,
          原件事件: i ? f.events : '',
          恢复后事件: i ? trial.restored[i].events : '',
        })),
      );
    }
    if (id >= 0) {
      const frame = graph.frames[id];
      console.log('活动任务', frame.task, '待处理', frame.cp.pending_query_ ?? '无');
      console.log(
        '直接恢复',
        !blocked(frame, model.rule),
        '最近可恢复前缀',
        words[anchor(id, graph.frames, model.rule)] || '初态',
      );
      console.log('最后一步的更新记录', graph.proof[id]);
    } else if (!trial) throw Error('prefix was not exercised');
  }
}
