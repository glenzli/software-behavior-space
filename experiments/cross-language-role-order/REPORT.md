# 阶段87 · 跨语言同一有序监控表达式的独立验证

文档与 [独立先冻结 oracle 和计划](archive/PLAN.md)，[精确 point-level oracle](archive/EXPECTED.json)、[预期汇总](archive/SUMMARY.json)，原冻结 manifest 不改。固定 checker 私有一次独立数学回放已验证通过。实际 source/runtime UNKNOWN，不获取或重新执行 current/archive source qualifier/parser、原程序/应用、native/Clang/Lean、benchmark，也不改变任何已封存 owner/monitor/registry。

固定相对路径 checker 严格核对 77 个原 receipt/source/语义/工具 pins（加4个本 oracle 文件），复用 Stage86 数学 archive rebuild + typed call roster，Stage84 数学 synthetic rebuild + pair target 按各自 clock/phase，basis与对应旧已验证 receipt canonical equal；不把两种源作用域拼为同一调用。对每一个合格 terminal 使用同一独立 forbidden：`K=eq(read(outcome.kind),RETURN)`, `B=eq(read(outcome.value),true)`，分别按 `and(K,B)` 与 `and(B,K)` 交现有各自 owner。只有 qualified terminal 才直接用既有 native monitor 的同一未改写表达式作逻辑读取 trace 校准：短期 wrapper 对原 `_evaluate` 只转发，记录 read 返回的 exact typed value 或原 missing error，然后恢复，完全不实现 monitor combinators 或替换其结果。对应主判定、首缺读 diagnostic、source/response/point identity、target/prefix completion clock、first OPEN 必须逐点相同。Trace观察是**实际逻辑 monitor reads**，不是 actual source memory reads、执行时长或性能计量。源 OPEN/未 offer 绝不调用终端 monitor。

经独立静态 arithmetic 预期：原 Python8，K-first 8PASS，B-first 4PASS4U（这4个是完整的 RAISE，clock1；不可冒充 OPEN 或布尔 false）；TS19 5BAD14PASS、mixed 1BAD2OPEN；Python matrix/TS DOM 各1OPEN。合成 inline160BAD192PASS，cached88BAD264PASS，withdrawn56BAD192PASS104OPEN（合格 prefix钟1），三种合成都152 unoffered outside。相同结论不代表相同读取顺序，也不代表同一 source 见证。Strict typed equality 下 Python int1不是 bool true。本次固定源量1544点、两顺序3088 exact expected traces，完整 source/response IDs 和已读取值见 oracle。expected 不参与生成；生成所有读出后才读取期望数据作 canonical comparison。负控仅为未准入的观测/metadata 变异，不生成任何下边或实际 runtime authority。

唯一固定 routine offline check：

    python3 -B experiments/cross-language-role-order/check.py

## 实际固定离线验证结果

- 单次 checker 的 [compact check receipt](check.json) `checked:true`，SHA`f67da7cef1651587b4662aa60340774214af3061ce8b3e779ef19d0a0ff4b60d`，canonical seal`c42fc4753e40edffc6ca3e55e3ccab4c71d285986b9100613c1b9f19ba5134e5`。两次已有纯 mathematical replay（分别 Stage86/Stage84），全1544个 scope/member、2个顺序、3088条完整 per-point trace/label/identity/clock 期望全部 exact。Stage84/86 old checked basis 与其原封存 proofs exact canonical，所有主判定与 direct native trace 的诊断逐点一致。
- Python orientation 的 K-first:8PASS、kind8/value4均成功，B-first:4PASS4U、value8其中4缺失、kind0；缺失均是已完成的 RAISE（clock1），并非 source OPEN。TS selection 5BAD14PASS，K-first kind19/value19，B-first kind5/value19。TS mixed两个顺序均1BAD2OPEN、完整点kind/value各1，matrix和DOM全无目标读取。
- 三 Wave views K-first kind/value分别352/352、352/352、248/248；B-first kind/value分别160/352、88/352、56/248。前者两完整合成 pair views target clock2，withdrawn的104已offer source OPEN保留 prefix1、目标钟空，152未offer outside均无终端访问。这些是同一监控表达式在原作用域中的逻辑 read traces，不代表实际代码或应用访存次数/耗时。
- 五项 negative controls 拒绝：为 RAISE 添伪 value、把 exact int1 当 bool true、更改 OPEN ledger 假完成、换跨 scope point identity、相同返回值换其他 ordered journal identity。完整 source response ledger 不变，ordered trace 和 first native missing read diagnostic 可以随需求运算次序变。
- 归档/current source verifier invocations 都0，`newSourceQualificationIssued=false`, `newActualRows=0`, `actualRuntime=UNKNOWN`, `actualRminus=[]`, `actualRplus=OPEN`。未执行被分析代码或源码工具、未测性能。
