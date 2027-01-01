import { read } from './archive.mjs';
import { query, formula } from './query.mjs';
import { schema, checkUpdate } from './partition.mjs';
const { study: s, inputs, proof } = read();
const [mode = 'summary', arg, detail, ...extra] = process.argv.slice(3);
if (extra.length) throw Error('too many arguments');
switch (mode) {
  case 'store': {
    const answer = query(inputs.programs.store, arg, detail);
    if (answer.kind !== 'computed') {
      console.log(answer);
      break;
    }
    console.log(
      '持久化 · 恰好',
      answer.n,
      '步，每步从',
      answer.choices,
      '中任选一个合法动作。终态是否有待处理操作？',
    );
    console.log(answer.shapes, '种起始形状，', answer.classes, '个行为类，', answer.products, '次关系合成');
    console.log(
      '从空状态出发',
      answer.fromEmpty.map((b) => (b ? '可能有' : '可能没有')).join('，') || '无合法路径',
    );
    for (const [k, title] of Object.entries({
      may: '存在一条满足',
      must: '有路径且全部满足',
      unreachable: '无合法路径',
    }))
      console.log(title, answer[k].count + '/' + answer.shapes, '  ', formula(answer[k].terms));
    console.log(
      '动作',
      Object.entries(schema.actions)
        .map(([k, v]) => k + '=' + v)
        .join('  '),
    );
    break;
  }
  case 'diff': {
    const update = checkUpdate(inputs.programs.store, inputs.trial.ir);
    console.log(
      '首次发现失效求值',
      update.attempt.evaluated,
      '次。修正后重算',
      update.work.evaluated,
      '/',
      update.total,
      '个模型状态与动作组合。',
    );
    const { effect, split, unchanged, example } = s.parameters;
    console.log(
      '受控变体 · 原有',
      unchanged,
      '条观测无差异。需拆分',
      schema.actions[split.op],
      '参数是否等于',
      split.literal,
    );
    console.log('立刻可见', formula(effect.immediate));
    console.log('某个共同后续可见', formula(effect.eventual));
    console.log('最少追加动作数与起点数', effect.counts);
    console.log('Z 表示传入分界值。下例每帧中间七位的末位为待办标记。');
    console.log(example);
    break;
  }
  case 'ir': {
    const program =
      arg === 'allocator'
        ? inputs.link.actual.issuer
        : arg === 'changed'
          ? inputs.trial.ir
          : inputs.programs[arg];
    if (!program || !Object.hasOwn(program.methods ?? {}, detail))
      throw Error('用法 behavior ir mask|store|changed|allocator <方法名>');
    console.log(JSON.stringify(program.methods[detail], null, 2));
    break;
  }
  case 'mask':
    console.log('AF 完成原请求。此后 A 复用旧号，D 重送旧回调，X 重置上下文。');
    for (const [k, v] of Object.entries(s.tails))
      for (const [policy, r] of Object.entries(v.results))
        console.log(
          k,
          policy,
          r.rounds.map((x) => x.graph.rows.length).join(' → '),
          r.word ? '见证 AF' + r.word.join('') : '有限模型已排除',
        );
    console.log('接入真实分配函数的实验夹具中 A 改为申请新号，R 人为重置计数器。');
    console.table(s.linked.classes);
    break;
  case 'proof':
    console.log('以下为已存档的 Lean 结果。用 npm run verify:behavior -- --lean 重新检查。');
    console.log(JSON.stringify(proof, null, 2));
    break;
  case 'summary':
    console.table(
      Object.entries(s.observations).map(([name, v]) => ({
        对象: name,
        原生记录: v.words,
        核对步数: v.steps,
        未知方法: v.unknown.length,
        分支结果: v.seen + '/' + v.irBranchOutcomes,
      })),
    );
    console.log('已证 · 投影与复用定理，同一计数器的任意有限后续拒绝重复回调。');
    console.log(
      '计算 · 持久化的不同观察',
      Object.values(s.store.levels)
        .map((x) => x.size)
        .join(' → '),
    );
    console.log('实测 · 跨语言夹具', s.linked.words, '条。重置计数器为人工条件。');
    console.log('未知 · 完整服务寿命、线程时序、翻译正确性。');
    console.log('可用查询  store [步数 [动作集合]] | diff | mask | proof | ir <对象> <方法名>');
    break;
  default:
    throw Error('unknown behavior query');
}
