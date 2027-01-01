import assert from 'node:assert/strict';
import { anchorsFor } from '../../assurance/check.mjs';
import { published, verifyBundle } from '../../assurance/engine.mjs';
import { historyContext } from '../../region/history/model.mjs';

const moves = ['keys', 'metadata', 'edit'];
const modes = [['ok', 'normal'], ['before', 'fail'], ['after', 'notifyFail']];
const from = { n: 3, i: 1 };

export function checkHistoryWitnesses() {
  const directory = published('history');
  const anchors = anchorsFor('history', directory);
  assert(anchors.plan && anchors.run && anchors.audit, '缺少 History 的独立归档摘要');
  const { plan, audit } = verifyBundle(directory, 'history', anchors);
  const versions = audit.stages.map(stage => {
    const context = historyContext({ revision: stage.revision, moves, environments: modes.map(([, env]) => env) });
    assert.equal(context.source.plan, plan.seal, '交叉对照的来源计划不同');
    assert.deepEqual(context.source.files, stage.extraction.sources, '交叉对照的源码对象不同');
    const recorded = new Map(stage.rows.map(row => [row.id, row]));
    let paired = 0;
    let keysNormal;
    for (const move of moves) for (const [clone, environment] of modes) {
      const id = `rewound-${move}-${clone}`;
      const row = recorded.get(id);
      assert(row?.observed && row.reading === 'new', '独立冷跑缺少原件场景 ' + id);
      assert.deepEqual(row.input, { prefix: 'rewound', draft: move, clone }, '原件前缀或动作脚本不符');
      const { observed } = row;
      const { push, beforeCanRedo, canUndoAfterPush, canRedoAfterPush, cursorAfterPush, lengthAfterPush,
        pushCloneCalls, noticeCount } = observed.facts;
      const { machine } = context;
      const replay = machine.step(from, move, environment);
      const observation = { beforeCanRedo, canUndo: canUndoAfterPush, canRedo: canRedoAfterPush,
        n: lengthAfterPush, i: cursorAfterPush, exit: push, calls: pushCloneCalls, notices: noticeCount, events: observed.events };
      assert.deepEqual(observation, { beforeCanRedo: machine.observe(from).canRedo, ...machine.observe(replay.state), ...replay.state,
        exit: replay.exit, calls: replay.calls, notices: replay.events.length, events: replay.events }, `${stage.revision} ${id}`);
      if (move === 'keys' && clone === 'ok') keysNormal = { id, ...observation };
      paired++;
    }
    return { revision: stage.revision, paired, keysNormal };
  });
  return {
    status: 'verified', plan: plan.seal, audit: audit.seal, from: 'n3i1', rows: versions.reduce((sum, row) => sum + row.paired, 0), versions,
    scope: '第十七期回退过的合成项目与本期普通两键夹具，只对照这一次操作的公共模型观察。',
    compared: ['beforeCanRedo', 'canUndo', 'canRedo', 'n', 'i', 'exit', 'calls', 'notices', 'events'],
    unverified: ['原件完整快照、身份及后续返回值', '首项容量淘汰', '任意载荷的跨期可替换性'],
  };
}
