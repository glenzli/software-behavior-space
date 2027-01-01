# Wave 固定夹具：多步条件保障与需求相关保留信息

[条件及范围](../../docs/fixture-assessment.md) · [固定证书](receipts/proof.json) ·
[入口](../../scripts/fixture_assessment.py) · [专项测试](../../test/fixture_assessment/test_certificate.py)。

共享一次 Stage61 固定完整模型连接准入，阶段58/59 单次方法资格原样
保留。复用已存在的 method_roster.assess、三值 monitor 与
horizon_rank.rank.issue/verify/query。两组分析的范围独立：
连续 collect-only 的条件完成产品，以及阶段38 旧完整模型的
人工投影连接信息校验。

## 完整方法监视

| 监视目标 | 初态 | 产品状态数 | 首坏完成方法 |
|---|---:|---:|---:|
| 至多零次 clear | 0 | 1 | 1 |
| 至多一次 clear | 0 | 2 | 2 |
| 至多三次 clear | 74 | 4 | 4 |
| 至多一次 clear（读者仍在） | 25 | 1 | 无 |
| 末态不变量 | 0 / 74 / 25 | 1 / 2 / 1 | 无 |

后四个无坏边结果均为声明闭合模型所有有限完整长度安全。state0
两次 clear 的完整前后态和正常 true 返回完全一致，两个 source journal
WRITE 出现用独立调用位置绑定；独立事件监视器第二步失败，不是报告实际
Wave 故障。计数从声明监视入口开始。state25 的 false 正常完成计时为1。
接到现有 Stage59 的精确声明 publish:A OPEN 点时只保留已完成前缀1；
后继和完成钟 null，第三步 collect 不求值。

## 需求相关信息（仅旧模型）

| 目标 | 固定候选族最少事实数 | 合格掩码数／512 |
|---|---:|---:|
| G1 单读者、已准入 release0 后 collect 成功 | 1 | 416 |
| G1 还要保证 release0 可用 | 2 | 336 |
| G2 成功后无 publish，所有后续 collect 成功 | 1 | 384 |
| G3 所有成功后起点 collect-only 至多一次 clear | 不可能 | 0 |
| G3 非零读者区域 collect-only 至多一次 clear | 1 | 448 |

九事实、19包含极小合格集、11包含极大失败集的完整单调覆盖核验。
固定 G1 二边界单位成本下界/上界吻合：已准入最少2、同时保证释放
可用最少3。G1 原模型中132个 false 后许可 release0 的起点，
36个单读者成功，96个两读者失败，本来没有无条件成功保证。
G2 70个真后态闭合于无 publish 合法动作，24→28 的人工接点在除
退休非空/完整列表外其它7事实都相同；28 的收集回 false。
G3 的10个零读者起点有真实条件模型两次 clear 反例，余60个
非零区域只在连续 collect-only 下安全；若允许释放至零，全部70个
起点均有条件模型坏路径。

两边界错误选择实例：实际 start25 release0→74 collect→16 true；
第一次只保留退休非空，错误接到59并 release0→34；第二次只保留
slot0 占用，错误接到35 collect false。每个右边是旧图中的真实边，
但不是共同的完整历史。证书显式记录每个错误连接差异事实、条件
模型边身份与独立见证。错误人工连接不是实际运行错误；事实单位代价
不是实际字节、耗时或读数权限。

## 核验

完整回执 SHA256 e0f1c006660a7842b4d93712cce8aeb574c33276d215f24e740aa613065bd4b9，
seal e899ab9d7726d9e4ff43dad2957daf9111d28b73f862ea781c106778b5795005。
私有副本两次冷生成字节一致；8个专项测试全部通过，包含24个重封/
封印/作用域负对照及验证器不调用 rank.issue 的检查。3个私有原件
字节漂移对照拒绝，恢复后字节一致。信息极小/极大集及两边界最优对照
与完整512掩码参考实验一致；原生复验或大词枚举未运行。

来源依赖与实际 clock范围不变：Stage58/59 仍 NOT_QUALIFIED 多调用，
旧模型内额外完整连接条件单独核验，publish 和 Rust 未获证出口不闭合，
actualRuntime UNKNOWN，新增实际源行0。
