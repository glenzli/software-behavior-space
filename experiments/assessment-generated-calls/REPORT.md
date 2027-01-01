# 阶段86 · 跨语言已资格化生成关系共用 typed exit 需求验证

固定 [已归档 typed call 的生成关系与独立目标](../../docs/archived-generated-call-readout.md) 接缝，复用 Stage60 现有 `buildRelation`（guarded tape/branch cells/完整 decorated row rebuild/已有 scalar BIL 对照），固定两个来源 receipts 以及 Stage60 proof 的确切 SHA 和 seals。直接消费其生成关系，恢复已有 Python/TS pure `ingest` 输出的共同 typed-call roster，独立需求由既有 `roster.assess` 三值 monitor 判断。没有新 scalar/SSA/AST/monitor interpreter 或注册 current provider。此入口明确只证明固定归档条件语义，不调用 archive 或 current source qualifier、parser/源程序、app/native/Clang/Lean，不读取实际 source workspace，不生成真实 source 或物理 runtime witness。

五个原 scope 的32个声明点保持精确原始 scope/pointRef/ordered journal/branch/row evidence，28个完整条件点（4 Python RETURN+4 RAISE、19 TS RETURN+1 mixed RETURN），4个 OPEN。Stage60 原 .serial 重建完全相同，按其已检查完整源 roster 构建全部合格行和未资格 OPEN 行，保留源级局部/helper/return/raise 有序事件（40 Python、244 Paint selection、6 mixed，共290原事件）；无跨 scope 借用相同参数证据，Python 6旧历史+2 source-only 条件点、TS 19旧历史照原证据身份保留。`RAISE` 已完成到 caller，消耗声明外层 clock1；OPEN 无完成钟/exit/outcome/row/yield，不能从值或恒假 monitor 补出完成；没有异常 handling 或跨调用资格。

11个独立需验证的原生 typed-call 要求（十个历史 Stage52/55 原要求及一项独立更广的 tuple-array/contains 关系），全部 exact 结果如下。条件原语语义、完整 response、source scope 与固定 caller domain 才是结论 authority；非当前实时源。

| 需求 | 条件全称判定 | 点分类 |
|---|---|---|
| Python missing observation | UNKNOWN | 8 UNKNOWN_OBSERVATION |
| Python no raise | UNSAT | 4 BAD, 4 PASS (clock1 exceptions) |
| Python matrix tautology | UNKNOWN | 1 OPEN_SOURCE |
| Python typed exits | SAT | 8 PASS |
| Python wrong normal | UNSAT | 1 BAD, 7 PASS |
| TS DOM tautology | UNKNOWN | 1 OPEN_SOURCE |
| TS mixed accepts any | UNKNOWN | 1 PASS, 2 OPEN_SOURCE |
| TS mixed refutes true | UNSAT | 1 BAD, 2 OPEN_SOURCE |
| TS only select true | UNSAT | 4 BAD, 15 PASS |
| TS typed returns | SAT | 19 PASS |
| Python typed pair membership | SAT | 8 PASS |

新 pair requirement 对 normal `(x,result)` 与 exceptional `(x,canonical exception message)` 使用独立显式允许 tuple 列表，按 kind guard 访问相应字段，不依赖目标改写 source。仅将允许 x=5 normal 的 8 改为5得到单点 BAD/7PASS；消息先读与 kind 先读保留原 native 缺读诊断（4 normal UNKNOWN_OBSERVATION vs 正确跳过），空 allowed array 的 eager operand 仍不得遮蔽 absent read。旧 proof 仅在测试末尾用于独立校准，保留 old full classification rows (point/row/journal/clock/reason) / bad witness / frontier 逐字段一致，不读取旧结果作为生成/目标算法输入。

## 验收

- 专项 unittest3 全通过，共享一次固定 offline Stage60 mathematical rebuild；Python old `load_provider`/owner issue monkeypatch 为报错仍正确，精确比较十个 prior native full reports 的 classification/witness/frontier，拒绝外来 scope/authority/receipt、丢失 OPEN 后伪造 relation、自封印改结果和 stdin。另核查独立新 tuple goal 和反例、RAISE 完成与 OPEN 不消费 clock、ordered/eager monitor 诊断。
- 一次私有生成 [proof](receipts/proof.json)（244,847 bytes）加一次独立 offline public checker [verify](receipts/check.json)，`checked:true`, seal `0c048e2f162261ff4417385ee638909b8a3a3dfe6eb869e63d144cc65e31f87e`。52 normative pins 精确来源/工具和数学依赖，20 old independent requirements/reports pins 仅测试校准；全72 prior bytes 未改。
- `archiveSourceVerifierInvocations=0`, `currentSourceVerifierInvocations=0`, `newSourceQualificationIssued=false`, `actualRuntime=UNKNOWN`, `newActualRows=0`, `actualRminus=[]`, `actualRplus=OPEN`。仅原 exact conditional source/caller/typed exit 结论；没有新的当前 source proof、实际控制或后续 call authority，也没有耗时/性能宣称。
