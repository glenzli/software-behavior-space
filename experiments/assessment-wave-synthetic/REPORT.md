# 阶段84 · 独立需求直接消费合法合成语义变体

[固定合成语义入口及边界](../../docs/ssa-statement-goal-readout.md)。不是新源码、AST 或真实运行资格；Stage81 归档 Wave 的 source witness 与 Stage82 两个明确独立的合成数学 fixture 一律区分。此期从同一个经过现有 Stage82 checker 重放的 statement proof 推导三种作用域的固定完整输入名册（每种 504 点，合计1512个不同点引用，和原 Stage72 504个点引用不相交）。把同一组独立需求交给现有 term-role/monitor syntax/three-valued evaluator，不调用硬编码原公式、原 native source roster/expander，也不读取旧预期目标结果。每个需求精确分割504点（18个需求×view，共9072个判断点），保留合成 proof references、条件反例、缺失 offer 与 first OPEN。不是运行这些应用或对其发布安全声明。

**表中的分类均为声明的合成语义**，未选择点不列入表内。

| 需求 | baseline | cached variant | variant clear authority withdrawn |
|---|---|---|---|
| G1 一读+旧 retired 非空，admitted | 72 PASS、72 outside，SAT | 72 BAD、72 outside，UNSAT | 72 OPEN、72 outside，UNKNOWN |
| G1 任意正读数+非空，admitted | 72 PASS、192 BAD、72 outside，UNSAT | 264 BAD、72 outside，UNSAT | 192 BAD、72 OPEN、72 outside，UNSAT |
| G1 slot0 attempts | 36 PASS、36 OPEN，UNKNOWN | 36 BAD、36 OPEN，UNSAT | 72 OPEN，UNKNOWN |
| G1 slot0 required | 36 PASS、36 missing offer，UNSAT | 36 BAD、36 missing offer，UNSAT | 36 OPEN、36 missing offer，UNSAT |
| G2 旧 retired 空，末态保空 | 88 PASS、52 outside，SAT | 88 PASS、52 outside，SAT | 56 PASS、32 OPEN、52 outside，UNKNOWN |
| G3 一读，成功后再请求 collect | 104 OPEN_CONT、104 outside，UNKNOWN | 32 OPEN_CONT、72 outside-success、104 outside，UNKNOWN | 104 OPEN_SOURCE、104 outside，UNKNOWN |

区别在于 baseline/variant 各352个完整条件 pair template、152 unoffered；withdrawn独立 view 248个完整，104已 offer 但 `ClearOrdered` 首缺口，152 unoffered。104个缺口保留合成 reset 完成前缀钟1，既不会从缓存的 bool 瞎推后续 clear 响应，也不会拿该点旧完整 relationRef 作为新 view 的反例/安全下边；目标完成钟及 outcome null，终态 monitor 不执行。合成 pair clock2 也不允许推重复调用。常量 false forbidden 的进入目标若未资格完成，同样 UNKNOWN。只在已经完成且选择时评估终端角色，未知/不支持读出显式处理。

## 验收

- 4个专项 Python tests 全通过：同一组六要求分别3个 view 的18个结论，全部1512点身份不交叉、前缀/目标钟与 OPEN、硬编码旧公式与 source roster/expand，被 monkeypatch 为报错仍可正确计算；常量终端不能掩盖 source OPEN，旧 marker 不合格读出、固定 authority/receipt/view、伪造重封印 proof 与 stdin negative controls。
- 一次 private 生成 [proof](receipts/proof.json)（1,532,488 bytes），一次独立公共 offline [verify](receipts/check.json) `checked:true`。canonical seal `427117555dadae638ba5df0f891cb775edc4fe8c7d4ca8dfb0024ae6f8267c77`。内部 Stage82 固定 checker + withdrawal bridge 只读已归档数学 evidence。27个 prior pins exact，原 Stage81/82 owner 不变。不执行 current source checker、真实 typed AST/compiler/Clang/app/native、外部 API、Lean 或 benchmark。
- `actualRuntime=UNKNOWN`, `newSourceQualificationIssued=false`, `newActualRows=0`, `currentSourceVerifierInvocations=0`, `actualRminus=[]`, `actualRplus=OPEN`。声明的合成语义是新程序结构/目标算法的验证实例，不是新真实 source qualification；之后的 per-primitive evidence decomposition 尚需独立 verified intake，而非此 synthetic withdrawal test 的 authority 自动扩张。
