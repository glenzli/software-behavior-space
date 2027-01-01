# 同一有序三值监控表达式跨语境验证（计划，尚未实施）

唯一两个独立 forbidden expressions，前提态/调用资格不变：

    K = eq(read(outcome,kind), lit(RETURN))
    B = eq(read(outcome,value), lit(true))
    Q_KB = and(K,B)
    Q_BK = and(B,K)

布尔 true 与整数1按已有 native canonical equality 不相等。顺序影响**读出诊断和是否有资格读值**，不改变源 relation。K-first 若 kind 非 RETURN，B 不进入；B-first 对 qualified RAISE 缺 value 为 U（而非 false，也非 source OPEN）。所有既有实际运行未知。不得用 old current/archived source 资格替代另一语言/合成 scope，禁止当前或 archive qualifier、parser、真实程序、Clang/native/Lean、benchmark。

## 1. 两个已有 authority owners，唯一 monitor 表达式

- Stage86 fixed archived typed-call generated reader `src/assessment/archived_generated_calls.py`: `replay()` 只跑 fixed Stage60 mathematical bridge (`buildRelation`, 不调用任何 source verifier)，`basis()` 重建五个 typed rosters；同封存 Stage86 proof 的基础 seal 精确匹配，各自保留 source/scope/semantic/qual/actor/action/point/relation/journal refs。独立 native requirement 使用同一 `forbidden`，原 clock `SERIAL_FUNCTION_CALL_COMPLETION`、`QUALIFIED_PARAMS_AND_EXIT_ONLY`，交原 `roster.assess`。确定本次 source scope 的 RETURN/RAISE 是 completed boundary 时，才能评价 terminal。OPEN 不计算谓词。
- Stage84 fixed synthetic normalized-statement reader `src/assessment/wave_goal_projection/synthetic_readout.py`: `replay()` 仅 Stage82 纯 mathematical check+明确 withdrawal，`basis()` 三个独立 synthetic views，与封存Stage84 proof 中各 basis seal 精确匹配。对三者各用原 `wave_chain_roster` 的现有 `ALL_ADMITTED_PAIR_COMPLETIONS`、where=`[lit,true]`、slots0,1、原 `SERIAL_FIXTURE_ACTION_COMPLETION`/ordered-pair observation；`forbidden` 为同一 Q_KB/Q_BK（不是同一 source/caller schema），交现有 `synthetic_readout.assessment`。不强制转换为 pure call roster，不假造真实 history/owner/persistent state。只有本 view 已 offer 且 `targetComplete` 的点有终态 role `kind` 和 `ret`。前缀 clock1+first OPEN 不能取旧 cached bool、不能评价目标；未 offer 仍 outside admitted domain、不是 source false return。Clock2只属于已完成这两个合成 boundary。

两路主判定仍由已有各自 scope owner 完成，没有新的聚合/规则解释器。共同数据接缝只是在 **已证明 terminal 完成** 后的极小 `outcome.kind/value` 观测：native typed-call outcome union 原样取用；Wave synthetic 从已验证 `roleValues.kind/ret/type` 构造仅本次 goal 的 outcome 观测对象（不是 source row，也不改变 owner/clock）。对完全相同的未改写 Q 调用既有纯 `src.feedback.monitor.evaluate`。已有 Wave projection 内部 alias 转换结果与此 canonical observation 的 native verdict/reason 必须精确相同。Stage86 的原 RAISE 对象不能填 `value`，只能保留不存在；Python int1 与 true 必须仍为 false。

最小实施只要一个固定相对路径实验 checker + frozen expected、report，不修改任何旧 owner、registry、native monitor 或建立新 provider。两次已有 archive mathematical replay（一个跨语言 Stage86，一个 Wave Stage84）共用对应已验证 basis。依赖和原 proof exact SHA/base seal before/after；拒绝任意 source/外层 scope 修改、任意表达式/执行器提交。若 Stage86 尚处私有冻结，等它被接受/发布再将 repo-relative pins 绑定到同字节正式 proof。或直接装载已独立核验的固定 proof basis、但必须清楚区分 evidence-only 与重新数学 replay；建议采用前者的 pure replay。不得重跑 archival/current source qualifier。无 shared writes，待 root 批准后才实现、另获测试窗口。

## 2. 实际监控读取的观测，而非另一解释器

现有 native evaluator 返回 `(truth,reason)`，没有读路径 trace。固定 checker 可以使用临时 instrumentation 包装现有 `src.feedback.monitor._evaluate` 的递归入口，仅当 `expr[0]=='read'` 时在**调用原函数**前后记录原 path、成功的 typed value（bool/int/str）、内部 `_Unresolved` 原 diagnostic；原异常原样重新抛出，其外层 `monitor.evaluate` 原样处理。所有其它节点直接调用原 evaluator；不实现 and/eq/contains/guard、无二次规则或补值。当 scope owner 返回了 main label 时，单独对此已资格化的 terminal outcome 用**同一未改写表达式**作该诊断运行，必须和已有 main verdict/reason 一致；临时 wrapper 在 finally 中恢复，不修改文件或原 owner。也可以用 stdlib `mock.patch.object` 实施该仅测试窗口的转发 spy。禁止把 native monitor 的实际返回值/异常换成 oracle。归档固定 28 complete 可逐点观测；合成 source class 已验证 kind/ret equality，可只在同一 view 的每个 complete cell 以代表值做访问 trace，再用原 exact member roster 扩展到每个成员，或逐点直接诊断（极小固定数学例）。记录清楚所报告的访问计数是**逻辑成员语义**，不是实际应用内存读写或加速计量；如采用 grouped 观测，应另记 trace run 数但不作性能声称。没有 target completion 的成员 trace 空，不能在其上额外运行 monitor。

每个输出：scope authority/identity, same existing request source clock/observation, pointRef, response evidence ref（native relationRef+journalRef；synthetic conditionalRelationRef+generatedPathRef+orderedPrimitiveTapeRef）, qualified target completion clock/prefix clock, first OPEN, classification, original diagnostic, monitor read trace in order. 不能丢弃未选/OPEN、异常值或不同 response refs，因为主 verdict 或 projected bool 相同。所有 response identity/phase/clock 必须 Q_KB vs Q_BK 不变；唯一允许变化 source invariant 不变的 monitor label/diagnostic/read sequence（Python exception B-first）以及完整布尔路径访问区别。Source OPEN 的原原因单独保留（不等于 U diagnostic）。

## 3. 独立期望已冻结

`EXPECTED.json` SHA74cf9cfd6ffebb18d864eaa2a79b962e9f5b5c6fabfa7754c89ee3d353685505，`SUMMARY.json` SHAfee35f35b32cd8bf78985d6c79d71c1db50b5827fdc2ff0fdd61586586d207ed。只静态读取 exact Stage51/54 original source receipts 作为 pure calls 的独立类型/固定 outcome；核对候选 Stage86 basis 的原 identity/response/clock（不使用 Stage86 任何目标输出）。Wave 由原 Stage72 252 input templates + Stage82 两个声明语义的独立算术规则（inline post-clear: !b 或 n=1；cached: !b；withdrawal: offered且 n=1为 source OPEN，否则 cached）产生期待，使用封存 Stage84 basis 只校准 scope和每点 identity/phase/response refs；不读取其旧目标结果。以简单预先固定的类型情况分析 Q_KB/Q_BK（RETURN strict bool/RAISE absent; OPEN no reads）给出每点精确 label/diagnostic/ordered attempted/read value/read status，按 pointRef 排序并封存各组 trace digest。没有调用 native monitor/Stage84/86 evaluator、compiler 或重新跑实验生成 oracle。完整 oracle 为1544个不同 scope/view point ×2，共3088个预期记录，以下表为独立汇总（U=UNKNOWN_OBSERVATION）。

| 作用域 | K-first | B-first | K-first attempted kind/value | B-first attempted kind/value；missing |
|---|---|---|---:|---:|
| Python orientation8 | 8PASS | 4PASS4U | 8/4 | 0/8；value missing4 |
| Python matrix1 | 1OPEN | 1OPEN | 0/0 | 0/0 |
| TS selection19 | 5BAD14PASS | 同左 | 19/19 | 5/19 |
| TS mixed3 | 1BAD2OPEN | 同左 | 1/1 | 1/1 |
| TS DOM1 | 1OPEN | 1OPEN | 0/0 | 0/0 |
| Wave synthetic inline504 | 160BAD192PASS152outside | 同左 | 352/352 | 160/352 |
| Wave synthetic cached504 | 88BAD264PASS152outside | 同左 | 352/352 | 88/352 |
| Wave withdrawn504 | 56BAD192PASS104OPEN152outside | 同左 | 248/248 | 56/248 |

Python K-first主 SAT、B-first UNKNOWN；已经完成的4 RAISE仍 clock1（有实际合格 source response 的**归档条件**含义，不是 current runtime），后者的 first read missing。TS selection/mixed 及三 Wave views 仍 UNSAT（残余 OPEN不消除已条件 BAD）；matrix/DOM 仍 UNKNOWN。Python正常 value1在 strict compare 等true为false。Wave source OPEN仍 prefix1,target null；所有152未 offer outside、clock null。不把 terminal value 缺字段的 U、source OPEN、missing offer、普通 false 四种状态混淆。

验收机读取冻结 expected 仅在全部 generated verdict+typed observation+trace 生成之后，逐点比较每个 class 和 trace digest、source/response/clock identity，分类/attempt/qualified/missing counts一致；不能只比主状态。必要负控：修改 RAISE 补 `value:false` 或把 integer1 当 bool true 都需拒绝（scope/identity/readout mismatch）；把任一 OPEN cached bool 当完成、漏未 offer、把 Wave合成身份拼为 Python source、合并两相同 bool不同 journal refs 均拒绝；提前交换 native AND 或按字面集合只问最终 T/F 不得通过。实际 source runtime/actual rows 仍 UNKNOWN/0；无 source authority 增加。冻结 oracle/hash 和完整 plan 后，待批准再进行 scoped implementation/一次独立验证，不作通用语言/IR 承诺。
