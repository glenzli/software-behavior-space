# SBS 代码导航

先读 [README](README.md) 和 [系统设计](docs/system.md)。归属按判断与证据的来源划分。

| 责任 | 入口 | 约束 |
|---|---|---|
| 有限系统 | [graph.mjs](src/graph.mjs) | 确定性纯规则，合法动作集总是重算。模型状态与动作输出使用稳定的 JSON 值 |
| 行为等价 | [quotient.mjs](src/quotient.mjs) | 签名只在图、观测函数和剩余界一致时可比较。反例在状态对上广度优先搜索 |
| 版本与证据 | [evolution.mjs](src/evolution.mjs) | 旧分组是否分裂、已通过的具体前缀是否可用，彼此独立 |
| 序列对照 | [sequences.mjs](src/sequences.mjs) | 共用轨迹上限和动作预算。保留重复动作和带间隔的有序子序列 |
| Paint 契约 | [模型](experiments/paint/model.mjs)、[诊断](experiments/paint/diagnostics.mjs) | 不依赖 Paint 代码。新规则先写独立预期及作用域 |
| 实现边界 | [加载](experiments/paint/load.mjs)、[驱动](experiments/paint/driver.mjs)、[端口](experiments/paint/port.mjs) | 一次只控制一条轨迹。驱动编排真实入口，端口管理临时字节和故障 |
| 量化 | [主实验](experiments/paint/run.mjs)、[计时](experiments/paint/benchmark.mjs)、[覆盖](experiments/paint/coverage.mjs)、[故障](experiments/paint/faults.mjs) | 各自输出测量值、分母和反例。历史源码回放和原生验证有独立入口 |
| 复验 | [语义测试](test/semantics.test.mjs)、[组件测试](test/paint.test.mjs)、[证据检查](scripts/verify.mjs) | 分开检查模型、受控运行、存档结果。变更后旧报告仍属于旧快照 |
| 反例与修正 | [候选](src/refinement/features.mjs)、[选字段](src/refinement/learn.mjs)、[查表](src/refinement/table.mjs)、[扩展模型](src/refinement/product.mjs) | 候选仅用查询前的历史。最小解依赖给定语法，保留并列解和未能解释的反例 |
| 正常保存 | [组件](experiments/paint/refinement/selection.mjs)、[训练](experiments/paint/refinement/normal.mjs)、[后续](experiments/paint/refinement/horizon.mjs)、[路径对](experiments/paint/refinement/twins.mjs) | 先约定输出和后续，再谈合并。九步集只做额外检验 |
| 故障和选路 | [对照](experiments/paint/refinement/controls.mjs)、[套件](experiments/paint/refinement/suites.mjs)、[计分](experiments/paint/refinement/catalog.mjs)、[主动查询](experiments/paint/refinement/probes.mjs)、[打包](experiments/paint/refinement/packing.mjs) | 选路时不载入首错表。区分真实回放、离线计分及人工触发条件 |
| 第二期复验 | [采集](experiments/paint/refinement/run.mjs)、[分析](experiments/paint/refinement/study.mjs)、[测试](test/refinement.test.mjs)、[存档复算](scripts/verify-refinement.mjs) | 采集新轨迹和复算旧存档共用分析入口，固定一期基线 |

## 历史版本迁移

- [固定提交](experiments/paint/versions/revisions.mjs)、[采集](experiments/paint/versions/collect.mjs)、[适配](experiments/paint/versions/replay.mjs)和[端口](experiments/paint/versions/port.mjs)负责真实组件的可复现观测。源码来自历史对象，依赖来自本机。
- [调度](experiments/paint/versions/schedule.mjs)和[查询](experiments/paint/versions/queries.mjs)只用动作能力和操作历史。[迁移](src/versions/transfer.mjs)逐项保留或重学旧规则。[选路](experiments/paint/versions/policies.mjs)按付出测试成本的路径读取结果。
- [分析](experiments/paint/versions/study.mjs)、[计分](experiments/paint/versions/score.mjs)和[汇总](experiments/paint/versions/summary.mjs)把共同输入变化、扩展输入失效、未知和协议变化分开。[实测复验](experiments/paint/versions/live.mjs)重放各套件。
- [版本测试](test/versions.test.mjs)包含并列解释和漏测负对照。[工作树核验](scripts/version-forecast.mjs)与七版主实验分别存档。

## 围绕承诺的查询与源码发现

- [组织方式](docs/software.md)和[实验协议](experiments/paint/discovery/protocol.md)解释各层的判断边界。[查询入口](scripts/sbs.mjs)把[独立意图](experiments/paint/intent/contract.mjs)、[旧字段对照](experiments/paint/intent/evolution.mjs)与版本存档连接起来。禁止让候选规则改写验收口径。
- [语法](src/discovery/syntax.mjs)和[状态观测](src/discovery/features.mjs)从组件绑定和对象关系生成候选。[选路](src/discovery/search.mjs)、[规则](src/discovery/rules.mjs)和[差异](src/discovery/difference.mjs)保持通用，训练冲突、未知和预测错误分开。
- [源码快照](experiments/paint/discovery/source.mjs)、[组件宿主](experiments/paint/discovery/host.mjs)、[控件](experiments/paint/discovery/controls.mjs)、[驱动](experiments/paint/discovery/driver.mjs)负责 Paint 的只读适配。宿主只支持同步回调的受控子集。
- [基础采集](experiments/paint/discovery/collect.mjs)、[补测及独立矩阵](experiments/paint/discovery/challenge.mjs)和[工程往返](experiments/paint/discovery/persistence.mjs)分别产出样本。[清点](experiments/paint/discovery/inventory.mjs)、[询问](experiments/paint/discovery/queries.mjs)及[分析](experiments/paint/discovery/analysis.mjs)读取样本，人工参考行号不参与选路。
- [重采](experiments/paint/discovery/run.mjs)、[复算](scripts/verify-discovery.mjs)与[测试](test/discovery.test.mjs)覆盖版本指纹、反例、层级外推、负对照及暂定意图。[报告](experiments/paint/discovery/report.md)的静态分母、动作族和实际点击次数不可混用。

## 像素、后续行为和局部规则

- [区分后续](src/observation/separate.mjs)、[提取上限](src/observation/thresholds.mjs)和[输入选样](src/observation/selection.mjs)保持通用。未给定的后续不参与相等判定。
- [打包](experiments/paint/observation/bundle.mjs)、[离线浏览器](experiments/paint/observation/browser.py)与[Paint 夹具](experiments/paint/observation/paint.mjs)执行真实编辑。理论预期在独立的[判定器](experiments/paint/observation/pixels.mjs)内。
- [局部学习](experiments/paint/observation/local.mjs)、[选样对照](experiments/paint/observation/active.mjs)、[历史上限](experiments/paint/observation/capacity.mjs)分别记录学习、留出和公式对照的边界。选样阶段只读候选输入。
- [采集](experiments/paint/observation/collect.mjs)、[存档](experiments/paint/observation/study.mjs)、[复验](experiments/paint/observation/verify.mjs)、[测试](test/observation.test.mjs)与[报告](experiments/paint/observation/report.md)对应第五期。[边界与下一步](docs/limits.md)记录哪些结论还需要跨应用检验。

## Shadow 跨应用检验

- [SBS 入口](scripts/sbs.mjs)分别路由到 [Paint 查询](scripts/paint.mjs)与 [Shadow 查询](experiments/shadow/show.mjs)。输入路径、调用参数和观测保持应用内解释。
- [协议](experiments/shadow/protocol.md)、[路径](experiments/shadow/cases.mjs)和[采集](experiments/shadow/capture.mjs)界定主试验。[构建器](experiments/shadow/native.mjs)在临时副本编译[队列探针](experiments/shadow/probe.rs)。[桌面构建器](experiments/shadow/bridge.mjs)和[补测](experiments/shadow/bridge.rs)单独核对真实服务入口。
- [规则与契约](experiments/shadow/model.mjs)、[选样](experiments/shadow/policies.mjs)、[配对](experiments/shadow/pairs.mjs)、[计分](experiments/shadow/score.mjs)将旧版已知信息与新版结果隔开。[补充对照](experiments/shadow/diagnosis.mjs)和[分层核对](experiments/shadow/layers.mjs)标明主试验后的问题。
- [复算](experiments/shadow/study.mjs)、[复验](experiments/shadow/verify.mjs)和[负对照](test/shadow.test.mjs)对应[第六期报告](experiments/shadow/report.md)。保留真实版本、来源指纹、等调用预算及未检查的边界。

## 历史留出盲测

- [协议](experiments/blind/protocol.md)、[冻结入口](experiments/blind/freeze.mjs)和[存档格式](experiments/blind/ledger.mjs)固定实验。不要为改进新方法改写已封存的代码，另开协议保留可验证的原结果。
- [输入与读数](experiments/blind/cases.mjs)、[模型驱动](experiments/blind/probe.cpp)、[构建](experiments/blind/native.mjs)和[抽样](experiments/blind/targets.mjs)定义目标范围。[选路](experiments/blind/policies.mjs)复用通用的学习和覆盖算法，只读旧记录。
- [采集](experiments/blind/capture.mjs)先用[逐步比对](experiments/blind/detect.mjs)封存报警，再用[单独实现的裁判](experiments/blind/oracle.mjs)全查。[存档读取](experiments/blind/study.mjs)、[复算](experiments/blind/replay.mjs)和[分析](experiments/blind/analysis.mjs)用于[复验](experiments/blind/verify.mjs)与[查询](experiments/blind/show.mjs)。
- [首次分歧](experiments/blind/divergence.mjs)、[补链](experiments/blind/supplement.mjs)、[计时](experiments/blind/bench.mjs)与[补充分析](experiments/blind/after.mjs)只解释揭盲后问题。参见[测试](test/blind.test.mjs)和[第七期报告](experiments/blind/report.md)。

## 连续版本的增量模型

- [状态转移与局部规则](src/versions/space.mjs)维护可达图和条件表。[增量更新](src/versions/advance.mjs)只从按路径付费的回调读观测，按可达性补缺边、复查旧边、退役并重学。
- [第八期协议](experiments/rolling/protocol.md)、[提交与构建](experiments/rolling/shadow.mjs)、[初版记录](experiments/rolling/record.mjs)、[策略](experiments/rolling/run.mjs)与[在线采集](experiments/rolling/capture.mjs)定义冻结试验。[裁判](experiments/rolling/judge.mjs)在全部在线更新完成后才使用相邻完整快照。
- [加载与校验](experiments/rolling/study.mjs)、[复算](experiments/rolling/replay.mjs)、[版本补丁](experiments/rolling/history.mjs)、[费用](experiments/rolling/score.mjs)及[查询](experiments/rolling/show.mjs)连接证据与模型。补充方法单独[实测](experiments/rolling/confirm.mjs)、[恢复](experiments/rolling/followup.mjs)和[替换代表](experiments/rolling/ablation.mjs)。见[验证器](experiments/rolling/verify.mjs)、[测试](test/rolling.test.mjs)及[报告](experiments/rolling/report.md)。

## 跨组件的证据复查

- [第九期协议](experiments/propagation/protocol.md)固定历史窗口和观察合同。[源码索引](experiments/propagation/source.mjs)、[工作流](experiments/propagation/cases.mjs)、[Qt 夹具](experiments/propagation/Harness.qml)、[探针](experiments/propagation/probe.cpp)和[进程管理](experiments/propagation/native.mjs)负责 Shadow 的状态保存和恢复。
- [依赖与补测](src/versions/impact.mjs)只接收通用索引、旧边、当前初态及付费回调。[在线记录](experiments/propagation/online.mjs)把每次请求绑定到完整父状态。[采集](experiments/propagation/capture.mjs)完成全部在线版本后才启动[连续全查](experiments/propagation/audit.mjs)，两者分别[存档](experiments/propagation/archive.mjs)。
- [自动失效清单](experiments/propagation/changes.mjs)和[候选来源](experiments/propagation/lineage.mjs)只需所选策略的记录。[复算](experiments/propagation/replay.mjs)、[评分](experiments/propagation/score.mjs)、[清单核对](experiments/propagation/coverage.mjs)及[汇总](experiments/propagation/study.mjs)另读裁判。[同版合并](experiments/propagation/reuse.mjs)有独立的[复测](experiments/propagation/bench.mjs)和[代表核验](experiments/propagation/verify-reuse.mjs)。
- [查询](experiments/propagation/show.mjs)、[验证器](experiments/propagation/verify.mjs)、[漏依赖负对照](test/propagation.test.mjs)及[报告](experiments/propagation/report.md)区分推断和实测。

新增应用时先提供独立设计、动作适配器、观测与可复位夹具，再决定是否修改通用模块。应用的保存或恢复策略不进入通用图算法。
