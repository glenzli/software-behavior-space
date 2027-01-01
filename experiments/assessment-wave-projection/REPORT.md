# 第七十六期 · 需求决定行为空间需要多粗，不靠逐点重复监视器

[显式投影工具](../../scripts/wave_pair_projection.py)是固定 Wave retained pair 的实际可执行替代读出路径。原持久入口与证明保持不变。基于独立[源资格72](../raii-release/REPORT.md)和[原需求73](../assessment-wave-pair/REPORT.md)，原504点仍完整保留；8个语义类、16个含 slot 标签类，一次计算 independently verified 的基础投影。在各独立需求的 where / forbidden 确切读集合进行参数元组复用，不假定所有未来要求都读同一投影。详见[使用规则](../../docs/assessment-wave-projection.md)。

## 1. 同源六项需求的精确比较

| 独立需求 | 原 selector 点 | 带槽类输入 | selector实际调用 | 原完整监视点 | 带槽类输入 | forbidden实际调用 |
|---|---:|---:|---:|---:|---:|---:|
| G1 admitted |504|16|6|72|2|1|
| G1 all-positive |504|16|6|264|4|2|
| G1 attempt slot0 |252|8|6|36|1|1|
| G1 required slot0 |252|8|6|36|1|1|
| G2 local |504|16|2|88|4|1|
| G3 repeat |504|16|3|0|0|0|
| 合计 |2520|80|29|496|12|6|

这是可执行的 monitor 调用缩减，不是只在旧输出事后聚类：基本证书逐原点核验 source qualification、双槽 n/非空/engaged、offer 与完成域、保留清空表达式和时钟，绝不执行任何需求 predicate；需求才决定可用投影字段和参数组块。投影实现调用旧 monitor evaluator，严格类型、空性、ordered AND、eager 参数。只有已进入并有完整目标的原 owner 才计算 forbidden。原源资格、原完整点目录仍须检查、生成每点完整证据仍须展开；UNKNOWN/缺 offer/真实运行不被重写。

冻结 [FULL request](requests/full.json) / [FULL proof](receipts/full-proof.json) 和 [WEIGHTED request](requests/weighted.json) / [WEIGHTED proof](receipts/weighted-proof.json) 包含上述六项、两项新字面量检测和两个明确拒绝的新读。FULL 的六项全部 3024 个点判断和完整旧 owner result 字段逐一 canonical 相等，同时核对原冻结六份 Stage73 report 字段，旧 proof 文件 exact SHA unchanged（[archive replay receipt](receipts/archive-check.json)）。新两项共1008点也与原 owner 完整相等；WEIGHTED 的真实计数和条件结论与 FULL 一致但未展开原逐点 witness/gap 详细字段。新 proof envelope 独立，不声称和旧 Stage73 envelope 同 bytes。完整证据保留例约1.5MB；仅带权读出约95KB，仍保留原点成员资格证明可回查，非隐藏目录。

## 2. 读身份时必须局部补原子，而不是把一切粗化

新 where 独立选择 n2、before.retired 非空、slot0；forbidden=final.retired==[A]。基本投影明确拒绝。条件现有完整源关系中，访问该观测所需的96个原 final list（不是重执行旧 monitor），独立建立严格相等原子成员划分，固定源+where+字面量+全部资格身份。从16类切分为17类（其余类/slot不变），真实两次布尔 monitor 得30 BAD/66 PASS、408未选。负控制选择 n1、before.retired 非空、slot0：已资格化 final empty，前一证书足以推出所有 nonempty literal 不等，新增身份比较0，16类不增，36 PASS/36 outside/432未选。两个结果完整证据展开逐点一致。原资格已核对类型/空性，不把“无新增身份比较”说成无任何证据检查。

除此窄新原子、动态列表下标、一般 membership、before vs final 联合身份、journal、所有新 horizon 仍不适用这个投影。原点59/61同基础类但 final=[A]/[B]；59/148同类但列表下标存在性不同。未证明的新读取明确 REFINEMENT_REQUIRED，无 primary verdict，也非偷偷报告 U；不能制造后续真实调用权限。原声明 source/clock/owner/actualRuntime 不变。

## 3. 独立证据成本与复验

[先导私有实验原11件清单](receipts/private-experiment-manifest.sha256)保留精确 traceability（SHA256 3d353e5b8228ee74ec37faf5ce6f11a4a607d64c6e180c3f0521d7d423ddb026），该私有试验后已有独立结构/理论审计 PASS。先导单次实际 Stage72 静态源资格检查在专门轻量时槽完成，时间明细作为原始[诊断时钟文件](receipts/diagnostic-timing.json)保存。1冷+6warm 六项批次，所有完整结果相等。

| 阶段 | 先导观察耗时 |
|---|---:|
| 既有静态源资格与字节绑定（一次，共同） |204.914ms|
| 全目录投影证书（一次） |18.614ms|
| 六需求类计算（warm median） |0.668ms|
| 六需求完整逐点证据展开（warm median） |9.953ms|
| 六需求原逐点 owner（warm median，含每项端口绑定和证据构造） |32.715ms|

仅同机、固定先导目标的诊断测量，**不是**此新脚本的实测性能，也不是源/实际应用加速、公用复杂度或隔离 CPU 结论。一次静态源资格和新原子投影仍有成本；完整证据展开占复用路径主要成本。源验证/全点证书只在同一事务重用；外部资格、source 文件、proof 一有变化须实际复验。WEIGHTED 明示输出带权结论/类键、原点成员证书及计数，原详细 witness 需 FULL；减少详细报告本身不能充作证明覆盖减少。

新 owner/CLI 的 [archive-only focused tests](../../test/assessment/test_wave_goal_projection.py) 使用旧精确冻结 source qualification checker 结果复用，且通过 mock 单次接口调用计数，仅测试该路径，不等于新的独立静态源资格实际执行；公开 assess/verify 独立调用旧 checker。原文件和字段重核、两种证据输出完全对应、refinement-required混合结果，strict bool/int 与 short-circuit、eager数组、OPEN/required/unknown、8个再封印突变、非法绑定与资源漂移拒绝。新证明可重生成并对比现有确定性 bytes：

```sh
python3 -B test/assessment/test_wave_goal_projection.py
```

新 tool 的公开验收命令见 [独立入口](../../docs/assessment-wave-projection.md)，每次实际固定静态源检查一次，不要求也不启动 Clang、Wave 应用或生产/runtime。默认旧评估 owner 保持，未引入新 provider、有限域外承诺、跨事务 source 权限或真实执行。actualRuntime UNKNOWN，newActualRows=0，重复 seam OPEN。

集成后的实际公开 WEIGHTED 复验已执行一次：[当前源复验输出](receipts/live-weighted-verify.json)（SHA-256 `db4a54599c2327b9ce666f628f38db443a7ef08cf4fcc65bf85e22d95020a24c`）。重新静态核验原 source qualification 恰好一次，内部建立一个基础投影证书、两个局部原子证书；八项条件结论与冻结证明一致，两项不支持读取仍为 REFINEMENT_REQUIRED。未再次执行 FULL 公共入口，未运行应用，actualRuntime 仍 UNKNOWN，后续 seam 仍 OPEN。
