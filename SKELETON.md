# SBS 代码导航

**[按数学对象与职责索引](docs/architecture-index.md)**：现有模块、公开入口和证据的主线导航；下文保留按历史演进的代码导航。

先读 [README](README.md)、[系统设计](docs/system.md) 和 [核心数学规范](docs/sbs-core-spec.md)。归属按判断与证据的来源划分。

**当前普通四语有限标量主线：** [标量合同](docs/assessment-scalar.md) → [语言资格与共同关系](src/scalar_qualification/compile.mjs)（各语言原始来源独立） → [共同标量 IR](src/compile/ir.mjs)及[C++/Rust i32 义务](src/scalar_qualification/reached_i32.mjs) → [独立名册评估](src/assessment/roster.py) / [监视器](src/feedback/monitor.py) → [评估与复验 owner](src/assessment/scalar_calls.py)。[同一 CLI](scripts/sbs_current.py)明确分派普通 scalar 与原固定 provider；有限条件静态证书不代表真实应用运行或一般语言资格。下方历史工具归属不改变。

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

## 动作契约、取商和异步执行

- [动作关系](docs/action-constraints.md)与[取商](docs/quotients.md)规定证明对象。[有限契约](src/contracts/finite.mjs)、[合成](src/contracts/relations.mjs)、[证书复核](src/contracts/check-proof.mjs)只处理给定的谓词。应用的[设计选择](experiments/async/contract.mjs)和[约束翻译](experiments/async/logic.mjs)另行维护。
- [黑盒学习](src/contracts/continuations.mjs)、[商映射](src/contracts/quotient.mjs)、[前置条件](src/contracts/conditions.mjs)、[决策图](src/contracts/decision.mjs)与[对象重命名](src/contracts/symmetry.mjs)保持通用。Shadow 的[时序查询](experiments/async/mixed-study.mjs)、[求解](experiments/async/quotients.mjs)、[独立归纳核对](experiments/async/check-law.mjs)各自声明输入范围。
- [协议](experiments/async/protocol.md)、[值成员](experiments/async/source.mjs)、[原生探针](experiments/async/probe.cpp)、[恢复挑战](experiments/async/challenge.mjs)、[更新](experiments/async/update.mjs)和[分轮采集](experiments/async/capture.mjs)维护异步证据。修改已封存的模块会使历史指纹失效。
- [公开验收](experiments/async/public.mjs)与[实现投影](experiments/async/bridge.mjs)分开。[动作表](experiments/async/operators.mjs)、[计时比较](experiments/async/benchmark.mjs)和[交互数据](experiments/async/explorer/build.mjs)使用固定证据。[测试](test/async.test.mjs)、[契约测试](test/contracts.test.mjs)及[取商测试](test/quotients.test.mjs)对应[第十期报告](experiments/async/report.md)。

新增应用时先提供独立设计、动作适配器、观测与可复位夹具，再决定是否修改通用模块。应用的保存或恢复策略不进入通用图算法。

## 源码、行为关系与证明

- [Clang 子集](src/behavior/clang.mjs)与[Rust 分配器 MIR](src/behavior/rust-mir.mjs)都输出[同一套指令、控制流和读写摘要](src/behavior/ir.mjs)。未知和协议拒绝分开返回。
- [参数消去与局部重算](src/behavior/erasure.mjs)、[区分后续与起点条件](src/behavior/difference.mjs)、[关系幂](src/behavior/powers.mjs)和[集合迭代](src/behavior/orbit.mjs)作用于模型。[上近似](src/behavior/cover.mjs)与[证书复核](src/behavior/check-cover.mjs)分开。
- [Shadow 源码与采集](experiments/behavior/native.mjs)、[编译对照](experiments/behavior/compile.mjs)、[动作](experiments/behavior/actions.mjs)、[参数签名](experiments/behavior/partition.mjs)和[查询](experiments/behavior/query.mjs)承担具体类型、环境与观测选择。
- [投影定理](experiments/behavior/Quotient.lean)独立于应用。[掩码证明](experiments/behavior/Replay.lean)含两段[生成定义](experiments/behavior/emit-lean.mjs)。[归档](experiments/behavior/archive.mjs)、[独立审计](experiments/behavior/audit.py)、[测试](test/behavior.test.mjs)与[第十一期报告](experiments/behavior/report.md)说明如何复验。

## 行为中间语言与可复用的结论

- [第十二期报告](experiments/transfer/report.md)、[数学条件](docs/transfer.md)和[接入约定](experiments/transfer/protocol.md)分别解释实际证据、保真方向和样本边界。[入口](experiments/transfer/cli.mjs)通过[登记表](experiments/transfer/registry.mjs)加载适配器，[采集与验证](experiments/transfer/run.mjs)处理固定证据和独立复采。
- [关系和反例](src/transfer/challenge.mjs)负责观察记录、同一后续的分叉、最少字段搜索和证书复算。[条件写入](src/transfer/frame.mjs)与[结果和约束](src/transfer/laws.mjs)接收明确前提。应用实例分别放在[作用提取](experiments/transfer/frame.mjs)和[规则应用](experiments/transfer/laws.mjs)。
- 每个适配器目录独立保存采集、归档、复算和边界说明。见 [Rhythm](experiments/transfer/rhythm/notes.md)、[Storybook](experiments/transfer/storybook/notes.md)、[Wave](experiments/transfer/wave/notes.md)、[Paint](experiments/transfer/paint/notes.md)、[Shadow](experiments/transfer/shadow/notes.md) 与 [Vox 和 Wave](experiments/transfer/vox/notes.md)。
- [通用定理](experiments/transfer/Laws.lean)、[首个匹配](experiments/transfer/rhythm/FirstMatch.lean)和[精确预算](experiments/transfer/vox/Budget.lean)各自注明可外推的对象。[关系测试](test/transfer.test.mjs)、[观察保持测试](test/transfer-frame.test.mjs)、[定理匹配测试](test/transfer-laws.test.mjs)与各项目的 `test.mjs` 由 `npm run verify:transfer` 一起执行。

## 版本变化、策略与证明前提

- [第十三期报告](experiments/maintenance/report.md)、[数学推导](docs/maintenance.md)和[协议](experiments/maintenance/protocol.md)给出实际问题、一般命题及样本边界。[入口](experiments/maintenance/cli.mjs)通过[登记表](experiments/maintenance/registry.mjs)调用[采集与复验](experiments/maintenance/core.mjs)。
- [表达式及来源](src/maintenance/ir.mjs)检查合法性和静态依赖。[两个解释器](src/maintenance/evaluate.mjs)计算结论与读取轨迹。[增量计算](src/maintenance/maintain.mjs)比较文件、静态语义、逐单元读取与整条约束复用，提供外部证书重放。[基准入口](experiments/maintenance/bench.mjs)只计已准备的模型。
- [策略查询](src/maintenance/policy.mjs)求共同动作、冲突历史和最粗划分。[七个要求](experiments/maintenance/requirements.json)经[投影](experiments/maintenance/policy.mjs)作用于 [Paint](experiments/maintenance/paint/notes.md) 和 [Shadow](experiments/maintenance/shadow/notes.md)。[Storybook](experiments/maintenance/storybook/notes.md) 单独检验尝试次数。
- [离线交互页](experiments/maintenance/explorer/index.html)从相同的七次查询[生成并检查](experiments/maintenance/explorer/build.mjs)。[测量记录](experiments/maintenance/measurements.json)单列原始成对样本和确定性工作量。
- [可达集合](src/maintenance/reach.mjs)和[图对照](experiments/maintenance/reach.mjs)沿用第十一期归档。[读取保持](experiments/maintenance/Incremental.lean)、[策略条件](experiments/maintenance/Policy.lean)、[最粗可行划分](experiments/maintenance/Coarsest.lean)、[次数界](experiments/maintenance/RetryBound.lean)由[声明核对](experiments/maintenance/proof.mjs)分别验证。

## 先封存选择，再运行原件

- [第十四期报告](experiments/prospective/report.md)、[观察与最小补测条件](docs/prospective.md)、[预注册协议](experiments/prospective/protocol.md)和[四个固定版本对](experiments/prospective/cohort.json)解释问什么、选什么以及取证顺序。
- [命令入口](experiments/prospective/cli.mjs)、[运行编排](experiments/prospective/core.mjs)和[程序身份](experiments/prospective/registry.mjs)负责固定版本、隔离工作目录和阶段封存。[计划](src/prospective/plan.mjs)只接受适配器给出的描述和基线。[复验](src/prospective/records.mjs)重建清单、执行判断、失效依赖和审计统计。
- TypeScript [发现和受限语法](experiments/prospective/typescript/frontend.mjs)、[求值](experiments/prospective/typescript/evaluate.mjs)、[输入](experiments/prospective/typescript/inputs.mjs)与[原件执行](experiments/prospective/typescript/adapter.mjs)分开。Deck 由[固定源切片](experiments/prospective/deck/source.mjs)、[边界与路径](experiments/prospective/deck/semantics.mjs)、[夹具](experiments/prospective/deck/fixtures.mjs)与[执行器](experiments/prospective/deck/run.mjs)单独接入。
- [一般命题](experiments/prospective/Prospective.lean)与[原件对照页](experiments/prospective/explorer/index.html)回答不同问题。前者检查适用条件下的数学结论，后者查看一条输入是否有实际观察支持。
- [主试验](experiments/prospective/evidence/plan.json)与[小预算试验](experiments/prospective/supplement/plan.json)各自保存程序、计划、选跑和审计。用[计量入口](experiments/prospective/measure.mjs)复算，或用[查看器生成器](experiments/prospective/explorer/build.mjs)核对页面与归档。
- [历史选择器](experiments/prospective/challenge/select.mjs)只按闭包变更挑选版本。[补测命令](experiments/prospective/frontier/cli.mjs)读取这份计划的旧输入，由[条件差异](experiments/prospective/frontier/guards.mjs)推导新输入，对应[未命中保持定理](experiments/prospective/frontier/Guards.lean)。它独立于原计划与审计，见[适用范围](experiments/prospective/frontier/notes.md)。
- [Rust 加细](experiments/prospective/refinement/run.mjs)补测实际字段与页数判断的边界，对应[移动检查的证明](experiments/prospective/GuardMove.lean)。[有限求解器](experiments/prospective/separation/solve.mjs)只在给定的相容世界中求成本最小的区分检查。
- [离线复验](experiments/prospective/check.mjs)与[负对照](experiments/prospective/check.test.mjs)核对上述证据及引用。[三版本合成回归](test/prospective-rebinding.test.mjs)通过第十三期维护器核对回答保持、读集变化和下一版失效的顺序。

## 约束和源码编译

- [第十五期报告](experiments/compile/report.md)、[操作语义和保真条件](docs/compilation.md)、[协议](experiments/compile/protocol.md)与[固定入口和版本](experiments/compile/cohort.json)分开保存。入口用[独立命令](experiments/compile/cli.mjs)，避免改变第十四期已经绑定的程序身份。
- [契约](src/compile/constraints.mjs)检查变量作用域和域包含关系。[行为表达式与后态更新](src/compile/ir.mjs)定义可求值的语义。[义务判定](src/compile/obligations.mjs)区分设计冲突、实现反例和未知。[增量前提](src/compile/incremental.mjs)分开处理来源与判定的复用。
- [TS](experiments/compile/ts/adapter.mjs)、[Python](experiments/compile/python/adapter.mjs)、[Rust](experiments/compile/rust/adapter.mjs) 和 [C++](experiments/compile/cpp/adapter.mjs) 各自解析源码和运行原件。业务数值留在[独立需求文件](experiments/compile/contracts/)。
- [状态依赖与划分](experiments/compile/projection/analyze.mjs)操作同一状态模式的动作集。[归档对应](experiments/compile/projection/archives.mjs)负责将状态和反例路径接回原件记录。[交互页](experiments/compile/explorer/index.html)可以更换观察目标与保留字段。

- [人可读的声明](experiments/compile/contract-text.mjs)编译到相同的契约 AST。[离线查询](experiments/compile/views/ask.mjs)用本地新约束查询已归档的关系和原件轨迹。[观察义务](experiments/compile/views/analyze.mjs)对声明域检查同一观察能否唯一确定全部返回或各条验收结果，并给出最小增补。
- [主批](experiments/compile/evidence/plan.json)、[首批恢复核对](experiments/compile/recovery-compare.mjs)、[对象续行](experiments/compile/continuation/notes.md)、[合成草稿](experiments/compile/projection/flush/check.mjs)、[独立异常和历史对照](experiments/compile/projection/control-plan.json)与[离线复验](experiments/compile/check.mjs)分别保留证据。

## 失败路径和恢复约束

- [第十六期](experiments/retry/report.md)沿[实验协议](experiments/retry/protocol.md)比较一次成功、失败后直接重试与显式恢复。看[一般证明](docs/retry.md)时区分任意有限后续、有限表的求解及原件实测。
- [有序 IR](src/retry/ir.mjs)复用第十五期的类型和表达式，记录中断前的写入、调用、事件和在途义务。[两路契约](src/retry/contract.mjs)核对前提、退出、动作身份及观察。外调没有结果时保留未知。
- [闭包细分](src/retry/refine.mjs)、[改名交换](src/retry/rename.mjs)、[有限冲突核](src/retry/conflict.mjs)不引用业务类。[求解实验](experiments/retry/laws.mjs)才定义动作集、候选策略与模型来源，使用[验收声明](experiments/retry/contracts/README.md)，生成[可复算结果](experiments/retry/evidence/laws.json)。
- [Storybook 前端](experiments/retry/storybook/frontend.mjs)和[调用点](experiments/retry/storybook/context.mjs)从类型语法树恢复复制调用前后的顺序。[原类运行](experiments/retry/storybook/native.mjs)与[恢复补测](experiments/retry/storybook/saturation.mjs)分开保留。
- [Shadow 语法](experiments/retry/shadow/extract.mjs)、[转移](experiments/retry/shadow/model.mjs)和[受控环境](experiments/retry/shadow/fixtures.mjs)分开。真实 Qt 协调器与控制器切片使用不同驱动，未覆盖的订阅者不能由桩推断。
- [工作线程对照](experiments/retry/shadow/worker/cli.mjs)检查异常经过字符串转换后还保留了什么。[目录库提取](experiments/retry/catalog/extract.mjs)定位 Rust 中的提交和回执顺序，[版本模型](experiments/retry/catalog/model.mjs)给出重试关系。
- [跨层补测](experiments/retry/shadow/cross/cli.mjs)跟进空错误消息分支，把工作线程返回值、回执是否被接受和控制器发布的状态消息逐条对应，保留[五条轨迹](experiments/retry/shadow/cross/evidence.json)。
- [独立命令](experiments/retry/cli.mjs)读取模型和声明。[离线复验](experiments/retry/check.mjs)核对存档、判定和反例，[单测](test/retry.test.mjs)覆盖缺失前提、未配对回调与错误复用。[交互页生成器](experiments/retry/explorer/build.mjs)从复算后的证据生成[本地页面](experiments/retry/explorer/index.html)。

## 从约束生成探针并跟踪证据

- [评价入口](scripts/evaluate.mjs)从[已绑定的版本与观察](experiments/assurance/evaluate.mjs)列出每条要求的证据、未决范围和下一次探针。[违反数上下界](src/assurance/bounds.mjs)只根据已给出的原件记录和输入约束计算。`--audit` 单独加入全量对照。

- [第十七期入口](scripts/assure.mjs)按[协议](experiments/assurance/protocol.md)连接固定版本、独立[验收条件](experiments/assurance/contracts/README.md)、选测、实际执行和冷对照。原有 `scripts/sbs.mjs` 与 `package.json` 是第十四期归档的字节依赖。
- [有限行与检查](src/assurance/model.mjs)调用第十五期的类型推断和第十六期的逐点求值。[选择器](src/assurance/select.mjs)处理同观察下的相反判定、变更和预算。[计划与证据](src/assurance/archive.mjs)记录哪些行可继续使用，以及原件和预测在哪里分开。
- [历史前端](experiments/assurance/history/syntax.mjs)、[模型](experiments/assurance/history/model.mjs)和[原类入口](experiments/assurance/history/adapter.mjs)独立于 [Rust 源码提取](experiments/assurance/writer/source.mjs)、[消息与事务判定](experiments/assurance/writer/adapter.mjs)及[原件驱动](experiments/assurance/writer/probe.rs)。每条路径都保留有序事件与结束事实。
- [观察复验](experiments/assurance/observation/check.py)将受限分类问题交给[已验收的有限关系检查器](experiments/observation-certificates/generic-query/core.py)。[条件与证明](docs/assurance.md)讨论切点、晚到写入和何时能把一条保证延至任意有限步。[实验报告](experiments/assurance/report.md)列出实际计数和未覆盖情形。
- [选测对照](experiments/assurance/metrics.mjs)从封存的实际轨迹复算固定顺序、均匀抽样与约束指导的差异。[在途写入](experiments/assurance/overlap/notes.md)与[配对计时](experiments/assurance/timing/notes.md)分别检查重试条件和编译后选测能省的时间，独立于主批取证额度。

## 从设计到有限模拟，从需求到步数保证

- [第十八期入口](scripts/refine.mjs)用[独立设计](experiments/refinement/design.json)检查粗状态上的允许转移。[模拟检查](src/refinement/simulation.mjs)处理声明域、正常前缀、反例、效果和进度，设计之外的语义交给适配器。
- [历史解释器](experiments/refinement/history.mjs)从已封存的语句产生细状态转移。[原类复验](experiments/refinement/native.mjs)把隔离执行与模型分开记录。
- [保留要求](experiments/refinement/retention.json)只指定事件和作用域。[反向距离和投影](experiments/refinement/retention.mjs)求安全步数和最少观察，另查编辑次数的归纳界。参见[推导](docs/refinement.md)与[结果](experiments/refinement/report.md)。

## 从部分读数到保障区域

- [第十九期入口](scripts/region.mjs)通过[编排](experiments/region/workflow.mjs)接入[顺序图](experiments/region/history/index.mjs)和[单次合同](experiments/region/compiled/index.mjs)。前者恢复退出、复制与后态，后者保留完整合同格与独立原件点。原件复采能力和来源资格各归对应适配器。
- [逐边监视与候选观察](src/region/compile.mjs)、[最短距离与极小条件](src/region/solve.mjs)、[独立校验](src/region/check.mjs)和[选测](src/region/probes.mjs)只操作带终结标记的有限关系。[读数与时限](experiments/region/readings.mjs)只在已核验的表内查询。
- [离线复验](experiments/region/verify.mjs)绑定实测记录并对替换要求重判。[模型计时](experiments/region/performance.mjs)和[原件配对](experiments/region/compiled/bench.mjs)分开核对。[数学条件](docs/region.md)和[实验记录](experiments/region/report.md)说明边界。

## 连续变更与证据撤回

- [第二十期入口](scripts/renew.mjs)接受[完整输入序列](experiments/renew/series.mjs)。[会话](experiments/renew/session.mjs)控制证书、初态读数和探针的生命周期，并可逐步从头重建对照。
- [历史动作的依赖](experiments/renew/history/dependencies.mjs)与[局部要求](experiments/renew/history/guard.mjs)决定哪些边需要重判。[合同切面](experiments/renew/compiled/index.mjs)分别检查网格、IR 与[原件绑定](experiments/renew/compiled/bindings.mjs)。
- [图差分](src/region/maintain.mjs)和[距离修复](src/region/repair.mjs)处理两类终结与观察投影，不读取应用字段。[配对计时](experiments/renew/measure.mjs)与[复核](experiments/renew/audit.mjs)分开。参见[推导](docs/renew.md)与[实验报告](experiments/renew/report.md)。

## 迁移资格与独立核验

- [第二十一期入口](scripts/qualify.mjs)依次衔接[源和旧证据封存](experiments/qualification/seal.mjs)、[静态解释](experiments/qualification/static/index.mjs)、[选择与推断](experiments/qualification/plan.mjs)、[受限进程中的原件裁判](experiments/qualification/judge/index.mjs)与[对照](experiments/qualification/audit.mjs)。[一步投影](experiments/qualification/region.mjs)只需清单和选择性复采。
- [独立核验器](src/attest/index.mjs)自行核查[局部递推](src/attest/equation.mjs)，必要时走原全验。[配对计量](experiments/qualification/review.mjs)与[补采](experiments/qualification/fill.mjs)的成本分开。见[数学条件](docs/qualification.md)与[报告](experiments/qualification/REPORT.md)。
- [不透明布尔函数](experiments/qualification/opaque/index.mjs)只处理有显式纯性前提的单调用点。[事后核对](experiments/qualification/opaque/verify.mjs)把代表回执和其余行分开使用。

## 一次运行中的可判定性

- [第二十二期命令](scripts/diagnose.mjs)从[两次推入](experiments/diagnosis/history/index.mjs)、[双通知反例](experiments/diagnosis/double/index.mjs)和[Shadow 调度档案](experiments/diagnosis/shadow/index.mjs)恢复证据。[要求与观测协议](experiments/diagnosis/questions.mjs)分别给出所问标签和可用动作。
- [状态与读数后继](src/diagnose/arena.mjs)、[最坏步数](src/diagnose/solve.mjs)、[独立校验](src/diagnose/check.mjs)只接收有限关系。[局部查询](experiments/diagnosis/workflow.mjs)保留已采取的次优动作，[计量](experiments/diagnosis/measure.mjs)分离构图、求解、证书和执行。见[推导](docs/diagnosis.md)与[实验结果](experiments/diagnosis/REPORT.md)。

## 从程序结构到定理前提

- [第二十三期入口](scripts/recognize.mjs)通过[证书与版本对照](experiments/recognition/pipeline.mjs)连接 [TS 绑定](experiments/recognition/ts/bindings.mjs)、[集合操作识别](experiments/recognition/ts/scan.mjs)及 [Clang 单槽提取](experiments/recognition/shadow/scan.mjs)。[判定内核](src/recognize/index.mjs)只接收源事实和[声明的适用域](experiments/recognition/contract.json)。
- [投影复核](experiments/recognition/challenge.mjs)用单坐标扰动检查字段差和见证。[整批研究](experiments/recognition/study.mjs)先生成条件结论，再用[独立回调夹具](experiments/recognition/judge/index.mjs)和[人工表](experiments/recognition/manual.json)进行[对照](experiments/recognition/compare.mjs)。见[条件定理](docs/recognition.md)和[实验报告](experiments/recognition/REPORT.md)。
- [同源存储访问](src/recognize/neighbors.mjs)只枚举候选关联。[条件探针](src/recognize/probes.mjs)计算重入或异常下的在途数、占用和下次准入，由[跨入口对照](experiments/recognition/confront.mjs)匹配[受控原件](experiments/recognition/cross/index.mjs)。真实可达性另证。

## 需求驱动的局部补证

- [第二十四期入口](scripts/evaluate.py)接收源码与独立的约束，由[编排](src/feedback/flow.py)划分重新取证和复用范围。[依赖核对](src/feedback/runtime.py)固定 Theory26 规则，[OCR 适配器](src/feedback/ocr.py)管理 Python 前端、可执行范围、执行隔离和外部观测。
- [关系表](src/feedback/relation.py)按完整前态与动作补一条转换，展开新可达状态。[监视器和双距离核验](src/feedback/solve.py)计算保证步数和未决点，[依赖图](src/feedback/ledger.py)记录每次保留与撤回。[数学条件](docs/feedback.md)列出结论需要的覆盖和重复性假设。
- [离线复验](experiments/feedback/replay.py)只通过命令行提交输入，[独立连续回放](test/feedback/test_witness.py)检查失败后重试的对象身份，[依赖核对](test/feedback/test_ledger.py)重建各轮生效的证据。见[实测结果](experiments/feedback/REPORT.md)。

## 跨语言运行与作用域

- [入口](scripts/evaluate.py)经[适配器接口](src/feedback/ports.py)将原始源码交给对应前端。两个实现共用单步关系、监视器、双距离、预算和依赖图。[共同语义](docs/portable.md)说明状态投影、身份重命名和规格相容条件。
- [TypeScript 前端](src/feedback/typescript/frontend.mjs)复用第二十三期的绑定、提取和切片定位。[命令解释](src/feedback/promote.py)从 IR 计算后态。[受控执行](src/feedback/typescript/native.mjs)在[独立 Node 进程](src/feedback/typescript/bridge.mjs)中核对键、原件执行次序和取消效果。
- [跨语言验收](experiments/portable/replay.py)、[Python 证据重签](experiments/portable/ocr.py)和[专项测试](test/portable/)均有复验入口。参见[第二十五期报告](experiments/portable/REPORT.md)。

## 需求兼容性与实现约束

- [统一入口](scripts/evaluate.py)接收显式设计或原始源码。多份需求共享[监视器](src/feedback/monitor.py)。[设计校验](src/compatibility/schema.py)划定响应空间，[实现转换](src/compatibility/fixed.py)把完整 STEP 关系限制为每格一个固定响应。
- [求解器](src/compatibility/solve.py)计算可保证步数、上界和冲突子集。[发证入口](src/compatibility/certificate.py)绑定工具与输入，[独立检查器](src/compatibility/check.py)另行解释需求并检查局部等式与见证。[投影检查](src/compatibility/projection.py)跟踪响应分组、策略闭包和状态区分下界。
- [设计穷举对照](experiments/compatibility/replay.py)、[结构复核](experiments/compatibility/structure.py)、[源码重采](experiments/compatibility/sources.py)与[专项测试](test/compatibility/)分开运行。见[数学条件](docs/compatibility.md)和[第二十六期报告](experiments/compatibility/REPORT.md)。

## 响应覆盖和缺失的调用契约

- [源码入口](scripts/closure.mjs)从[固定版本](src/closure/source.mjs)或文件输入，交给[受限 AST 前端](src/closure/frontend.mjs)和[直接调用分析](src/closure/callers.mjs)。[边界约定](src/closure/domain.mjs)独立于源码提取。
- [路径划分](src/closure/partition.mjs)按短路、调用和清理语义展开。[证书](src/closure/certificate.mjs)由[逐点解释器](src/closure/check.mjs)核验，[入口条件与投影](src/closure/project.mjs)只导出已封闭的响应集合。[版本对照](src/closure/compare.mjs)检查行为差异和必需输入。
- [探针](experiments/closure/probe.mjs)只在[隔离切片](experiments/closure/native.mjs)中执行。[复验脚本](experiments/closure/replay.mjs)区分归档复核与原件重采。参见[数学条件](docs/closure.md)、[测试](test/closure/)与[第二十七期报告](experiments/closure/REPORT.md)。

## 外部效果与重试

- [命令行](scripts/commitment.mjs)串起[源码提取](src/commitment/frontend.mjs)、[固定边界](experiments/commitment/boundary.mjs)和[受控重采](experiments/commitment/capture.mjs)。[原件异步切片](experiments/commitment/native.mjs)与[本地状态继续执行](experiments/commitment/local.mjs)分别核对[故障模型](experiments/commitment/protocol.mjs)和后续义务。
- [效果计数与动作条件](src/commitment/obligations.mjs)及[观测投影](src/commitment/observation.mjs)编译为有限表。[策略生成器](src/commitment/decision.mjs)枚举观测子集，[独立核验器](src/commitment/check.mjs)复核共同选择和极小性，[证书](src/commitment/certificate.mjs)关联请求、来源、动作和作用域。见[数学条件](docs/commitment.md)、[测试](test/commitment/)和[第二十八期报告](experiments/commitment/REPORT.md)。

## 同一代义务的安全和期限

- [入口](scripts/obligation.py)读取[声明协议](src/obligation/protocol.py)，也能从[版本固定的原件](src/obligation/pins.py)或归档接入[已有源关系](src/obligation/bridge.py)。[Storybook](src/obligation/storybook.py)与 [OCR](src/obligation/ocr.py)分别解释本地作用和来源。
- [义务监视器](src/obligation/machine.py)生成[积关系](src/obligation/product.py)，复用原有双距离求解，并接入[守恒复核](src/obligation/balance.py)、[严格商](src/obligation/quotient.py)、[动作置换](src/obligation/symmetry.py)与[期限证书](src/obligation/residence.py)。[证书入口](src/obligation/certificate.py)绑定来源、需求与工具版本。
- [原件连续重放](experiments/obligation/replay.py)和[分项计时](experiments/obligation/cost.py)独立于求解。见[数学条件](docs/obligation.md)、[测试](test/obligation/)与[第二十九期报告](experiments/obligation/REPORT.md)。

## 调度权限和最弱环境条件

- [CLI](scripts/environment.py)通过[来源选择](src/environment/source.py)复用第 29 期受控回执，或只读核对 [Paint 的 C 切片](experiments/environment/paint/cut.py)与 [Vox 的 Rust 切片](experiments/environment/vox/cut.py)。[请求检查](src/environment/contract.py)限制静态来源的步数和动作权限。
- [全信息求解](src/environment/game.py)由[局部证书检查](src/environment/check.py)核验。[服务窗口和状态约简](src/environment/policy.py)与[粗观察求解](src/environment/coarse.py)共享同一关系。[证书](src/environment/certificate.py)串起证据绑定、双距离、调度约束与重算。
- [原件区分路径](experiments/environment/replay.py)、[归档对照](experiments/environment/lineage.py)、[计时](experiments/environment/measure.py)和[独立穷举对照](test/environment/test_oracle.py)分离。参见[数学条件](docs/environment.md)与[第三十期报告](experiments/environment/REPORT.md)。

## 调用者权限、观察和部署条件

- [CLI](scripts/enforcement.py)通过[证书](src/enforcement/certificate.py)复核原调度与[来源](src/enforcement/admission.py)。[TypeScript 调用点](src/enforcement/callers.mjs)提供代码位置和顺序，[入口适配](src/enforcement/storybook.py)把受限调用契约映射到旧积图。
- [控制权检查](src/enforcement/control.py)复用原求解器，[观察判据](src/enforcement/observe.py)比较当前观测与通知历史。[逐期证据](src/enforcement/ledger.py)和[词域分账](src/enforcement/domain.py)分别检查缺口与限制代价。
- [原件切片](experiments/enforcement/native.mjs)执行两种调用次序，[轨迹核对](src/enforcement/witness.py)匹配义务和实际前缀。见[数学条件](docs/enforcement.md)、[专项测试](test/enforcement/)和[第 31 期报告](experiments/enforcement/REPORT.md)。

## 需求反推能力与成本

- [CLI](scripts/capabilities.py)接收[词数门槛和价格](experiments/capabilities/requirements.json)，由[证书编排](src/capabilities/certificate.py)先重发行为空间和入口权限的归档证书，再为同一作用域的能力选择发证。
- [Storybook 接口](src/capabilities/storybook.py)不给不同计步口径共用权限。[观察和容量](src/capabilities/sensors.py)复用粗观察求解与核验，区分精确分离和单个安全规则的保留量。[通知](src/capabilities/history.py)与[有限记忆](src/capabilities/memory.py)只读取声明可交付的历史。
- [方向判定](src/capabilities/decision.py)、[补证账本](src/capabilities/evidence.py)、[假设权限成本](src/capabilities/authority.py)和[跨调用对照](src/capabilities/boundary.py)在已有关系与证书上操作，不新增求解内核。见[数学条件](docs/capabilities.md)、[专项测试](test/capabilities/)和[第三十二期报告](experiments/capabilities/REPORT.md)。

## 跨调用身份与共同见证

- [CLI](scripts/call_link.py)从候选证书之外的[受阅归档](src/call_link/admission.py)加载固定来源；[封闭路径核对](src/call_link/paths.py)仅接收单响应、单分支并完整覆盖的声明关系。
- [Paint](src/call_link/paint.py)负责带类型的字节位置及原样接线；[Vox](src/call_link/vox.py)负责线标识、代次和声明期限。[证书](src/call_link/certificate.py)重新核验外部固定证据、原有 compatibility、obligation 及 environment 内证，不另建求解器。见[数学条件](docs/call-link.md)、[报告](experiments/call-link/REPORT.md)、[专项测试](test/call_link/)。

## 可选能力偏序与反链覆盖

- [CLI](scripts/capability_frontier.py)对[固定来源](src/capability_frontier/admission.py)和[手动入口能力](src/capability_frontier/storybook.py)绑定可选增广前提，复用已有全信息、入口守卫与记忆内证；不会把变更了的时钟、必需动作或真实权限当成同一作用域。
- [反链结构覆盖](src/capability_frontier/cover.py)生成和独立核验子立方体树，保留未覆盖域；[证书编排](src/capability_frontier/certificate.py)核对六个边界点，价格独立于行为可行性。见[数学条件](docs/capability-frontier.md)、[报告](experiments/capability-frontier/REPORT.md)、[专项测试](test/capability_frontier/)，独立 oracle 与分项计时均为实验对照，不是新行为求解器。

## 同一快照的新输出与旧下界复用

- [CLI](scripts/readout_reuse.py)由[固定归档与源字节检查](src/readout_reuse/admission.py)和[源标签适配](src/readout_reuse/case.py)确定作用域，不把冻结证书变为实时运行承诺。复用现有 adaptive-observation 独立 checker 核验原来游戏的最优证明。
- [紧边与联合叶核验](src/readout_reuse/reuse.py)逐行投影并验证实际给定替代树，不新建优化器；[独立产品合取捷径](src/readout_reuse/chain.py)仅支持完整正质量、纯嵌套布尔字面量。[证书](src/readout_reuse/certificate.py)结合这些限定见证，分开既有联合参考和实际源漂移。见[数学条件](docs/readout-reuse.md)、[报告](experiments/readout-reuse/REPORT.md)、[专项测试](test/readout_reuse/)。

## 固定策略的时域秩

- [CLI](scripts/horizon_rank.py)通过[归档准入与证书](src/horizon_rank/certificate.py)复核旧 Storybook 驱动的来源、必需项和计步，和手动入口能力域分开。
- [固定策略秩](src/horizon_rank/rank.py)独立核对通过距离、局部失效、已知坏边和未知边，支持命令步与到达边界的统一 phase。原全前缀求解器及其证书不改。
- [时域前沿](src/horizon_rank/frontier.py)复用原粗观察删除核与词计数器，核对必要子树和生效区间；[全掩码参考](src/horizon_rank/reference.py)为可选独立对照。见[数学条件](docs/horizon-rank.md)、[报告](experiments/horizon-rank/REPORT.md)及[专项测试](test/horizon_rank/)。

## 策略要求加强与局部证据修复

- [CLI](scripts/strategy_rebind.py)使用[明示合成的五世界](src/strategy_rebind/fixture.py)，固定来源、同一快照与只读查询，不以第三十四期的能力备选名字暗示真实运行主体。
- [局部策略修复](src/strategy_rebind/local.py)复用已由原生 checker 验过的旧下界及上界索引，对照精确输入支持后仅重验变更子树；[证书](src/strategy_rebind/certificate.py)分开最坏费用、总费用参考及未知/反驳对照。见[数学条件](docs/strategy-rebind.md)、[报告](experiments/strategy-rebind/REPORT.md)、[专项测试](test/strategy_rebind/)。

## 固定源码作用域内的状态消去

- [CLI](scripts/state_erasure.mjs)由[归档准入](src/state_erasure/admission.mjs)固定实际头文件字节、AST、串行夹具与捕获收据。[源资格](src/state_erasure/source.mjs)复用现有 AST 前端，只核对受限类型、引用与操作链；通用语言语义未获证。
- [逐边核验](src/state_erasure/finite.mjs)独立对照原始 before/after/return 和完整声明关系；[投影及见证](src/state_erasure/projections.mjs)复用已有最小商与区分器。[证书](src/state_erasure/certificate.mjs)绑定作用域、身份、时钟、工具与实际原件记录。见[数学条件](docs/state-erasure.md)、[报告](experiments/state-erasure/REPORT.md)和[专项测试](test/state-erasure.test.mjs)。生产并发、析构和真实内存效果不在本期证明的范围内。

## 确定性词数的局部变化

- [CLI](scripts/word_delta.py)通过[归档源产品重绑](src/word_delta/admission.py)核对 driver 的源点、时钟、必需动作、完整产品行；[局部允许位置](src/word_delta/impact.py)复用已核验的全载体稳定事实，不将安全子集当成最大稳定集合。
- [有符号词数差](src/word_delta/count.py)核验确定性标签边、旧前缀和后缀表、变化后缀影响域；只有标签和后继全部保留才给出新增不同词数。[证书](src/word_delta/certificate.py)分开已知安全词与未知后缀的乐观上界。见[数学条件](docs/word-delta.md)、[报告](experiments/word-delta/REPORT.md)、[专项测试](test/word_delta/)。


## 同一细关系中新观察的资格与共同最小商

- [CLI](scripts/observation_family.mjs)通过[归档准入](src/observation_family/admission.mjs)与[源适配](src/observation_family/archive.py)重用已验 C++ 夹具、Storybook 源义务证据和 Vox 声明帧；分别绑定源身份、资格、作用域、细关系和基础商。[标签批次](src/observation_family/labels.py)复用现有监视器 DSL，不将缺失读数解释成 false 或 null。
- [通用关系核验](src/observation_family/relation.mjs)检查纤维因子与区分后缀，利用原最小商与独立 checker 核验细化及等价关系交。[证书](src/observation_family/certificate.mjs)接受单独的未来观察请求，不更改源动作与启用性；见[数学条件](docs/observation-family.md)、[报告](experiments/observation-family/REPORT.md)、[专项测试](test/observation-family.test.mjs)。未决观察不会推出完整共同商，真实运行仍是 UNKNOWN。

## 固定联合监视器的终点支持与计数

- [CLI](scripts/monitor_histogram.py)通过[证书](src/monitor_histogram/certificate.py)及[Storybook 适配](src/monitor_histogram/storybook.py)重绑既有源产品、策略与时钟，核对已给定标号商的观察、允许动作和后继类一致；不寻找新商，也不增加运行时观察资格。
- [支持计数](src/monitor_histogram/support.py)核验逐层状态集合与不同词的计数，分开路径重数、空支持、显式阻塞和未知；同一终点分布通过 zeta/Möbius 变换支持任意声明谓词。[独立对照](src/monitor_histogram/controls.py)检查边际不足、路径重复与非空全称，终点分布不是跨片段可复合关系。见[数学条件](docs/monitor-histogram.md)、[报告](experiments/monitor-histogram/REPORT.md)、[专项测试](test/monitor_histogram/)。


## 源资格化的行为切面

- [CLI](scripts/qualified_cut.mjs)由[归档准入](src/qualified_cut/admission.mjs)固定来源身份，并通过[窄前端](src/qualified_cut/frontends.mjs)重用 Wave C++ 已获证收集记录和 Shadow Rust CAS 源语义资格；方法和微步时钟、位置及调用者前驱互不替代。
- [切面编译](src/qualified_cut/compile.mjs)复用原 BIL 类型及值求值器，检查精确格覆盖、前读、写入与有序效果；未按要求过滤的关系与下游策略分离，未获证上界保持 OPEN。[证书](src/qualified_cut/certificate.mjs)固定源跨度、作用域与控制身份，不赋予真实运行权限。见[数学条件](docs/qualified-cut.md)、[报告](experiments/qualified-cut/REPORT.md)、[专项测试](test/qualified-cut.test.mjs)。

## 已资格化关系的长时域不同词阈值

- [CLI](scripts/threshold_transfer.py)由[Storybook 归档适配](src/threshold_transfer/storybook.py)重用原生源产品与已校验保守策略，固定完整动作、时钟、载体身份及受控变化，实际运行仍 UNKNOWN。
- [路径重数与阈值](src/threshold_transfer/count.py)按第四十一期的完整标签关系同步路径历史分组，独立核对相同时域的重数，并以精确足够宽的截断矩计算不同词阈值；不会将未决/阻塞作为确定成功或推出全分支保障。[截断幂](src/threshold_transfer/power.py)检查每层矩阵数值与支持，支持向下截断复用和受控变化的局部脏点积。[证书](src/threshold_transfer/certificate.py)区分来源资格、算术复验和合成对照。见[数学条件](docs/threshold-transfer.md)、[报告](experiments/threshold-transfer/REPORT.md)、[专项测试](test/threshold_transfer/)。

## 类型化依赖端口与当前证据重绑

- [CLI](scripts/certificate_dag.py)由[OCR 归档适配](src/certificate_dag/ocr.py)复用原有四对象与源关系逐点核验，在固定源、时钟、环境、完整状态和实际采证身份中导出局部语义端口、覆盖与见证；并非新运行时语义。
- [端口类型与方向](src/certificate_dag/ports.py)区分精确值、上下界、未知和当前见证。[有限依赖链](src/certificate_dag/dag.py)核对规则书与消费的投影，语义值复用时独立重绑当前提供者。[贡献索引](src/certificate_dag/aggregates.py)核对当前声明名册、删除极值和替换反例；[证书](src/certificate_dag/certificate.py)检查归档及声明控制，不自动推定隐含依赖或当前权限。见[数学条件](docs/certificate-dag.md)、[报告](experiments/certificate-dag/REPORT.md)、[专项测试](test/certificate_dag/)。


## 有限可见历史和持久记忆

- [CLI](scripts/incoming_window.mjs)由[归档准入](src/incoming_window/admission.mjs)复用 Wave 已资格化关系及观察 DSL，经[Storybook 固定保留域](src/incoming_window/storybook.py)核对产品行和实际起始前缀；不把保留命令或数学读数升级为真实运行权限。
- [同步对图](src/incoming_window/pairs.mjs)区分当前端点、刚消费的末边、前后读数与证据缺口；[最长秩和环核验](src/incoming_window/rank.mjs)检查实际祖先闭包或合格反例路径，不枚举所有历史词。[初始化记忆](src/incoming_window/memory.mjs)独立检查给定有限更新表的可达产品，非一般记忆最小化；[证书](src/incoming_window/certificate.mjs)绑定源和观察作用域。见[数学条件](docs/incoming-window.md)、[报告](experiments/incoming-window/REPORT.md)、[专项测试](test/incoming-window.test.mjs)。

## 同一安全命题的比较与局部不变量

- [CLI](scripts/safety_benchmark.py)通过[固定案例](src/safety_benchmark/cases.py)重绑已资格化 Storybook 保守策略，并用[共享前缀参照](src/safety_benchmark/prefix.py)与原有状态秩核验相同命令时域、必需/非空、最短终止相位、见证与安全步数，不混入词数或活性目标。
- [声明相邻排斥 DSL](src/safety_benchmark/chain.py)检查完整描述符、读写足迹、局部前态及受影响谓词，按归纳证明全局不变量；巨大图只计公式。[证明](src/safety_benchmark/certificate.py)固定源资格与控制对照，[分项计时](src/safety_benchmark/timing.py)是单独可选小样本，不是判定依据或发布复验所需。见[数学条件](docs/safety-benchmark.md)、[报告](experiments/safety-benchmark/REPORT.md)、[专项测试](test/safety_benchmark/)。


## 持久观测器的闭合覆盖及采样间隔

- [CLI](scripts/persistent_observer.mjs)以[归档准入](src/persistent_observer/admission.mjs)复用 Wave、Storybook 固定已资格化关系、旧窗口证书及读数 DSL；[观测模型](src/persistent_observer/model.mjs)显式区分外部前后 q、初始化、输出时点、动作和返回是否隐藏。
- [覆盖及共同输出下界](src/persistent_observer/cover.mjs)逐一核验供给覆盖的所有原边与两两可达见证；[同步历史](src/persistent_observer/determinacy.mjs)仅判定已知初始全历史的共同读数，不综合最小信念机器。[端点间隔](src/persistent_observer/gaps.mjs)独立建立有限长度的端点像，不宣称恢复中间事件；[证书](src/persistent_observer/certificate.mjs)区分来源、供给覆盖、下界与采样精度。见[数学条件](docs/persistent-observer.md)、[报告](experiments/persistent-observer/REPORT.md)、[专项测试](test/persistent-observer.test.mjs)。

## 已资格化微步的可见局部结果与有限提升

- [CLI](scripts/weak_cut.mjs)由[归档准入](src/weak_cut/admission.mjs)复用 Stage42 Rust 已资格化切片、旧条件 interleaving 证据和切片 BIL；[局部模型](src/weak_cut/model.mjs)保存同资源/代次/调用实例的单次前置退出 token，区分真实源行、局部结果和未获证尾部。
- [逐纤维核验](src/weak_cut/lift.mjs)检查给定可见词接口的完整可达映射、隐藏中性、可见边和每个具体态的有限提升及残余变换，不寻找最小商或综合策略。[反例](src/weak_cut/controls.mjs)区分更强 C 读取观察、方法时钟、当前控制权及身份；[证书](src/weak_cut/certificate.mjs)绑定来源、作用域和见证，实际运行 UNKNOWN。见[数学条件](docs/weak-cut.md)、[报告](experiments/weak-cut/REPORT.md)、[专项测试](test/weak-cut.test.mjs)。


## 按时付费观测的下界、策略与采样成本

- [CLI](scripts/adaptive_sampling.mjs)通过[归档准入与 monitor 提升](src/adaptive_sampling/admission.mjs)复用 Stage47 源关系，分开当前状态、刚消耗末边及累计历史，固定 primitive 命令时钟、可靠计步和仅付费 q 的分析合同。
- [支持代数](src/adaptive_sampling/model.mjs)产生全部相容响应，[Bellman 与具体策略核验](src/adaptive_sampling/bellman.mjs)分别校验供给的局部最小最坏值及可达产品的最大前缀价格；[固定计划参照](src/adaptive_sampling/fixed.mjs)只枚举小 H 子集，允许逻辑早停。[模式代价对照](src/adaptive_sampling/mode_tradeoff.mjs)验证声明合成结构的紧记忆界。[证书](src/adaptive_sampling/certificate.mjs)绑定证据与范围，不运行应用或安装传感器。见[数学条件](docs/adaptive-sampling.md)、[报告](experiments/adaptive-sampling/REPORT.md)、[专项测试](test/adaptive-sampling.test.mjs)。

## 独立需求驱动的自动评估与归档补证

- [CLI](scripts/assess_sbs.py)由[固定源准入](src/assessment/admission.py)校验既有 Storybook 源关系、适配器、独立需求及至多两个连续阶段，沿用义务和环境核。
- [需求缺口与重绑定](src/assessment/plan.py)区分源点和产品上下文、已知前缀、批准归档和真实运行权限；不跳过未匹配的后继。[评估编排](src/assessment/runner.py)记录四个核心对象、策略下界/乐观上界与无过滤前缀，重放原生证明及路由，实际运行 UNKNOWN。见[数学条件](docs/assessment.md)、[报告](experiments/assessment/REPORT.md)、[专项测试](test/assessment/)。


## 原始 Python 字节、调用者域与类型化出口

- [CLI](scripts/python_qualification.mjs)通过[源、工具与解析配置准入](src/python_qualification/admission.mjs)和[静态 AST roster](src/python_qualification/frontend.py)复用第十五期已冻结的 guarded integer table template，不执行应用函数或模块。
- [调用资格](src/python_qualification/compile.mjs)把独立有限 caller 域的 membership 与正常返回交给已有 scalar BIL，另明确 RAISE、RETURN 和未知 OPEN，跟踪所有源分支及有序局部跨度。[历史绑定](src/python_qualification/archive.mjs)独立核验旧实际隔离观察与条件语义的对应；[证书](src/python_qualification/certificate.mjs)从原件字节和独立请求完整重提取，不让候选自报覆盖。见[数学条件](docs/python-qualification.md)、[报告](experiments/python-qualification/REPORT.md)、[专项测试](test/python-qualification.test.mjs)。

## 已资格化调用名册与独立退出约束

- [CLI](scripts/assess_call.py)由[固定源资格准入](src/assessment/qualified_calls.py)调用阶段 51 原核 AST-only 复验，保持源、作用域、分支、身份、有序事件与旧历史资格分离；不执行应用。
- [独立名册消费者](src/assessment/roster.py)复用三值监视器，显式区分合格 RETURN/RAISE、源 OPEN 与观察缺口；完整非空输入及语义覆盖才可证全部条件调用合格。报告沿用阶段 50 四对象键，完成时钟与驱动尝试时钟不混用，不推出跨调用保障。见[数学条件](docs/assessment-completion.md)、[报告](experiments/assessment-completion/REPORT.md)、[专项测试](test/assessment/test_qualified_calls.py)。

## 固定注册提供者与统一评估入口

- [CLI](scripts/assessment.py)与[静态分派及证据封装](src/assessment/entry.py)检查[固定提供者名册](experiments/assessment-entry/providers.json)、独立请求类型、时钟、观察、目标、源回执及当前依赖指纹；不允许调用者选择可执行模块。
- 阶段 50 驱动命令和阶段 52 单次完成的原核证明与报告内容保持不变，互不替代。封装校验绑定当前原核并逐字段复验，源码漂移拒绝原证据而非反驳命题。见[数学条件](docs/assessment-entry.md)、[报告](experiments/assessment-entry/REPORT.md)、[专项测试](test/assessment/test_entry.py)。

## 原始 TypeScript 字节、有限调用域与完整短路路径

- [CLI](scripts/typescript_qualification.mjs)经[源与固定解析器准入](src/typescript_qualification/admission.mjs)、[窄 AST 资格](src/typescript_qualification/frontend.mjs)读取原始字节、确定独立声明调用域、生成完整短路路径和助手进入/返回源跨度，不运行应用或改写旧抽取器。
- [调用关系](src/typescript_qualification/compile.mjs)复用 scalar BIL，逐点核对短路 journal、外层 RETURN 与域外/不支持的 OPEN；[历史绑定](src/typescript_qualification/archive.mjs)区分旧孤立外层返回与条件内层路径，[证书](src/typescript_qualification/certificate.mjs)复查完整 AST 和关系，不提升真实运行资格。见[规则](docs/typescript-qualification.md)、[报告](experiments/typescript-qualification/REPORT.md)、[专项测试](test/typescript-qualification.test.mjs)。

## TypeScript 单次调用评估与版本化提供者扩展

- [CLI v2](scripts/assessment_v2.py)由[版本化静态分派](src/assessment/entry_v2.py)原样接续阶段 53 两个旧提供者，并通过[固定注册扩展](experiments/assessment-typescript/provider-v2.json)添加 TypeScript 条件源码范围，不运行应用、不替代原资格证明。
- [TS 资格结果适配](src/assessment/typescript_calls.py)复用阶段 54 原核及阶段 52 名册消费者，区分完整/部分/OPEN 源名册、条件证据和历史观察；类型、单次完成时钟和外层 helper 身份固定，部分名册不能证全称完成。见[数学条件](docs/assessment-typescript.md)、[报告](experiments/assessment-typescript/REPORT.md)、[专项测试](test/assessment/test_entry_v2.py)。


## Rust 查找的归档语法与独立补证义务

- [CLI](scripts/rust_lookup_obligations.mjs)复用阶段 42 归档准入；[窄语法入口](src/rust_lookup_obligations/syntax.mjs)从固定 AST 独立重建结构分支、源码跨度、不透明元组片段与调用方控制形状，不执行应用或解析新 Rust 源码。
- [证书](src/rust_lookup_obligations/certificate.mjs)重绑[义务清单](experiments/rust-lookup-obligations/archive/docket.json)的端口、投影、共同选择身份和假设失效区间，保持阶段 42/48 旧证据谱系。结构槽不等于完整响应名册，无新增实际源行、无时钟或语义资格提升，关系上界 OPEN。见[条件及边界](docs/rust-lookup-obligations.md)、[报告](experiments/rust-lookup-obligations/REPORT.md)、[专项测试](test/rust-lookup-obligations.test.mjs)。

## C++ 归档 AST、有状态投影方法完成与调用资格

- [CLI](scripts/cpp_qualification.mjs)经[固定源码及 AST 准入](src/cpp_qualification/admission.mjs)复用 Stage38/42 Wave 旧独立 checker、scalar cut 及历史记录，[窄 AST 资格](src/cpp_qualification/frontend.mjs)独立确定直接 this 字段、SeqCst、清理和完整分支/返回跨度；不生成新 AST、不执行代码。
- [调用资格](src/cpp_qualification/compile.mjs)重接独立 caller 前态和有状态投影关系，保留旧身份/位置谱系、顺序 journal 及域外、publish 的 OPEN；[证书](src/cpp_qualification/certificate.mjs)绑定旧源、AST 与实际边界采样，不宣称任意 C++、并发、析构或真实运行获证。见[条件与边界](docs/cpp-qualification.md)、[报告](experiments/cpp-qualification/REPORT.md)、[专项测试](test/cpp-qualification.test.mjs)。

## 已登记评估证据的精确字节影响和复验计划

- [CLI](scripts/assessment_impact.py)和[固定登记名册及依赖影响](src/assessment/impact.py)固定阶段 53/55 九份原证及独立请求，实际扫描已登记字节或明确假设变化，区分提供者、需求、候选档案与未注册新增。
- 复用阶段 44 DAG 元数据 STATUS/GAPS 计划；已登记不变字节仅表示旧归档身份及可回放条件，不是当前原核或语义对应已验收。受影响结果待重新资格化或复验，实际运行 UNKNOWN。见[数学条件](docs/assessment-impact.md)、[报告](experiments/assessment-impact/REPORT.md)、[专项测试](test/assessment/test_impact.py)。

## 有状态串行方法的单次完成评估

- [CLI](scripts/assessment_catalog.py)及[固定方法提供者选择](src/assessment/entry_catalog.py)接续原三个 provider，同时显式注册 C++ 单次方法范围；[源资格消费](src/assessment/cpp_methods.py)复验 Stage58 与固定归档依赖，不运行方法或应用。
- [方法名册](src/assessment/method_roster.py)使用 before+params 点、资格化投影后态、类型退出及有序源 journal 装饰，通过现有监视器判定独立全称要求。SERIAL_METHOD_COMPLETION 不与纯函数、驱动尝试或微步时钟混用；OPEN 无完成步，历史外层观测与条件内部效果分开。见[数学条件](docs/assessment-method.md)、[报告](experiments/assessment-method/REPORT.md)、[专项测试](test/assessment/test_method_catalog.py)。Stage56 固定名册未扩展。

## 已资格化有限来源的符号分支名册与字面需求细化

- [CLI](scripts/symbolic_roster.mjs)经[固定准入](src/symbolic_roster/admission.mjs)分别复验 Stage51/54 原源资格；[参数化 tape](src/symbolic_roster/tape.mjs)从原 AST guard 常量构造有序事件结构，[名册](src/symbolic_roster/roster.mjs)重构每个原合格点的装饰行、关系身份和历史引用，并复用 scalar BIL 核验组内值，不扩大原输入域、不合并实际事件。
- [独立字面前像与监视器](src/symbolic_roster/monitor.mjs)在不改变源 roster 的情况下细化需要的 cell，交给[原监视器桥接](src/symbolic_roster/monitor_runner.py)保留有序三值语义；[证书](src/symbolic_roster/certificate.mjs)复核组与逐点对照、OPEN 及条件下见证。见[数学条件](docs/symbolic-roster.md)、[报告](experiments/symbolic-roster/REPORT.md)、[专项测试](test/symbolic-roster.test.mjs)。计数不是端到端实际运行时间，真实运行 UNKNOWN。


## 完整细边界、条件提升与局部关系连接

- [CLI](scripts/partial_glue.py)及[固定连接证书](src/partial_glue/certificate.py)绑定阶段 38 的完整夹具图、隔离原件请求和旧回执。逐一核对 release→collect 的共同完整模型态与阶段 58 投影资格，保留同试次前缀、独立历史最后边界、frame、调用出现及钟的限定。
- 投影配对不是共同见证，即使完整末态相同仍可能连接错误。环境间隔只有独立关系、身份、权限、frame 和钟获证后才可接入；不提升 Rust OPEN 或旧 CAS 的完整方法资格，不注册新的运行提供者。见[数学口径](docs/partial-glue.md)、[报告](experiments/partial-glue/REPORT.md)、[专项测试](test/partial_glue/test_certificate.py)。配对计数不是实际程序故障，实际运行 UNKNOWN。

## 显式扩展当前评估证据影响名册

- [CLI](scripts/assessment_impact_catalog.py)及[目录扩展](src/assessment/impact_catalog.py)通过[固定登记扩展](experiments/assessment-impact-catalog/inventory-extension.json)在阶段 56 原九份记录之外纳入阶段 59 六份证书；原名册与原证明保持不变。复用阶段 56 的字节身份、独立需求、候选档案和 Stage44 元数据计划，不增加评估 provider 或重新执行原核。
- 当前范围为四 provider 十五份条件证据，Rust 语法义务与跨调用研究仍不自动纳入；变化仅触发当前登记撤回及重新资格化/复验计划，不推出语义重绑。见[数学条件](docs/assessment-impact-catalog.md)、[报告](experiments/assessment-impact-catalog/REPORT.md)、[专项测试](test/assessment/test_impact_catalog.py)。

## 擦除类型的原始字符串抽象符号域

- [CLI](scripts/erased_string.mjs)通过[固定准入](src/erased_string/admission.mjs)复验 Stage54 原有限资格及 Stage60 tape 证据；[窄类型擦除源检查](src/erased_string/erasure.mjs)以可信原字节 AST 独立核对实际闭合源体和静态绑定，建立不同的理想 primitive code-unit 语义合同，不假设返回本身、不运行应用或转译。
- [符号分区及 rank 路径](src/erased_string/partition.mjs)证明有限字面单点与抽象补集的结构覆盖，保留有序 typed ARG 装饰；[字面监视器](src/erased_string/monitor.mjs)独立细化精确前像，[证书](src/erased_string/certificate.mjs)仅在原 Tool19 输入做旧投影对照，不迁移历史实际证据、不注册旧 JSON 监视器桥。见[数学合同](docs/erased-string.md)、[报告](experiments/erased-string/REPORT.md)、[专项测试](test/erased-string.test.mjs)。物理 carrier OPEN、实际运行 UNKNOWN。

## 固定串行夹具的多步监视与需求相关保留信息

- [CLI](scripts/fixture_assessment.py)经[固定准入](src/fixture_assessment/admission.py)复验阶段61完整旧模型连接、58/59单次方法条件证据；[监视产品](src/fixture_assessment/monitor.py)复用独立三值监视与时域秩，区分完整方法时钟、事件重复出现及未完成 OPEN。
- [信息覆盖](src/fixture_assessment/information.py)仅在独立声明的阶段38旧模型人工连接范围，以包含极小合格集、包含极大反例和单调覆盖核验候选事实单位代价，不是实际观察权限或全局成本。[证书](src/fixture_assessment/certificate.py)和[数学条件](docs/fixture-assessment.md)、[报告](experiments/fixture-assessment/REPORT.md)、[专项测试](test/fixture_assessment/test_certificate.py)保留旧单次方法未获组成资格、不新增实际行、实际运行 UNKNOWN。

## 当前原始源码进入同一独立需求入口

- [CLI](scripts/sbs_assessment.py)是当前入口，接续既有四个归档 provider 与 Stage62 只读影响目录；[当前 TS 原件桥](src/assessment/raw_ts.py)只在明确允许的 workspace 内固定源路径、入口和独立 caller 合同下复用已有 raw qualification single/checkSingle。每次评估独立核验给定回执一次，当前事务的已验句柄进入现有 TS roster 与三值监视器，不执行应用。
- 保留旧 owner、固定注册和历史证书，当前证据不自动登记或提升运行权限；未合格来源与 OPEN 不获得完成时钟。见[规则](docs/assessment-active.md)、[报告](experiments/assessment-active/REPORT.md)、[专项测试](test/assessment/test_active_raw.py)。

## 有界精确 builtin-int 符号作用域

- [核验入口](scripts/safe_int.mjs)经[固定准入](src/safe_int/admission.mjs)复验原有限 Python 源资格、符号名册与[独立 AST](src/safe_int/frontend.py)；[数学分区](src/safe_int/model.mjs)在另一个明确有界 ideal-int 合同内核验四个单点和参数化异常补集，保留有序事件、源位置模式及精确十进制。
- [独立字面监视](src/safe_int/monitor.mjs)区分缺读和假值，使用精确前像及计数；[证书](src/safe_int/certificate.mjs)仅对照原8点投影，不迁移历史或注册原监视桥。见[数学合同](docs/safe-int.md)、[报告](experiments/safe-int/REPORT.md)、[专项测试](test/safe-int.test.mjs)。实际运行 UNKNOWN，物理 carrier OPEN。

## 持久评估入口、独立注册与当前 Python 原件

- [当前 CLI](scripts/sbs_current.py)与[固定分派](src/assessment/current_registry.py)是 route-only，不拥有语义证书；每个 [provider descriptor](src/assessment/providers/)使用固定文件名和已审查 owner，目标复验与全目录身份审计分开。阶段65入口及原证保留原字节。
- [当前 Python 原件 owner](src/assessment/raw_python.py)固定实际源路径、caller 合同及自身 descriptor/原核依赖，复用阶段51 raw checker、阶段52 名册消费和监视器；显式无点源分支保留完整名册，仅占据点组进入原消费核。独立原核不依赖不相交 provider 的登记，未合格来源与 OPEN 不获得完成时钟；实际运行 UNKNOWN。见[使用与数学条件](docs/assessment-current.md)、[报告](experiments/assessment-current/REPORT.md)、[专项测试](test/assessment/test_current_registry.py)。

## 同一已验当前来源的独立需求批评估

- [持久 CLI](scripts/sbs_current.py)新增明确 batch 请求路由；[独立批 owner](src/assessment/current_batch.py)固定同一当前来源和回执、caller/时钟/观察，复用既有 TS/Python 原核独立资格一次与 typed roster 一次，逐项原监视器；不修改原单项 owner，也无跨事务缓存。
- 每项保留自己的条件判断、坏见证与 OPEN/观测缺口，源/回执/工具漂移拒绝；签发和复验一致的 canonical UTF-8 proof 预算。见[规则](docs/assessment-batch.md)、[报告](experiments/assessment-batch/REPORT.md)、[专项测试](test/assessment/test_current_batch.py)。当前实际运行 UNKNOWN。

## 有类型的有限/余有限三值前像

- [共同代数](src/symbolic_preimages/core.py)以有资格的数学 carrier、有限支持和有序 T/F/U 作独立符号细化，[固定归档 adapter](src/symbolic_preimages/archive.py)分别核对 TS code-unit 和 Python canonical decimal 的值、前像、完整退出观察与旧点投影；不统一语言 wire。
- [归档证书 owner](src/symbolic_preimages/certificate.py)用独立谓词基复算，旧源码资格按精确 pin 复用，原监视仅在原8/19有限点作对照，不新增 CLI、native bridge 或历史实际行。完整逐次读缺口 ledger 尚未实现。见[数学规则](docs/symbolic-preimages.md)、[报告](experiments/symbolic-preimages/REPORT.md)、[专项测试](test/symbolic_preimages/test_certificate.py)。实际运行 UNKNOWN。


## 已核验需求的定向补证视图

- [持久 CLI](scripts/sbs_current.py)仅在阶段50已获原 owner 单次 issue/check 的当前事务提供可选 `--actionable`；[纯展示消费者](src/assessment/actionable.py)不改原报告、原证和既有 batch 路由，区分主需求决定、精确补证点、合法匹配和已验后果。
- 有限条件终端支持只消费当前已声明产品，不借未来结果、不推早期 OPEN 尾、不授予实际探针。已证主需求停止补证，语义支持与允许采证代价分开。见[规则](docs/assessment-actionable.md)、[报告](experiments/assessment-actionable/REPORT.md)、[派生视图](experiments/assessment-actionable/receipts/views.json)、[专项测试](test/assessment/test_actionable.py)。实际运行 UNKNOWN。

## 当前原始证据记录与版本维护

- [持久 CLI](scripts/sbs_current.py)新增明确 maintain 操作；[维护 owner](src/assessment/current_maintenance.py)独立复验原 current raw 单项/批 owner 后发版本记录，固定原要求、完整 caller、来源/clock/解释语义与观察权。inspect 仅核对所给记录和字节身份，不把自封印当作来源或当前证明。
- compare 独立核验旧/新证及最终输入身份，以 typed 参数值纯对齐区分已判定、增删、未资格化与观测缺口；不同声明域不代替原域结论，不运输 source/actor/action/旧回执或赋予实际探针。见[规则](docs/assessment-maintenance.md)、[报告](experiments/assessment-maintenance/REPORT.md)、[专项测试](test/assessment/test_current_maintenance.py)。实际运行 UNKNOWN。

## 同一 owner 的 RAII release/reset 与 collect

- [固定源码入口](scripts/raii_release.mjs)、[准入](src/raii_release/admission.mjs)、[typed AST 及 caller 检查](src/raii_release/frontend.mjs)仅在实际所给 header 与旧 AST 原字节一致时复用独立源资格；固定 engaged optional reset 完成与接续同 owner collect 须同一明确串行 retained-owner 合同，真实测试及生产 caller 保持 OPEN。
- [完整投影关系](src/raii_release/relation.mjs)独立源规则核验352个条件连接和152个 offer=false/语义 OPEN，固定完整 seam 与两次完成时钟，旧 Stage58 组成状态原样；[源码证书](src/raii_release/certificate.mjs)不依赖旧图 edges 或 native rows 推导，[可选旧历史](src/raii_release/history.mjs)单独校准，非新连续实际观测。见[数学条件](docs/raii-release.md)、[报告](experiments/raii-release/REPORT.md)、[专项测试](test/raii-release.test.mjs)。实际运行 UNKNOWN。

## 已资格化串行连接的独立需求评估

- [持久 CLI](scripts/sbs_current.py)通过[固定登记](src/assessment/providers/CPP_CURRENT_WAVE_SERIAL_PAIR.json)分派到独立 [Wave owner](src/assessment/raw_wave_pair.py)；每次签发或复验仅独立核验一次阶段72外部源资格，保持 caller/frame/owner、当前 header 与诊断 test 字节身份。
- [连接名册](src/assessment/wave_chain_roster.py)区分已准入完成、缺少必需 offer 和尝试执行 OPEN，保留完整前/中/末态、分调用有序装饰及独立需求；重复 collect 仍须新增连接资格，不自动进入旧 batch/maintain。见[规则](docs/assessment-wave-pair.md)、[报告](experiments/assessment-wave-pair/REPORT.md)、[专项测试](test/assessment/test_wave_pair.py)。实际运行 UNKNOWN。

## 当前原域重发的明确计划与静态事务

- [持久 CLI](scripts/sbs_current.py)的 maintain reissue 明确 plan/execute/check；[重发 owner](src/assessment/current_reissue.py)独立复验旧记录、固定原 caller 有序域与原独立要求，仅根据明确允许当前 workspace 替换源码 SHA。计划绑定双工作区及源版本，尚无新来源资格。
- 显式执行复用原 TS/Python 资格、单项/批 owner 与现有维护 intake，已审查两版本直接比较不额外复跑原核；当前未获证来源保持 OPEN。全过程字节重绑、统一输出预算、不改目录或实际应用。见[规则](docs/assessment-reissue.md)、[报告](experiments/assessment-reissue/REPORT.md)、[专项测试](test/assessment/test_current_reissue.py)。实际运行 UNKNOWN。

## 当前固定 Wave 两步关系的证据登记与维护

- [typed 维护 owner](src/assessment/wave_pair_maintenance.py)在[持久 CLI](scripts/sbs_current.py) maintain intake/inspect 路由独立复验原 Wave owner，保持完整源文件向量、外部必要资格回执、原完整 before+slot 名册、同 owner seam/clock 与原独立要求。不改 stateless owner 或原 proof。
- 只读 inspect 明确源/诊断 test 或证据漂移撤回对应原资格，不将自封印或字节相同当当前证明。Wave 变更源码的 compare/reissue 尚无资格，明确拒绝；可选 providers --actions 仅显示当前路由支持的动作。见[规则](docs/assessment-wave-maintenance.md)、[报告](experiments/assessment-wave-maintenance/REPORT.md)、[专项测试](test/assessment/test_wave_pair_maintenance.py)。实际运行 UNKNOWN。

## 当前固定 Wave 两步需求相对的精确投影

- [显式投影 CLI](scripts/wave_pair_projection.py)独立于原持久入口；[事务证书 owner](src/assessment/wave_goal_projection/certificate.py)每次公开签发或复验只消费一次既有固定 Wave 源资格，内部重建证书，保留原 owner、完整 source/clock/identity 及原外部回执。
- [投影核](src/assessment/wave_goal_projection/core.py)独立核验504点/16带槽类、按目标实际读集合复用原 monitor；[局部身份细化](src/assessment/wave_goal_projection/refinement.py)只核验已进入作用域的最终 list 字面量，其他新读 REFINEMENT_REQUIRED。FULL 恢复原点身份、时钟和证明，WEIGHTED 明示权重及成员引用，不展开原详细 witness。见[规则](docs/assessment-wave-projection.md)、[报告](experiments/assessment-wave-projection/REPORT.md)、[专项测试](test/assessment/test_wave_goal_projection.py)。实际运行 UNKNOWN，后续 seam OPEN。

## 多记录当前影响的只读目录

- [目录 owner](src/assessment/current_impact_scan.py)由[持久 CLI](scripts/sbs_current.py) maintain scan 接收明确记录/工作区/证据清单，逐条分派现有 TS/Python 与 Wave typed inspect。要求完整元数据匹配、原 typed replay-only 计划及已观察 root/source/scope 一致性，撤回漂移或不可用项的当前证据资格。
- 来源身份组仅用于规划，不共用 source snapshot、缓存证明、自动重发或合并独立需求。自封印/旧记录或字节相同均不授予当前证明权限。见[规则](docs/assessment-current-impact.md)、[报告](experiments/assessment-current-impact/REPORT.md)、[专项测试](test/assessment/test_current_impact_scan.py)。实际运行 UNKNOWN。

## 归档同轮追加方法的独立条件关系

- [固定 provider](src/assessment/providers/CPP_CURRENT_WAVE_ARCHIVE_REPEAT_SUFFIX.json)经[持久 CLI](scripts/sbs_current.py)分派至[来源 owner](src/assessment/raw_wave_repeat.py)，复用 Stage72 固定当前字节及独立已验父关系，增加归档 caller text、明确假设及同一 world/完整 frame；不将当前 caller、初始化或实际运行资格从旧 pair 外推。
- [条件关系与独立目标](src/assessment/wave_repeat_roster.py)保留原504点，按明确 N/j/k、driver tail、位置/输入/进入及 primitive 语义前提重新绑定局部模板与 fresh occurrence；分别给已知 method prefix、method/driver 终点资格及数学容量反证。见[规则](docs/assessment-wave-repeat.md)、[报告](experiments/assessment-wave-repeat/REPORT.md)、[专项测试](test/assessment/test_wave_repeat_suffix.py)。实际运行 UNKNOWN、原 Stage73 后续仍 OPEN。

## 固定 Wave 两步的精确联合有序观察

- [版本化原子资格](src/assessment/wave_goal_projection/joint_atoms.py)复用原已验完整 ordered frame、同一 source/owner/epoch/clock 和完整 paired contexts，独立于前后边际或 b 位，明确 J 在 clear 和 nonclear 域上的精确代数等式；实际未提供动作和后续 OPEN 不代入完成关系。
- [显式窄联合 owner](src/assessment/wave_goal_projection/joint.py)每次公开复验由原固定来源 checker 一次重新资格，保留 Stage76 原证及 FULL/WEIGHTED 边界。仅对达域 nonclear 精确成员原子按同一 before stateRef 定向检查，保持 slot/pointRef 扇出；不支持的读明确需细化。见[规则](docs/assessment-wave-joint.md)、[报告](experiments/assessment-wave-joint/REPORT.md)、[专项测试](test/assessment/test_wave_joint_observation.py)。实际运行 UNKNOWN，后续 seam OPEN。

## 已资格化 typed AST 的有序 primitive 符号派生

- [归档来源与派生 owner](src/primitive_effect/wave.mjs)复用原 Wave typed AST 检查和原已验 retained-owner 条件来源、caller contract，不扩大当前 source 或调用者资格。[小型 primitive tape](src/primitive_effect/tape.mjs)按已验有序事件推 symbolic store、SSA guard、完整 projected frame/normal boundary，未知 primitive/response 保持 OPEN。
- [离线复验](scripts/wave_primitive_effect.mjs)先生成完整符号关系与版本化观察 roles，再核对原352条件 pair/2216有序事件及旧六标量点；原152未 offer、publish、真实运行仍 OPEN/UNKNOWN。各 branch 的表达式支持不等于全局或 source 资格的必要读集合。见[规则](docs/wave-primitive-effect.md)、[报告](experiments/wave-primitive-effect/REPORT.md)、[专项测试](test/wave-primitive-effect.test.mjs)。
