# 有限符号分支名册：原 Source51/54 的完整装饰行重构

[规则](../../docs/symbolic-roster.md) · [请求](monitor-request.json) · [证书](receipts/proof.json)。

冻结源 Stage51 Python 原回执 SHA
`76c36fbf1bb2d8a6be2264dcb8cc71a9dc0daa56dc8cc9eee37112fab1252efc`，
Stage54 TypeScript 原回执 SHA
`e7a018673ec2d13f1cfa445a77ad3aa70606ab8cd07a12ee05a42fd16b9d0124`。
先运行它们已有的可信 AST-only 固定源验收（不执行应用源、原生编译或探针）。
独立取已验 AST guard constants，构造 typed guard partition、参数化 tape、
完整 row 和旧 evidence 的逐点身份关联。不使用需求选择源分支。

| 既有固定声明域 | 当前合格点 | 非空 source cells | 逐点事件 | 每 cell 模板槽合计 | 紧凑 tape 槽 |
|---|---:|---:|---:|---:|---:|
| Shadow Python orientation |8|5|40|25|7|
| Paint TS selection |19|6|244|62|18|

Python 四个正常键单点与四成员异常补集；标准消息结尾随 exact int 参数改变，
前缀、表键/值及来源 span 逐项恢复。TypeScript 五个真单点、14成员 false
补集；5比较、4 OR、helper 进入/参数/退出、外层参数/RETURN 全保留，
18个 guarded tape slots 激活展开为全部原有244个事件。两个来源合计
27 个完整条件行与原 receipt **包括 pointRef/relationRef、R⁻/R⁺、before/after、
outcome/exit、journal、branch** 的全部字段完全一致。逐点历史证据仍按原成员
引用恢复（Python6实际旧观察+2仅条件点，TS19实际旧外层返回）；本次没有
新历史运行。TS mixed 一点合格、两点 OPEN；Python matrix 与 TS textInput
各一点 OPEN，后两者不建立 tape 或语义路径。未知不会被补成 false 或无事件。
特别，move/crop 和 −1/7 同所属 guard cell，完整日志/消息/身份仍各不相同，
不是复用同一个实际行为边。

## 旧 scalar BIL 计数

| 计算范围 | 逐点 modelSteps | 组 modelSteps | 逐点 expressionVisits | 组 expressionVisits |
|---|---:|---:|---:|---:|
| TS 返回 |19|6|328|81|
| Python guard |8|7|110|94|
| Python 正常 return |4|4|40|40|

实数来自原 `stepModel` 的 work counters，不是源程序运行耗时。
TypeScript 使用原 finite string values domain；Python 5个符号 guard
cells 的稀疏异常补集 {-1,1,2,7} 对原整数 interval evaluator 仍拆
[-1,-1]、[1,2]、[7,7] 三块，总七个 guard 调用，不能直接把 hull
[-1,7] 当声明域。当前核验还做完整旧源复验、逐点重构、历史与逐点标量
对照；组证明记录与这些成本分开。

## 独立字面需求

同一已资格化源名册，使用旧三值 monitor，语言编译器和 source cells 不改。
字面前像由当前已验 params/outcome 的类型、常量或参数化标准异常消息独立
求得，细化 cell 后逐组调用旧 monitor，并额外核对当前全部合格点。

| 请求 | source cells→refined | PASS | BAD | UNKNOWN_OBS | OPEN_SOURCE | 条件全称 |
|---|---:|---:|---:|---:|---:|---|
| Python 先 kind 再查异常 message 等于 P+7 |5→6|7|1|0|0|UNSAT|
| Python 先读 message 再查 kind（反序） |5→6|3|1|4|0|UNSAT|
| TS 参数 move |6→7|18|1|0|0|UNSAT|
| TS mixed forbidden=false |1→1|1|0|0|2|UNKNOWN|
| TS mixed select 为坏值 |1→1|0|1|0|2|UNSAT|
| Python matrix forbidden=false |0→0|0|0|0|1|UNKNOWN|
| TS DOM forbidden=false |0→0|0|0|0|1|UNKNOWN|

前两条坏值均为7、原具体点 ref 不变；反序的4个正常返回缺异常消息读数，
保留 UNKNOWN_OBSERVATION，不能借后一个 false 条件跳过先前未定义。
TS 坏值为 move，在14点 false cell 中单独拆出，其他13点原 guard 仍一致。
源 OPEN 不消费完成时钟，已有合格下见证可反驳全称但不消除未知。

额外端点测试：非法前导零的消息字面 P+07 无前像，布尔 true 不等于整数1，
不支持的 read 及未声明原始输入不能变成合格行。重封证书后的漏补集点、
错误 guard/rank、重排有序角色、假异常前缀、假 row/historical ref、域外
伪闭合、monitor 未定义计数及前像篡改、运行时提升共11项均拒绝。
第七个测试首次运行发现其中一个故意 mutation 写入原有值（无变化）；
修正此测试字面为真正不同的值，加 mutation 差异断言后专项复核通过；
其余6个测试字节未改、之前均通过。不重复运行广泛测试。

## 复核

```bash
node --max-old-space-size=192 scripts/symbolic_roster.mjs --check experiments/symbolic-roster/receipts/proof.json
node --max-old-space-size=192 --test test/symbolic-roster.test.mjs
```

固定 proof SHA-256
`a325ae1b2d8df60e2f1aa312c1ecabde1bf15edf01cdf308f9244c54d0a9a959`，
seal `62a510efb27fb92454ecf0f54cc77f2b582382cc23c64bd0c12afc8a4fbb272c`。
两次静态检查输出相同 SHA-256
`4098209532ef6abfd7d2ff5e3a3e4d0b5ed379cf6a56feb2f9b4e7493bee7591`。
7项专项测试经上述初检和针对性复核通过。所有配置仍限定原来的有限
source/caller 域，无无限域、真实运行、跨调用或物理身份保证，也不是
新源方法资格。
