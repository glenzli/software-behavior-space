# 有序合取的前缀证书与增量接续（固定归档/合成数学验证计划）

本计划遵循已发布 `docs/qualified-role-readout.md` 命题1和增量推论：固定相同合格源/视图/输入-响应身份/门控/角色合同，原 F/U 停下点和先前缺读诊断保留，只对 $T_P$ 追加 Q，且必须成为同一细响应上的联合约束。目标是逐点语义正确性、证据作用域和 first-read/skip 保持，不测速度，不做性能包装。不调用任何 source checker、当前或 archive parser、原程序、app/native/Clang/Lean；不改 shared code、Stage84/86/87 owners 或 registry。本阶段只有计划和独立静态 arithmetic oracle，未执行任何测试。

## 1. 三类有实际解释的独立条件需求

仅试验给定约束，不宣称这些条件本来就是用户的软件业务契约。使用同一数学接续 $P\land_{ord}Q$，各 source owner 保持已许可的 typed observation。

- **Python orientation**：P=`outcome.value != params.libraw_orientation`，筛出实际改变原 orientation 的正常值（RAISE 仍完整退出，但缺该返回值导致 U）。Q=`not contains([[0,1]], array(params.libraw_orientation,outcome.value))`，即 remap 后的 (input,value) 未列入此次独立允许清单。目的：检查实际 remap 是否符合给定批准映射，不仅复述 kind/bool；新增 eager typed pair membership。正常返回 x0→1、x5→8 为 P 真，x3→3,x6→6 为 P 假，4个 RAISE 是明确字段 ABSENT 的 native U(clock1)。追加只访问 x0/x5；x0获准，x5条件反例。matrix 未获资格保持 OPEN，非一次 U 读。另一个独立固定 control tail `eq(read(outcome.exception.message),lit('absent-on-qualified-normal-return'))`，只进入两个 P 真正常点→两处新缺读 U_Q；P 的4个 RAISE 旧缺 value 仍保留，x3/x6 P false 不读取异常消息，合计2PASS6U。此控制不增加/撤回任何 source premise，只检验 U_P/U_Q 与 first read。
- **TS selection**：P=`outcome.value == true`（精确 bool），Q=`not contains(['select','lasso','mask'], params.tool)`，即一次独立声明的“只允许普通 selection，不允许图像 selection”约束。P 真5点，Q 真仅 wand/range 两点。mixed 只有 select 一个完整点，追加 Q 变 PASS，仍2OPEN，主判定从 prefix UNSAT 变 UNKNOWN 而非 SAT；DOM 仍OPEN。不是 actual Tool 域扩展或真实 UI 约束。
- **合成 Wave inline/cached/clear-withdrawn**：P=`outcome.value == false`，Q=`outcome.clearExpressionCount != 0`，即在此次独立约束下不允许执行过 clear 表达式但返 false。恰能辨别 cached 先读 old vector 的72点（正常完成，clear 表达式出现），inline 无此反例；clear response/frame 被撤的104点未完成、不得看 cached bool 或推 clear count。Q 是原合格源级 clear-expression occurrence count，不是 physical 写次数/真实操作。只读已建 typed outcome role `kind/ret/type/clear`，无需假造 concrete vector 或 Wave 为 Python single-call roster。目标 pair clock2 已完成才能读；prefix clock1 不等于目标完成。每个 view 152 unoffered outside admitted domain。

这三类 P/Q 是明确固定完整 native syntax。需在追加之前独立验证 full req grammar、goal/clock/observation、scope/role 支持（Wave 仍保留现有 `core.compile_monitor` 保守语法及必要角色准入，不顺便放宽其 unsupported readonly semantics）；不能因 T_P 为空容纳不合格 DSL。若新 role 未获资格，只能按现有 owner refinement/缺读语义处理，不把 unqualified 伪装成已证明 absence。当前固定 Q 都在现有获准 observation；Python control selected normal RETURN 上异常字段的缺失由 typed union 已证 ABSENT。

## 2. 薄接续证与执行边界

复用 Stage87 现有固定依据；Stage86 `replay/basis`→既有 `roster.assess` 对 pure calls，Stage84 `replay/basis`→`synthetic_readout.assessment` 对 synthetic Wave，各独立钟/名册。在一个固定数学事务，重新执行上述两个**纯数学** replay（无 current/archive source checker），核对固定原证明的 exact basis seals、原 Stage87 response ledger identity 和原依赖 bytes。相同谓词 P 用现有 owner 完整评估，native monitor forwarding spy（仅逻辑 read、原函数执行全树、无新 evaluator）核对所有已完成点的 P 真/假/U、第一诊断、有序 reads；未进入相位源点不执行。生成一个内部独立核验前缀证。

```
PrefixCertificate { source/view/authority/basisRef, typed clock+observation, P requirementRef+exact expression, complete source phase/member ledger digest,
  evidence/roles/response identities, per-member prefix (phase,T/F/U, first diagnosis, ordered trace), exact T member list,
  source OPEN/outside/prefixClock/targetClock unchanged, native owner resultRef, tools/receipt pins, seal }
```

此证不接收任意 wire/自封印或第三方执行器。attachment 负责独立检查同一 source/view/authority/basis/clock/goal/observation、P 规范完全相同、all member IDs+weight+phase+response/role environment identity 不变、依赖无漂移；只有形如 `[and,P,Q]` 的末尾追加才可接续（不能交换 AST 顺序或修改 P）；拒绝不合格或新增/撤回旧 evidence。内部刚计算真实 P 的句柄即可安全复用；若另一个独立 checker 读外部 prefix receipt，需用固定 owner 重算 P 或独立保存可信核验，selfseal 不授权。无需对真实当前源码 requalification。

追加算法只作有序分区接续，不执行/解释 native DSL 之外的源逻辑：

- source phase OUTSIDE/OPEN：完整原标签/clock/prefix+firstOpen+identity 保留，不求 P 或 Q；
- P 真/假/U 是已进入完整目标的逻辑结果（native forbidden 的 BAD/PASS/U 分类），P=F/U 时 Q skipped，保留原 first diagnostic/read trace。不因 Q 可能 F 而补真或修复 U；
- P=T 时使用同一个 native `monitor.evaluate(Q, original qualified observation)`, 同一 forwarding spy 记录实际 native logical read-success typed value/missing exception，原 diagnostic 传递。最终 T/F/U 等于新 Q；ordered trace=原 P trace concat 新实际 Q trace，Q 只在这些点进入。没有第二个 monitor evaluator，P result 和 native tail result 都不能来自独立 oracle。

接续证 `{prefixSeal, same basis/member/scope refs, Q expressionRef, entered T identities, actual Q partition/diagnosis/reads or explicit skip, combined classification/ordered trace, immutable clocks/firstOpen/response ledger, resultRef}`。精确保留每个细响应的 pointRef/responseRef/journalRef/location/view 与资格。即使 Q 所需值相同也不将两条源响应重新组为一个具体 witness。原 owner只读一部分 roles 的情况，须保留获证原细关系或按该 guard 证恢复新角色；仅留计数不足以联合接续。

完整独立验证：在原相同 authority/phase 上让各已有 owner 对 `[and,P,Q]` 原生完整重算，使用同一 unmodified native monitor 对每个 qualified terminal 的完整表达式作 forwarding trace（仅为这个正确性对照），比 incremental 合并逐点 T/F/U、精确第一诊断、ordered actual reads/skip、真实响应身份、target/prefix clock、source OPEN/缺 offer等，一致才允许签 seal。全域覆盖和 primary verdict 用原 owner result 对照（不新造 verdict engine 或隐藏性能评测）。对一切已停止点验证 Q 没有被增量调用；不能为了检测跳过而先求该 Q 的 oracle 或 native truth。完整 replay 的本次验证成本与日后的前缀 receipt 使用概念分开，此实验不做任何测时/速度收益声称。源未进入点全部保留。

## 3. 独立 oracle 已先冻结

`EXPECTED.json` SHA0e77c71f03a1ac259ab1b1386243c551c5422e8f1f7124654157aa5de57fe561，`SUMMARY.json` SHA7c9b76a3919eabded034b148350b3aa11bb2f70f8fae3f17756b9948f5af0d9c。直接读取固定 Stage51/54 typed source outputs、Stage72 input templates + Stage82 独立语义 arithmetic、Stage87 已封存的 source/response/clock identity ledger（不使用旧 goal result），独立静态 case analysis 产生1544个 point 的 prefix phase/result/trace、tail entered/skip/trace、combined outcome；包含 per-member exact response/role observation 与 aggregate hash。无 native/monitor evaluator 或源检查运行。Wave clear occurrence 独立由 n=1 的 active clear branch 决定，未完成104点仍没有目标。另冻结8点 fixed Py U_Q control及 data-only TT/FF vs TF/FT 共同细响应示例；两关系 P/Q marginals 1/1 相同，联合 T 数必须分别1、0，若以 input x 代替共同 response身份即反例。此 illustration 不是新 source row。

| Scope | P 真/假/U；门控 | 新 Q 进入点：T/F/U | P∧Q full T/F/U；门控 | primary |
|---|---|---|---|---|
| PY8 | 2/2/4 | 1/1/0 | 1/3/4 | UNSAT |
| PY matrix1 | 0/0/0 +1OPEN | 0 | 1OPEN | UNKNOWN |
| TS19 | 5/14/0 | 2/3/0 | 2/17/0 | UNSAT |
| TS mixed3 | 1/0/0 +2OPEN | 0/1/0 | 0/1/0 +2OPEN | UNKNOWN |
| TS DOM1 | 1OPEN | 0 | 1OPEN | UNKNOWN |
| Wave inline504 | 192/160/0 +152outside | 0/192/0 | 0/352/0 +152outside | SAT |
| Wave cached504 | 264/88/0 +152outside | 72/192/0 | 72/280/0 +152outside | UNSAT |
| Wave withheld504 | 192/56/0 +104OPEN+152outside | 0/192/0 | 0/248/0 +104OPEN+152outside | UNKNOWN |

U_Q control Python unchanged P：2新 reached U，4旧 U，2 F；combined UNKNOWN6U2PASS。旧4 RAISE clock1和新两个正常 RETURN clock1的 U 不是 source OPEN；旧 first missing `outcome.value`、新 first missing `outcome.exception.message` 区分。真实 runtime、actual source qualification均 UNKNOWN/unchanged。此术语 P/T 表示 forbidden 真，不是实际 source 安全成立；最后主判定由完整 native all-declared/admitted goal。

## 4. 验收与负控

一个固定 repo-relative 小 experiment checker，复用既有 Stage86/84 pure replay + Stage87 研究只读 forwarding 思路（旧 owners 不修改，至多独立 trace helper 在实验目录内），固定 expected oracle；两次纯数学 source replay 各一次，不重跑 source checks。明确只在 P T 求 Q，独立 full native 对照另外一次完整谓词评估，不是对 source 程序执行。与先冻结 per-point ledger 完全相等而非 aggregate only；public checker 可能输出 compact prefix/extension receipts及 member+trace digests，足以重复核验。负控：

1. 原 source basisRef/authority/semantic/tool pin、source point/response/journal ID、P expr 改动、原 P 前缀重排或删去覆盖成员（元数据重新封印）拒绝；尤其 Wave cached → withdrawn **同 sourceRef/scopeRef 但 viewRef/evidence/member outcomes 变化** 必须拒绝继承旧 P，OPEN 不能拿缓存 false获得 Q 或 BAD。
2. Python 型别 int/False、已证 ABSENT 与 phase-not-entered 不混为一谈，P_U 后假 Q 不消去旧诊断，P_F 后缺读 Q 不被访问；unsupported 完整需求语法即使 T_P 空也拒绝。
3. 两次 source scope有同输入或同bool但不同响应 refs，不能以边缘计数/params only合取；上面 TT/FF–TF/FT illustration 对照、交换相同返回点 journal/row ID 必拒绝。不靠等值复用见证。
4. 新 source/type/role/caller 未资格化时除显式 refinement/UNKNOWN 外不产生目标。无实际探针/程序执行、无 source qualifier/parser、无新的 actual/runtime/源证转移。

仅在 root 审批计划后进行私有实现，另申请一个固定数学 test slot。无性能分析，不触及其它暂停路径。
