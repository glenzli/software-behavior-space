# 从局部切面连接到同一细边界：完整末态相同仍可能是假见证

[数学口径](../../docs/partial-glue.md) · [入口](../../scripts/partial_glue.py) ·
[固定回执](receipts/proof.json) · [专项测试](../../test/partial_glue/test_certificate.py)。

复用 Stage38 固定 graph/native/input/probe/header 以及 Stage38/42/48/57/58
回执和 Rust docket 的 11 个完整摘要。核对独立原件路径、合格模型状态、
条件 collect 投影行、资源及作用域身份；不重造旧 AST 或 source qualifier，
也不重跑旧 native 夹具。原有证据保持不变，Stage58 现有
composition=NOT_QUALIFIED 不被此固定例改写。

## 连接对照

- Stage38 的 1,402 个归档输入、完整模型路径及实际最后边界逐条一致。
- 252 个固定 collect 前态其两字段条件结果与 Stage58 六格一致，完整模型
  frame 校验保持 fuel/current/callback/readers/slots；仅零读者时清空
  退休列表。352 条 release 命令的完整模型 frame 独立核对。
- 每个 release 从其完整后态拥有一条同范围 collect 提升。具体连接
  25→74→16；归档试次179 与507 均只报告各自最后命令边界，后者包含
  前者路径作为输入前缀。这是固定有限模型连贯见证，不是把两次 fresh
  Fixture 的物理采样拼为一次。右侧 collect 采用真正 state74 对应的
  归档和 Stage58 条件投影；同一串行夹具钟计两次完整命令。
- 固定收集列表不同但同投影的 state76 和88 经 collect 都到 state17；
  将从26到76的 release 与从88出发的 collect 配对错误，即使有相同完整
  末态和 true 返回。另有从25到74的 release 与从76的 collect 配对，
  导致错误完整末态。这些是旧归档状态及模型证据，不是新增实际错误。

| 配对口径 | 数量 |
|---|---:|
| 仅两字段投影相等 | 16,944 |
| 真实共同完整模型接点 | 352 |
| 共同中间模型态错误 | 16,592 |
| 其中完整末态也错误 | 16,460 |
| 其中完整末态相同仍错见证 | 132 |

以各投影 cell 的 release destination 数乘以 collect before 数求和，再对
投影/完整末态联合桶计数；另以小规模逐对枚举独立对照。不宣称这些配对
数量是生产故障或实际执行次数。回执保留全部 352 个完整接点身份和阶段58
投影关系 ref；原始数组 canonical digest 为
7072c25f00ec1574b8fb13dd313c07a19a4ad0ed0a019f334c1d316d2064e552。

Rust 提供反例：gate 成功后的生命周期1与 claim2 输入1相符，但实际的
前缀退出类型和所需拥有的 claim1 继续 token 不符。未知 lookup 与取消尾
不因状态值而闭合。任何实际环境间隔只有独立证明兼容关系、对象身份、
所有允许干扰及计步后才能接入；本固定夹具连接没有插入额外环境边。

## 复查

回执 SHA256 d25df69bd70c09b71135a869d4923f7730bbfff65353ac77d856abbb6ebcd613，
内容 seal 2356b2970b4ae8dd24b7119c461deb20f2e28d2a8ad50391dff71332110d76b4。
在私有副本两次冷生成字节一致，复验通过。6 个专项 unittest（其中
14 处重封篡改及 4 处来源、工具、封印、权限负例）全部通过；4 个私有副本
来源漂移对照均被固定摘要拒绝，恢复后回执仍一致。

本入口没有新签语言语义、实际源执行行、真实 clock 或控制权限，
也不提供任意 C++、Rust、并发或任意 owner 的组合保证。实际运行 UNKNOWN。
