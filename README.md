# 软件行为空间 · Software Behavior Space（SBS）

**[体系结构与工具导航](docs/architecture-index.md)**：由核心数学、语言适配与历史研究证据三个层次，按 Behavior、Requirement、Qualification、Assessment、Evidence、Maintenance 六项职责阅读；下方保留各期历史记录。

当软件可以被整块重写，哪些用户承诺还成立，哪些需要重新验收？

SBS 把设计意图、操作、状态、可观察结果与版本证据联系起来。对一项用户承诺，分别记录设计允许什么、实现做了什么、哪些情况已经验证。Paint 实验从保存、撤销和草稿恢复开始，逐步扩展到图层、蒙版与像素，测量哪些历史可以合并、哪些设计变化会打破合并，以及旧证据还能用多少。

**[SBS 核心数学规范](docs/sbs-core-spec.md)**：四类核心对象、五种证书操作与严格的观察、约束、保障边界。

**[当前统一评估入口](scripts/sbs_current.py)**：provider 名册、原件资格、单项与同事务多需求评估、明确复验、只读影响计划及当前证据维护、原域明确重发；[使用规则](docs/assessment-current.md) · [多需求](docs/assessment-batch.md) · [证据维护](docs/assessment-maintenance.md) · [原域重发](docs/assessment-reissue.md) · [固定两步证据维护](docs/assessment-wave-maintenance.md) · [多记录只读影响](docs/assessment-current-impact.md) · [归档同轮追加条件](docs/assessment-wave-repeat.md)。各 provider 支持动作见 providers --actions；历史入口保留原证复验。 固定 Wave 两步关系另有[显式需求投影工具](docs/assessment-wave-projection.md)，不改变默认评估。 [固定联合观察](docs/assessment-wave-joint.md)为独立窄版本。

**[第一次使用：从固定 Python 源入口到评估报告](docs/python-orientation-entry.md#方向映射的日常复验入口)**：查看既有原件资格、独立需求、逐点结果与公开批证明；限定声明输入与一次隔离调用，不是任意项目的全量扫描。

- **[第八十期 · 从 typed AST 事件机械得到有序符号关系](experiments/wave-primitive-effect/REPORT.md)** · [有序 primitive 派生规则](docs/wave-primitive-effect.md) · [离线派生/复验](scripts/wave_primitive_effect.mjs) · [数学派生证书](experiments/wave-primitive-effect/receipts/proof.json)
- **[第七十九期 · 同一联合关系上的观察，而非前后边际的乘积](experiments/assessment-wave-joint/REPORT.md)** · [固定联合观察规则](docs/assessment-wave-joint.md) · [版本化联合 owner](src/assessment/wave_goal_projection/joint.py) · [完整证据](experiments/assessment-wave-joint/receipts/full-proof.json) · [带权证据](experiments/assessment-wave-joint/receipts/weighted-proof.json)
- **[第七十八期 · 同一轮追加方法，不能从同一末态直接推导已运行](experiments/assessment-wave-repeat/REPORT.md)** · [归档同轮追加条件](docs/assessment-wave-repeat.md) · [当前 CLI](scripts/sbs_current.py) · [独立 method 需求](experiments/assessment-wave-repeat/requests/g3-final-method.json) · [已复验条件证明](experiments/assessment-wave-repeat/receipts/g3-final-method-proof.json)
- **[第七十七期 · 一批已登记要求的当前影响，先只读筛选](experiments/assessment-current-impact/REPORT.md)** · [多记录只读影响](docs/assessment-current-impact.md) · [当前 CLI](scripts/sbs_current.py) · [同来源元数据组](experiments/assessment-current-impact/receipts/clean-scan.json) · [变化与不可用项](experiments/assessment-current-impact/receipts/drift-scan.json)
- **[第七十六期 · 需求决定行为空间需要多粗，不靠逐点重复监视器](experiments/assessment-wave-projection/REPORT.md)** · [Wave 显式投影规则](docs/assessment-wave-projection.md) · [投影 CLI](scripts/wave_pair_projection.py) · [完整证据](experiments/assessment-wave-projection/receipts/full-proof.json) · [带权证据](experiments/assessment-wave-projection/receipts/weighted-proof.json)
- **[第七十五期 · 固定两步来源可以先维护证据，不假装能重发新源码](experiments/assessment-wave-maintenance/REPORT.md)** · [Wave 当前证据维护](docs/assessment-wave-maintenance.md) · [当前 CLI](scripts/sbs_current.py) · [条件两步记录](experiments/assessment-wave-maintenance/receipts/g1-admitted-record.json) · [支持动作视图](experiments/assessment-wave-maintenance/receipts/provider-actions.json)
- **[第七十四期 · 从旧要求到本次当前源码：明确计划和原域再验](experiments/assessment-reissue/REPORT.md)** · [显式原需求重发](docs/assessment-reissue.md) · [当前 CLI](scripts/sbs_current.py) · [原域重发计划](experiments/assessment-reissue/receipts/paint-plan.json) · [重发证据](experiments/assessment-reissue/receipts/paint-bundle.json)
- **[第七十三期 · 同一 owner 两次完成怎样进入独立需求评估](experiments/assessment-wave-pair/REPORT.md)** · [串行连接需求规则](docs/assessment-wave-pair.md) · [当前 CLI](scripts/sbs_current.py) · [要求 offer 的独立请求](experiments/assessment-wave-pair/requests/g1-required-slot0.json) · [条件评估证书](experiments/assessment-wave-pair/receipts/g1-required-slot0-proof.json)
- **[第七十二期 · RAII slot reset 怎样在同一 owner 上接到 collect 完成关系](experiments/raii-release/REPORT.md)** · [完整投影 frame 与显式连接](docs/raii-release.md) · [固定源码资格入口](scripts/raii_release.mjs) · [源码证书](experiments/raii-release/receipts/proof.json) · [可选旧历史](experiments/raii-release/receipts/historical-calibration.json)
- **[第七十一期 · 软件变化后，原来那份要求还在检查吗](experiments/assessment-maintenance/REPORT.md)** · [当前证据维护](docs/assessment-maintenance.md) · [当前 CLI](scripts/sbs_current.py) · [原版本记录](experiments/assessment-maintenance/receipts/paint-original-record.json) · [原域与新域比较](experiments/assessment-maintenance/receipts/paint-carrier-comparison.json)
- **[第七十期 · 已核验需求怎样决定下一项补证而不盲目采样](experiments/assessment-actionable/REPORT.md)** · [定向补证视图](docs/assessment-actionable.md) · [当前 CLI](scripts/sbs_current.py) · [派生视图](experiments/assessment-actionable/receipts/views.json)
- **[第六十九期 · 同一有限/余有限代数怎样核验不同语言的三值符号前像](experiments/symbolic-preimages/REPORT.md)** · [有序三值数学规则](docs/symbolic-preimages.md) · [独立谓词基](experiments/symbolic-preimages/request.json) · [归档证书](experiments/symbolic-preimages/receipts/proof.json)
- **[第六十八期 · 一次静态来源重验，能复用多少独立需求判断](experiments/assessment-batch/REPORT.md)** · [同一事务多需求规则](docs/assessment-batch.md) · [当前 CLI](scripts/sbs_current.py) · [多需求请求](experiments/assessment-batch/requests/ts-two.json) · [批评估证书](experiments/assessment-batch/receipts/ts-two-proof.json)
- **[第六十七期 · 注册扩展会让旧不相关证明失效吗](experiments/assessment-current/REPORT.md)** · [持久入口与证明所有权](docs/assessment-current.md) · [当前 CLI](scripts/sbs_current.py) · [独立 Python 请求](experiments/assessment-current/requests/assess-orientation-six.json) · [当前条件证书](experiments/assessment-current/receipts/proof-orientation-six.json)
- **[第六十六期 · 不枚举有界整数域，怎样核验 Python 符号分支与异常前像](experiments/safe-int/REPORT.md)** · [抽象整数数学合同](docs/safe-int.md) · [符号核验入口](scripts/safe_int.mjs) · [独立请求](experiments/safe-int/request.json) · [归档证书](experiments/safe-int/receipts/proof.json)
- **[第六十五期 · 当前原始源码怎样进入独立需求评估](experiments/assessment-active/REPORT.md)** · [当前评估入口与规则](docs/assessment-active.md) · [统一 CLI](scripts/sbs_assessment.py) · [独立请求](experiments/assessment-active/requests/selection-contract.json) · [当前条件证书](experiments/assessment-active/receipts/selection-contract-proof.json)
- **[第六十四期 · 固定串行夹具怎样核验多步保障与需求相关保留信息](experiments/fixture-assessment/REPORT.md)** · [完成时钟与信息事实范围](docs/fixture-assessment.md) · [固定核验入口](scripts/fixture_assessment.py) · [归档证书](experiments/fixture-assessment/receipts/proof.json)
- **[第六十三期 · 不枚举补集，怎样核验擦除类型的原始字符串作用域](experiments/erased-string/REPORT.md)** · [抽象 code-unit 数学合同](docs/erased-string.md) · [符号核验入口](scripts/erased_string.mjs) · [独立请求](experiments/erased-string/request.json) · [归档证书](experiments/erased-string/receipts/proof.json)
- **[第六十二期 · 当前评估证据怎样显式登记与更新影响名册](experiments/assessment-impact-catalog/REPORT.md)** · [扩展证据目录](docs/assessment-impact-catalog.md) · [只读清单入口](scripts/assessment_impact_catalog.py) · [登记扩展](experiments/assessment-impact-catalog/inventory-extension.json) · [归档基线](experiments/assessment-impact-catalog/receipts/baseline-proof.json)
- **[第六十一期 · 完整末态相同，局部关系的中间见证还可能错吗](experiments/partial-glue/REPORT.md)** · [有类型共同边界与连接](docs/partial-glue.md) · [固定连接核验入口](scripts/partial_glue.py) · [归档证书](experiments/partial-glue/receipts/proof.json)
- **[第六十期 · 怎样以符号 guard 和参数化事件重构有限调用名册](experiments/symbolic-roster/REPORT.md)** · [有限符号名册与需求细化](docs/symbolic-roster.md) · [核验入口](scripts/symbolic_roster.mjs) · [独立监视器请求](experiments/symbolic-roster/monitor-request.json) · [归档证书](experiments/symbolic-roster/receipts/proof.json)
- **[第五十九期 · 有状态 C++ 方法怎样接入独立退出与效果约束](experiments/assessment-method/REPORT.md)** · [单次方法评估](docs/assessment-method.md) · [当前固定评估入口](scripts/assessment_catalog.py) · [方法提供者注册](experiments/assessment-method/provider.json) · [归档证书](experiments/assessment-method/receipts/zero-clears-even-empty-proof.json)
- **[第五十八期 · C++ 归档 AST 怎样接入有状态的方法完成关系](experiments/cpp-qualification/REPORT.md)** · [归档源码资格](docs/cpp-qualification.md) · [源码资格入口](scripts/cpp_qualification.mjs) · [独立请求](experiments/cpp-qualification/request.json) · [归档证书](experiments/cpp-qualification/receipts/proof.json)
- **[第五十七期 · Rust 查找的语法证据怎样留下精确补证义务](experiments/rust-lookup-obligations/REPORT.md)** · [语法证据与资格缺口](docs/rust-lookup-obligations.md) · [义务核验入口](scripts/rust_lookup_obligations.mjs) · [补证清单](experiments/rust-lookup-obligations/archive/docket.json) · [归档证书](experiments/rust-lookup-obligations/receipts/proof.json)
- **[第五十六期 · 源、规则或需求改变后，哪些登记证据必须撤下](experiments/assessment-impact/REPORT.md)** · [依赖影响与复验计划](docs/assessment-impact.md) · [只读清单入口](scripts/assessment_impact.py) · [固定证据名册](experiments/assessment-impact/inventory.json) · [归档基线](experiments/assessment-impact/receipts/baseline-proof.json)
- **[第五十五期 · TypeScript 条件源资格如何加入统一评估入口](experiments/assessment-typescript/REPORT.md)** · [类型化独立需求](docs/assessment-typescript.md) · [评估入口 v2](scripts/assessment_v2.py) · [固定注册扩展](experiments/assessment-typescript/provider-v2.json) · [归档证书](experiments/assessment-typescript/receipts/typed-returns-proof.json)
- **[第五十四期 · 原始 TypeScript 调用如何保留完整短路路径](experiments/typescript-qualification/REPORT.md)** · [源码资格规则](docs/typescript-qualification.md) · [源码资格入口](scripts/typescript_qualification.mjs) · [独立请求](experiments/typescript-qualification/request.json) · [归档证书](experiments/typescript-qualification/receipts/proof.json)
- **[第五十三期 · 一个入口如何选择不同资格范围的原有证明](experiments/assessment-entry/REPORT.md)** · [显式提供者接口](docs/assessment-entry.md) · [统一评估入口](scripts/assessment.py) · [固定名册](experiments/assessment-entry/providers.json) · [归档证书](experiments/assessment-entry/receipts/storybook-policy-proof.json)
- **[第五十二期 · 已资格化分支怎样进入独立需求评估](experiments/assessment-completion/REPORT.md)** · [单次调用评估接口](docs/assessment-completion.md) · [评估入口](scripts/assess_call.py) · [独立请求](experiments/assessment-completion/requests/typed-exits.json) · [归档证书](experiments/assessment-completion/receipts/typed-exits-proof.json)
- **[第五十一期 · 实际源码怎样自动进入有类型的行为关系](experiments/python-qualification/REPORT.md)** · [原始 Python 源资格](docs/python-qualification.md) · [源码资格入口](scripts/python_qualification.mjs) · [独立请求](experiments/python-qualification/request.json) · [归档证书](experiments/python-qualification/receipts/proof.json)
- **[第五十期 · 从独立需求到证书与补证计划](experiments/assessment/REPORT.md)** · [自动评估流程](docs/assessment.md) · [评估入口](scripts/assess_sbs.py) · [独立请求](experiments/assessment/requests/demand-rebind.json) · [归档证书](experiments/assessment/receipts/demand-rebind-proof.json)
- **[第四十九期 · 并非每一步都要看，但省下的读数会花掉多少记忆](experiments/adaptive-sampling/REPORT.md)** · [付费观测与截止条件](docs/adaptive-sampling.md) · [采样代价核验入口](scripts/adaptive_sampling.mjs) · [归档证书](experiments/adaptive-sampling/receipts/proof.json)
- **[第四十八期 · 什么样的微步可以从局部结果时钟消去](experiments/weak-cut/REPORT.md)** · [观察与逐纤维弱提升](docs/weak-cut.md) · [有限提升核验入口](scripts/weak_cut.mjs) · [归档证书](experiments/weak-cut/receipts/proof.json)
- **[第四十七期 · 忘不掉的那一点记忆究竟需要多少位](experiments/persistent-observer/REPORT.md)** · [持久观测与采样精度](docs/persistent-observer.md) · [覆盖核验入口](scripts/persistent_observer.mjs) · [归档证书](experiments/persistent-observer/receipts/proof.json)
- **[第四十六期 · 同一个安全保证，究竟可以少检查多少](experiments/safety-benchmark/REPORT.md)** · [前缀安全、局部不变量与成本](docs/safety-benchmark.md) · [同目标复验入口](scripts/safety_benchmark.py) · [归档证书](experiments/safety-benchmark/receipts/proof.json)
- **[第四十五期 · 忘掉的状态还能从历史找回来吗](experiments/incoming-window/REPORT.md)** · [可见窗口与持久记忆](docs/incoming-window.md) · [历史恢复入口](scripts/incoming_window.mjs) · [归档证书](experiments/incoming-window/receipts/proof.json)
- **[第四十四期 · 证明数值没变，旧见证还能用吗](experiments/certificate-dag/REPORT.md)** · [类型化依赖与局部运输](docs/certificate-dag.md) · [证据修复入口](scripts/certificate_dag.py) · [归档证书](experiments/certificate-dag/receipts/proof.json)
- **[第四十三期 · 长度一万亿的动作词数阈值，可以不生成那个巨大整数吗](experiments/threshold-transfer/REPORT.md)** · [截断半环与重数资格](docs/threshold-transfer.md) · [阈值核验入口](scripts/threshold_transfer.py) · [归档证书](experiments/threshold-transfer/receipts/proof.json)
- **[第四十二期 · 同一行为切面怎样从两种语言进入中间层](experiments/qualified-cut/REPORT.md)** · [源码资格与有序效果](docs/qualified-cut.md) · [切面复验入口](scripts/qualified_cut.mjs) · [归档证书](experiments/qualified-cut/receipts/proof.json)
- **[第四十一期 · 一个联合终点直方图可以回答多少问题](experiments/monitor-histogram/REPORT.md)** · [联合监视器与支持计数](docs/monitor-histogram.md) · [核验入口](scripts/monitor_histogram.py) · [归档证书](experiments/monitor-histogram/receipts/proof.json)
- **[第四十期 · 换一组未来观察，原来的商还能用吗](experiments/observation-family/REPORT.md)** · [观察因子与共同最小商](docs/observation-family.md) · [观察资格入口](scripts/observation_family.mjs) · [独立请求](experiments/observation-family/request.json) · [归档证书](experiments/observation-family/receipts/proof.json)
- **[第三十九期 · 一个已核验的新边，究竟增加了多少操作词](experiments/word-delta/REPORT.md)** · [局部变化与词数差](docs/word-delta.md) · [增量词数核验入口](scripts/word_delta.py) · [归档证书](experiments/word-delta/receipts/proof.json)
- **[第三十八期 · 哪些状态不必进入行为空间](experiments/state-erasure/REPORT.md)** · [有限域消去资格](docs/state-erasure.md) · [投影核验入口](scripts/state_erasure.mjs) · [归档证书](experiments/state-erasure/receipts/proof.json)
- **[第三十七期 · 只修一条证据分支，最坏费用可以不涨吗](experiments/strategy-rebind/REPORT.md)** · [策略修复与分支余量](docs/strategy-rebind.md) · [局部复验入口](scripts/strategy_rebind.py) · [归档证书](experiments/strategy-rebind/receipts/proof.json)
- **[第三十六期 · 同一策略何时首次失去保障](experiments/horizon-rank/REPORT.md)** · [双时钟与最短秩](docs/horizon-rank.md) · [时域前沿入口](scripts/horizon_rank.py) · [归档证书](experiments/horizon-rank/receipts/proof.json)
- **[第三十五期 · 新增答案，旧的下界还能用吗](experiments/readout-reuse/REPORT.md)** · [读数下界与紧边](docs/readout-reuse.md) · [旧证书复用入口](scripts/readout_reuse.py) · [归档证书](experiments/readout-reuse/receipts/proof.json)
- **[第三十四期 · 六个端点可以核验多少能力包](experiments/capability-frontier/REPORT.md)** · [偏序和边界覆盖](docs/capability-frontier.md) · [反链验证入口](scripts/capability_frontier.py) · [归档证书](experiments/capability-frontier/receipts/proof.json)
- **[第三十三期 · 跨调用身份与共同见证](experiments/call-link/REPORT.md)** · [共同中间状态](docs/call-link.md) · [路径组合入口](scripts/call_link.py) · [归档证书](experiments/call-link/receipts/proof.json)
- **[第三十二期 · 要保留多少操作，就要知道多少](experiments/capabilities/REPORT.md)** · [观察、补证与权限](docs/capabilities.md) · [需求反推入口](scripts/capabilities.py) · [基本证书](experiments/capabilities/receipts/requirements-proof.json)
- **[第三十一期 · 算出来的规则，调用者真能做到吗](experiments/enforcement/REPORT.md)** · [控制权和观察判据](docs/enforcement.md) · [入口守卫](scripts/enforcement.py) · [原件回放](experiments/enforcement/receipts/guarded.json)
- **[第三十期 · 同一条期限，看得少要放弃多少动作](experiments/environment/REPORT.md)** · [最弱环境约束](docs/environment.md) · [调度求解入口](scripts/environment.py) · [区分路径](experiments/environment/receipts/words.json)
- **[第二十九期 · 退出前清得干净，为什么仍然可能等不到](experiments/obligation/REPORT.md)** · [义务、同构与期限](docs/obligation.md) · [跨语言判定入口](scripts/obligation.py) · [连续重放](experiments/obligation/receipts/storybook-replay.json)
- **[第二十八期 · 登记已经释放，还能再试一次吗](experiments/commitment/REPORT.md)** · [效果与恢复条件](docs/commitment.md) · [重试判定入口](scripts/commitment.mjs) · [新版证书](experiments/commitment/receipts/book2-proof.json)
- **[第二十七期 · 源码还可能怎样结束](experiments/closure/REPORT.md)** · [响应覆盖与最弱入口条件](docs/closure.md) · [源码入口](scripts/closure.mjs) · [两版对照](experiments/closure/evidence.json)
- **[第二十六期 · 哪些要求不能同时满足](experiments/compatibility/REPORT.md)** · [策略、冲突与状态下界](docs/compatibility.md) · [可核验的冲突证书](experiments/compatibility/conflict.json) · [两个工作区共用什么](experiments/compatibility/workspaces/REPORT.md)
- **[第二十五期 · 同一个入口能验证两种语言吗](experiments/portable/REPORT.md)** · [行为关系接口](src/feedback/ports.py) · [状态消去、键同构与约束冲突](docs/portable.md) · [异步取消约束](experiments/portable/example-cancel-clears.json)
- **[第二十四期 · 从未知操作到新证据](experiments/feedback/REPORT.md)** · [源码与需求入口](scripts/evaluate.py) · [可修改的约束](experiments/feedback/example-return-identity.json) · [保证步数与补证下界](docs/feedback.md)
- **[第二十三期 · 哪些代码能套用同一条定理](experiments/recognition/REPORT.md)** · [从源码识别前提](scripts/recognize.mjs) · [身份、消去与序列同构](docs/recognition.md) · [验收约束](experiments/recognition/contract.json)
- **[第二十二期 · 一次运行里还要看几次](experiments/diagnosis/REPORT.md)** · [交互查询](scripts/diagnose.mjs) · [最少步数与组合条件](docs/diagnosis.md) · [独立证书核验](src/diagnose/check.mjs)
- **[第二十一期 · 新版原件运行前，哪些结论能带过去](experiments/qualification/REPORT.md)** · [预登记](experiments/qualification/PROTOCOL.md) · [隔离迁移和复核](scripts/qualify.mjs) · [子证书与取证下界](docs/qualification.md)
- **[第二十期 · 版本变了，哪些保证还在](experiments/renew/report.md)** · [顺序维护](scripts/renew.mjs) · [可复放输入](experiments/renew/series.mjs) · [复用与撤回条件](docs/renew.md)
- **[第十九期 · 看到哪些值，就敢作出保证](experiments/region/report.md)** · [换需求](experiments/region/requests/) · [局部条件与最少读数](docs/region.md) · [证据复验](experiments/region/verify.mjs)
- **[第十八期 · 四个状态能约束实现吗，最早的快照能保多少步](experiments/refinement/report.md)** · [从设计开始](experiments/refinement/design.json) · [从一条需求开始](experiments/refinement/retention.json) · [数学推导](docs/refinement.md)
- **[第十七期 · 什么值得重跑，什么可以重算](experiments/assurance/report.md)** · [逻辑身份、观察与安全条件](docs/assurance.md) · [修改要求](experiments/assurance/contracts/README.md)
- [六层设计方向](experiments/observation-certificates/DESIGN-DIRECTION.md) · [观测、组合与证书研究](experiments/observation-certificates/README.md)
- **[第十六期 · 操作失败，能直接再来一次吗](experiments/retry/report.md)** · [交互页 · 失败之后怎样继续](experiments/retry/explorer/index.html) · [重试条件、同构和恢复长度证明](docs/retry.md) · [可改动的验收约束](experiments/retry/contracts/)
- **[第十五期 · 从存储状态到行为判断](experiments/compile/report.md)** · [交互页 · 哪一位不能丢](experiments/compile/explorer/index.html) · [约束编译、动作关系与取商](docs/compilation.md)
- **[第十四期 · 在运行新版之前选测试](experiments/prospective/report.md)** · [逐项对照 · 这一次能省吗](experiments/prospective/explorer/index.html) · [跳过执行的条件与最小测试集](docs/prospective.md)
- **[第十三期 · 旧证明能沿用到哪里](experiments/maintenance/report.md)** · [交互页 · 看见多少才够做决定](experiments/maintenance/explorer/index.html) · [数学条件](docs/maintenance.md)
- **[第十二期 · 一个动作的哪些细节可以不看](experiments/transfer/report.md)** · [通用定理与保真条件](docs/transfer.md) · [从实际记录判断约束](experiments/transfer/laws.md)
- **[第十一期 · 哪些动作参数不能再忽略](experiments/behavior/report.md)** · [投影与复用定理](experiments/behavior/Quotient.lean) · [回调证明](experiments/behavior/Replay.lean)
- **[第十期 · 同样提交 A、B、A，什么时候一定显示错](experiments/async/report.md)** · [离线交互验收台](experiments/async/explorer/index.html#orders)
- [状态取决于视角，结论取决于商](docs/quotients.md) · [从动作组合到可复核的判定](docs/action-constraints.md)
- [第九期 · Shadow 选择变了，为什么要补测对决](experiments/propagation/report.md)
- [第八期 · Shadow 连续 100 次更新，模型什么时候会过期](experiments/rolling/report.md)
- [第七期 · Shadow 选片盲测，旧规则失效与测试成本](experiments/blind/report.md)
- [第六期 · 从 Paint 到 Shadow，失败以后能不能重试](experiments/shadow/report.md)
- [五期后的判断 · 能合并到哪里，什么时候要拆开建模](docs/limits.md)
- **[Paint 第五期 · 相同像素、不同后续与局部规则](experiments/paint/observation/report.md)**
- [围绕一个软件怎样建立行为层级，怎样用于设计与验收](docs/software.md)
- **[Paint 第四期 · 从源码自动发现图层和蒙版行为](experiments/paint/discovery/report.md)**
- [Paint 第三期 · 七个真实版本之间，旧规则还能用多少](experiments/paint/versions/report.md)
- [Paint 第二期 · 从反例找遗漏的状态，与三元组测试比较](experiments/paint/refinement/report.md)
- [Paint 第一期结果与下一步判断](experiments/paint/report.md)
- [研究方向与退出条件](docs/research.md)
- [系统设计与正确性边界](docs/system.md)
- [Paint 实验协议](experiments/paint/protocol.md)
- [代码导航](SKELETON.md)

**工作约定**　所有实验、适配器和报告留在本目录。只读加载同机个人项目的源码或固定 Git 对象。样本使用空白文档、合成数据和独立临时数据库，禁止连接用户的工作文件、真实草稿目录或在线服务。

## 实际源码怎样自动进入有类型的行为关系

原始 Python 源字节和独立 caller 输入域直接进入已有 AST template 与 scalar BIL。Shadow orientation 八个条件点完整核验，四个 RETURN、四个 RAISE，两个分支来自可信 AST roster，不预先按需求筛掉异常。其中六个点另有旧隔离原件观察，两个点只有条件静态资格；矩阵函数超出模板，保持 OPEN。实际模块调用、跨步组合与真实运行仍未获证。

```sh
node --max-old-space-size=192 scripts/python_qualification.mjs --check experiments/python-qualification/receipts/proof.json
```

[第五十一期报告](experiments/python-qualification/REPORT.md)另提供源码及请求直接入参，用重新提取完整分支和来源核验候选，不执行应用原件。

## 并非每一步都要看，但省下的读数会花掉多少记忆

固定旧 Storybook 保留关系与八条命令，当前 birth 的终点、检查点及逐步精确分别需最坏 2/4/8 次读数。对已资格化累计路径的 create≥2/3 查询，自适应最坏次数为 7/6，强固定计划即使允许逻辑早停仍需 8。Wave 已知 fuel0 区域的 682 条边给出任意未来端点至多一次非空位读取的条件保障。合成独占窗口结构揭示固定 n 次降至自适应两次时最小辅助记忆需 n+1 个值。

```sh
node --max-old-space-size=192 scripts/adaptive_sampling.mjs --check experiments/adaptive-sampling/receipts/proof.json
```

[第四十九期报告](experiments/adaptive-sampling/REPORT.md)对全部合法后继独立核验提供的 Bellman 下界和实际可达策略产品上界，不赋予检查者环境动作控制或免费状态读权；真实运行 UNKNOWN。

## 什么样的微步可以从局部结果时钟消去

在固定 Rust 原子局部关系中，31状态66边归并为16状态32边，逐一核验12条隐藏中性边、54条直接可见边，以及每一个具体纤维成员的66条有限提升路径。同一可见局部结果词可能有不同的内部 C 读取历史和微步数，更强监视器不能沿用相同消去。

```sh
node --max-old-space-size=96 scripts/weak_cut.mjs --check experiments/weak-cut/receipts/proof.json
```

[第四十八期报告](experiments/weak-cut/REPORT.md)区分同资源、同代次及同一调用的前置控制证据，保留取消获胜的 OPEN 前缀与局部 RETURN 区别。这里只证明声明关系的有限可见词等同，没有建立真实策略、方法完成或物理计时保证。

## 忘不掉的那一点记忆究竟需要多少位

在正确已知初态和完整前后 q 侧读数的合同下，Wave 252 状态精确退休向量只需四个辅助记忆值（两位），尽管任意有限尾段不足；缺一个中间 q 边界已有反例。Storybook 当前 birth 和已执行末边事件共同只需两个值（一位）；仅采样端点的 1/2 步间隔连续恢复仍成立，3 步有反例。严格最小值由已核验闭合覆盖和共同输出区别下界相合，而非只比较优化器生成的商。

```sh
node --max-old-space-size=192 scripts/persistent_observer.mjs --check experiments/persistent-observer/receipts/proof.json
```

[第四十七期报告](experiments/persistent-observer/REPORT.md)分开辅助记忆、外部 q、初始化、末边事件和采样精度；未赋予真实观察权限，实际运行 UNKNOWN。

## 同一个安全保证，究竟可以少检查多少

固定已资格化的 Storybook 关系、策略和四命令步安全目标，直接共享前缀检查1,186条边，既有状态秩检查30条允许边；首次计入相同归档准备的本地小样本仅差约0.181ms。声明64位相邻排斥链通过632个局部动作案例证明同一前缀安全命题，完整可达图的约27.8万亿个状态只由公式计数，未生成。

```sh
python3 -I -S -B scripts/safety_benchmark.py --check experiments/safety-benchmark/receipts/proof.json
```

[第四十六期报告](experiments/safety-benchmark/REPORT.md)对照任意外延表资格化必须查全部相关行，以及早找到反例与证明最短反例的区别。归档准入、图构造、证书签发、温复验及直接前缀分别计量，不声称真实应用的端到端提速或全场景安全。

## 忘掉的状态还能从历史找回来吗

固定已有的 Storybook 9 状态与 30 条保留驱动边，当前 birth 身份最短统一窗口为一个已消费动作，末边 birth 事件需两个。Wave 的 164 类原商无法用任意固定尾段还原精确退休向量，但 84 条成功 collect 原件边均恢复为空。有限历史的长度和持久记忆状态数不同：合成延迟加 idle 控制无有限统一窗口，却能由正确初始化的一比特跟踪。

```sh
node --max-old-space-size=192 scripts/incoming_window.mjs --check experiments/incoming-window/receipts/proof.json
```

[第四十五期报告](experiments/incoming-window/REPORT.md)以同步对图的局部最长秩或实际环与尾巴核验最短窗口，区分底层命令时钟、保留域和已接受自环。读取和交付权限未获新增资格，真实运行仍是 UNKNOWN。

## 证明数值没变，旧见证还能用吗

在隔离 OCR 归档的三个采证阶段，前缀都已知发生构造，但仍有两个未清义务；固定两次调用的构造次数从 UNKNOWN 变为1，再保留1。源行和活动关系身份随采证变化，值可以沿用，见证必须重绑。11条规则分别沿用0、3、6条规则体，各阶段完整核对17条实际依赖边。

```sh
python3 -I -S -B scripts/certificate_dag.py --check experiments/certificate-dag/receipts/proof.json
```

[第四十四期报告](experiments/certificate-dag/REPORT.md)区分方向性上下界、当前覆盖与具体见证，验证删除极值或反例时的贡献索引维护。旧数值相同不能授予当前源身份、观测或控制权限；实际运行仍是 UNKNOWN。

## 长度一万亿的动作词数阈值，可以不生成那个巨大整数吗

固定已资格化的 Storybook driver，在一万亿个声明动作步下独立核验路径重数上界1，并通过截断数值幂证得至少100万个不同保留词。受控新边加入后，核对181个局部点积即可更新既有数值幂；其余相同的35层截断值沿用，旧完整证书及新重数资格另验。

```sh
python3 -I -S -B scripts/threshold_transfer.py --check experiments/threshold-transfer/receipts/proof.json
```

[第四十三期报告](experiments/threshold-transfer/REPORT.md)区分不同词、路径重数和已知/可能终点，检查独立截断多个矩会导致的近阈值假阳性。没有生成长词的实际精确数量，没有推出真实运行或控制能力；来源重绑、安全资格及计算成本分别记录。

## 同一行为切面怎样从两种语言进入中间层

同一中间层核验 Wave C++ 的收集方法与 Shadow Rust 的三处 CAS 微边界，分别保留类型、位置身份、前后态、结果、控制前驱与有序效果。六个 Wave 投影格与归档 252 条原件记录一致，八个 Shadow CAS 作用域格通过源资格复核；不按需求安全性提前过滤。未获证的发布、查找和中途退出后的后续仍保留开放上界，不将未知后态填入有限载体。

```sh
node --max-old-space-size=192 scripts/qualified_cut.mjs --check experiments/qualified-cut/receipts/proof.json
```

[第四十二期报告](experiments/qualified-cut/REPORT.md)复用已有 BIL 类型与求值器，区分方法完成、原子微步、前缀与调用者权限。文中另盘点 TS/JS、Python、Rust、C/C++ 的既有前端；本期不是完整语言翻译或真实运行资格，真实运行仍是 UNKNOWN。

## 一个联合终点直方图可以回答多少问题

固定已资格化的 Storybook driver 和旧保守策略，9 状态的联合 holder-age 监视器投影到已有 7 类商。四动作词共 1,296 个，保留 960 个、空支持 336 个；联合终点支持能够精确回答 65,536 个终点存在型谓词，再经 Möbius 逆变换恢复完整分布。非确定性路径数与词数分开，已知阻塞和未决结果不会被合并抹掉。

```sh
python3 -I -S -B scripts/monitor_histogram.py --check experiments/monitor-histogram/receipts/proof.json
```

[第四十一期报告](experiments/monitor-histogram/REPORT.md)还指出终点直方图不能直接作为可复合的行为关系，联合边际也不足以还原相关性。这里不增加运行时观察资格，不搜索新商或新控制策略，实际运行仍是 UNKNOWN。

## 换一组未来观察，原来的商还能用吗

在同一已获证细关系中，22 项新观察有 8 项可直接在原商读取，9 项需要细化，5 项未决。Wave 保留完整返回的 164 态商若要查询 A 的退休列表成员资格，需细化为 202 态；若观察精确列表身份和次序则需 252 态。各已知观察的最小等价关系取交，再由原 checker 核验，10 个完整共同观察组无须重新运行联合划分搜索。

```sh
node --max-old-space-size=192 scripts/observation_family.mjs --request experiments/observation-family/request.json --check experiments/observation-family/receipts/proof.json
```

[第四十期报告](experiments/observation-family/REPORT.md)区分源版本、作用域与新观察，并比较 Wave 实际串行夹具、Storybook 受控义务产品和 Vox 声明帧。缺失代次和外部事件仍是 UNKNOWN，不表示真实并发或服务获证。

## 一个已核验的新边，究竟增加了多少操作词

冻结 Storybook driver 的一个新增受控源点在两个上下文分别变为通过和已知违约。旧固定安全策略的 954 个四动作词仍然保留，新声明的最大安全策略精确有 960 个；旧乐观上界 974，不把未决词当成已安全。局部核对允许位置与稀疏有符号词数差，但不将混合变化净差当成新增词集合。

```sh
python3 -I -S -B scripts/word_delta.py --check experiments/word-delta/receipts/proof.json
```

[第三十九期报告](experiments/word-delta/REPORT.md)区分旧安全性与最大性、确定性词与路径计数，列出源重绑与计算成本。小模型未测得整体时间优势，真实运行 UNKNOWN。

## 哪些状态不必进入行为空间

固定 Wave 真实 C++ 头文件的单 owner、两读者槽、稳定对象身份与串行完成边界，逐一核对实际 1,402 条允许转移的前态、后态和返回值。完整 252 状态可以取商为 164 状态、1,002 条转移；三个过粗投影均有原件一动作反例。这里消去的是数学模型中的状态，不是生产代码里的退休对象所有权。

```sh
node --max-old-space-size=192 scripts/state_erasure.mjs --check experiments/state-erasure/receipts/proof.json
```

[第三十八期报告](experiments/state-erasure/REPORT.md)区分完整有限域、夹具不可用动作、AST 受限核验和真实原件回放。常规复验不用启动 Clang 或 Wave；生产并发、实际对象生命周期和内存收益仍是 UNKNOWN。

## 只修一条证据分支，最坏费用可以不涨吗

在五个明示合成世界里，新要求使旧 B 分支的共同策略失效；保留旧最坏费用下界，并在 B 内重新读一次即可得相同的最坏费用 3。新质量总费用的局部证明只给区间，完整参考另证；未知资格与确凿不可行也分开。

```sh
python3 -I -S -B scripts/strategy_rebind.py --check experiments/strategy-rebind/receipts/proof.json
```

[第三十七期报告](experiments/strategy-rebind/REPORT.md)比较受影响子树、分支预算余量、未来要求下过粗合并的反例。这个小实例没有测出耗时提速，也不代表实际应用的世界、权限或运行，实时状态 UNKNOWN。

## 同一策略何时首次失去保障

在固定旧 Storybook 驱动的九状态、六命令和十二个可限制观察动作槽中，区分执行两条命令和随后仍需许可非阻塞的两个查询。两者均能保留 36 个两步通过词；至少三条命令无同域固定安全策略。31 个参数化删除节点复核两种时域，原有全前缀证书保持不变。

```sh
python3 -I -S -B scripts/horizon_rank.py --check experiments/horizon-rank/receipts/proof.json
```

[第三十六期报告](experiments/horizon-rank/REPORT.md)分别核对最短已通过前缀、必需项、已知坏边与未知边。可选 `--reference` 独立枚举 4,096 张策略表，不是日常发证或复验所需。旧驱动与手动入口的计步和权限不可互换；真实运行仍是 UNKNOWN。

## 新增答案，旧的下界还能用吗

在固定、完整、不可变的合成快照上，Shadow 旧最优证明经独立核验后，另一棵 19 节点的树提供两个答案且达到同一最坏和质量总费用，无须新增下界搜索；旧选择的树却有两个混合叶。当前 Shadow 源字节漂移使该档案不能实时复用。

```sh
python3 -I -S -B scripts/readout_reuse.py --check experiments/readout-reuse/receipts/proof.json
```

[第三十五期报告](experiments/readout-reuse/REPORT.md)分开旧下界核验、共同叶标签和紧边检查，并用 Shadow 与 Wave 的纯嵌套合取对照独立产品质量假设。作用域、费用和快照变化不能沿用旧最优数值；真实运行仍是 UNKNOWN。

## 六个端点可以核验多少能力包

在固定手动调用范围、时钟、必需动作和可忽略的新增能力下，核验两个极小可行包、四个极大不可行包。11 个结构节点覆盖全部 32 个组合，不需要逐包调用行为求解器；未覆盖域不作不可行判断，也不声称精确成本最优。实际运行仍是 UNKNOWN。

```sh
python3 -I -S -B scripts/capability_frontier.py --check experiments/capability-frontier/receipts/proof.json
```

[第三十四期报告](experiments/capability-frontier/REPORT.md)分别列出独立穷举工作量、结构覆盖与原生内证检查、历史证书重发耗时。费用单独重计；观测与记忆须有共同供给保证，任意改变权限、必需动作或计步不沿用旧结论。

## 跨调用身份与共同见证

在明确封闭的两步固定路径，Rust/C 接受相同尺寸约束不代表宽高传递一致；Vox 忽略错线返回不代表原代次义务已清偿。分别核验局部安全、共同中间见证和联合保证。开放或多回应的关系拒绝本期证书，生产运行仍是 UNKNOWN。

```sh
python3 -I -S -B scripts/call_link.py --check experiments/call-link/receipts/proof.json
```

[第三十三期报告](experiments/call-link/REPORT.md)列出跨语言字节位置、同代次义务、时钟和缺证反例。可选的 `--paint-source` 仅重新核对实际源字节与锚点，不声称执行了完整应用。

## 需求至少要保留多少操作

在同一 Storybook 驱动和计步口径下，比较达到四步动作词门槛所需的最小观察成本。改价不改变行为关系；手动采用入口和 Vox 分支另有自己的作用域。

```sh
python3 -I -S -B scripts/capabilities.py --request experiments/capabilities/requirements.json --check experiments/capabilities/receipts/requirements-proof.json
python3 -I -S -B scripts/capabilities.py --request experiments/capabilities/priced.json --check experiments/capabilities/receipts/priced-proof.json
```

[第三十二期报告](experiments/capabilities/REPORT.md)区分「有安全策略」「保留至少一些操作」和「精确复现最大策略」，并列出通知可靠性、补证与控制权限的边界。

## 调用者能做到哪些限制

Storybook 的两个任务已经发出后，入口无法指定谁先返回。下面第一条离线核验控制权、最短反例和实验守卫。第二条在相同模型下计算所有长度为 100 的请求词，分开统计满足、违约、未知、拒绝和不可用。

```sh
python3 -I -S -B scripts/enforcement.py --check experiments/enforcement/receipts/proof.json
python3 -I -S -B scripts/enforcement.py --words 100
```

加 `--live` 可在有固定本地源码的环境中串行重采。[复验说明](experiments/enforcement/REPORT.md)列出适用条件。守卫只在隔离切片中运行，真实服务进度仍待验证。

## 要按期完成，哪些动作必须受限

同一份 Storybook 关系，用两条命令比较调度器有权限制重复启动和必须始终允许启动的情况。

```sh
python3 -I -S -B scripts/environment.py --case storybook --request experiments/environment/service.json
python3 -I -S -B scripts/environment.py --case storybook --request experiments/environment/mandatory.json
```

前者有一套最宽的全信息规则，后者到第 3 步就可能违约。只观察当前持有者时，前者有两套互不包含的极大规则。见[命令行、证明、Paint 与 Vox 静态资格](experiments/environment/REPORT.md)。

## 同一笔义务还能挂多久

用 CPython 3.14.2 离线复查两份固定源码记录。第一条给出可重复保留同一笔义务的循环，第二条给出当步清偿的证明，第三条检查自行声明的接力协议。

```sh
python3 -I -S -B scripts/obligation.py --case storybook --check experiments/obligation/receipts/storybook-proof.json
python3 -I -S -B scripts/obligation.py --case ocr --check experiments/obligation/receipts/ocr-proof.json
python3 -I -S -B scripts/obligation.py --plan experiments/obligation/handoff.json
```

`status` 检查查询步数以内是否违反所选约束，`bound` 在无期限安全闭表上另求统一清偿上界。`liveRuntime` 保留未知。见[源码重采、假设与最短反例](experiments/obligation/REPORT.md)。

## 哪些失败可以直接重试

用 Node 24 离线核对两份不同问题。第一条复核外部安装、本地应用及迟到效果需要的最小观测。第二条只允许看到调用端记录，返回无法区分的失败历史。

```sh
node scripts/commitment.mjs --case book2 --check experiments/commitment/receipts/book2-proof.json
node scripts/commitment.mjs --case book2 --request experiments/commitment/client.json
```

两份历史都可能显示失败并释放登记，其中一份仍可在重试结束后写入。见[隔离执行与定向复验](experiments/commitment/REPORT.md)。真实 IPC 与磁盘写入均未执行。

## 先检查响应是否列全

在两版 Storybook 的异步回调中，哪些调用一定释放登记，哪些仍会挂起？如果不知道回调会做什么，还能核验哪部分？在 Node 24 和 CPython 3.14 下运行下面的离线复核。它以归档的行为 IR 为前提，检查分支覆盖、未知位置、版本差异与需求判定。

```sh
node experiments/closure/replay.mjs --check
```

有同机 Storybook 固定 Git 对象和指定 TypeScript 编译器时，追加 `--live` 可重新提取源码、执行受控切片。见[完整操作](experiments/closure/REPORT.md)。只有已封闭的区域才能交给下面的判定入口。

## 判断多条要求能否同时满足

同页不同区域的第二个请求必须立即进入或被拒绝时，整页互斥和区域独立能否同时实现？用 Python 离线检查下面的二步冲突。去掉第一条命令的 `--check` 和证书路径即可重新求解。把模型换成 `promote-open.json` 或 `promote-queue.json` 可比较未知与可满足的情形。

```sh
python3 -I -S -B scripts/evaluate.py --design experiments/compatibility/models/promote-binary.json \
  --request experiments/portable/example-page-exclusive.json \
  --request experiments/portable/example-region-independent.json \
  --check experiments/compatibility/conflict.json
python3 -I -S -B experiments/compatibility/structure.py --check experiments/compatibility/structure.json
```

第二条命令验证排队策略，检查重复请求能否被区分，并重建两套确定性行为的最小状态数。要考察已有实现在指定环境里满足哪些要求，把 `--design` 换成 `--source` 并保留同一组需求。见[源码与设计对照](experiments/compatibility/REPORT.md)。

## 从一条需求找出下一处需要实测的操作

使用 CPython 3.14，第一条命令可在独立检出目录离线运行。第二条命令读同机已审查的 OCR worker 和一份独立要求，最多补一个未知点。

```sh
python3 -I -S -B experiments/portable/ocr.py --check experiments/compatibility/ocr-seal.json
python3 -I -S -B scripts/evaluate.py --source ../infer-runtime/workers/ocr_worker.py \
  --request experiments/feedback/example-return-identity.json --budget 1
```

同一入口也接受 Storybook 的 TypeScript 原件。以下命令需要同机个人仓库、Node 24 和指定的 TypeScript 6.0.3。没有这些依赖时，仍可单独运行上面的 Python 实验。

```sh
git -C ../storybook-co-editor cat-file blob 9e3353d39418f1577248dfe74d986099ebd4e16f:app/src/components/studio/useIllustrationQueue.ts | \
  python3 -I -S -B scripts/evaluate.py --source - --request experiments/portable/example-cancel-clears.json --budget 4
python3 -I -S -B experiments/compatibility/sources.py
```

入口按需求选取已审查的适配器，每次从源码生成行为中间表示、约束判定、尚未覆盖的路径和撤回清单。归档环境为 CPython 3.14.2 和 Node 24.13.0。采集只运行[受控函数切片](experiments/portable/REPORT.md)，没有调用 OCR 模型、整套应用或在线服务。

## 一段代码能支持什么保证

用 Node.js 24 查看 Storybook 三个版本、Rhythm 和 Shadow 的固定切片。第二条命令比较跨工作区请求在合成共享集合中的占用键。实际挂载的集合归属见[工作区追踪](experiments/compatibility/workspaces/REPORT.md)。第三条查看 Shadow 任务槽的释放顺序和未核实的调用前提。

```sh
node scripts/recognize.mjs --list
node scripts/recognize.mjs --site book2 918
node scripts/recognize.mjs --site shadow
node scripts/recognize.mjs --cross
node scripts/recognize.mjs --issue | node scripts/recognize.mjs --check -
node scripts/recognize.mjs --verify
```

这些命令使用仓库内的证据。可复制[约束文件](experiments/recognition/contract.json)，修改观察字段，在子命令前加 `--contract FILE` 重判。需要从本地 Git 对象重新提取和执行原件时，见[第二十三期的复验步骤](experiments/recognition/REPORT.md)。局部占用、失败后释放和外部效果分别判定。

## 这次执行还缺哪些信息

在 Node.js 24 下对同一组受控执行提问。第一条检查 Storybook 的首次失败和重试通知要求是否同时成立。第二条假设已经收到成功回执，查看下一问。第三条查看 Shadow 错过前两个采样点后还剩什么证据。

```sh
node scripts/diagnose.mjs both
node scripts/diagnose.mjs both --read '[["receipt",true]]'
node scripts/diagnose.mjs missed
node scripts/diagnose.mjs --verify
```

这些命令只读归档。每个最短步数都有固定的候选执行、可用探针和计价方式。无法保证判明时，入口会给出仍相容的答案和各首问可能遇到的障碍。[第二十二期报告](experiments/diagnosis/REPORT.md)说明如何定义问题、导出证书和复核来源。

## 新版本需要重跑哪些输入

在 Node.js 24 下离线复核 Storybook 的源码切片、迁移清单、原件裁判和七组子证书，再核查揭盲后专门补测的未知行。

```sh
node scripts/qualify.mjs --verify
node experiments/qualification/fill.mjs --verify
node experiments/qualification/opaque/verify.mjs --verify
```

真实提交上有 12 行返回值变化，分页入口本身的文本完全相同。两个受控版本还检验了依赖重绑、代表输入和拒答。原件调用数与实际耗时分开统计。[第二十一期报告](experiments/qualification/REPORT.md)给出运行原件所需的固定源码、编译器和分阶段命令。

## 连续变更后，还能相信哪条结论

在仓库根目录用 Node.js 24 离线运行。第一条跟踪 Storybook 三版历史类，第二条在同一版本逐次修改读数、验收条件和回调能力，第三条把 Shadow 的完整问题逐行送进维护会话。加 `--audit` 会在每次更新后另走第十九期全量路径做对照。

```sh
node scripts/renew.mjs history --audit
node scripts/renew.mjs policy
node scripts/renew.mjs shadow --inputs | node scripts/renew.mjs --stream
node scripts/renew.mjs --verify
```

会话只在进程内保存上一次已核查的结果。入口只接受已登记的证据来源。源码、行为判断和原件轨迹分别判断能否复用，缺少外部效果语义就保留未知。[第二十期报告](experiments/renew/report.md)列出逐版判断、未决范围与计时。

## 只看到部分状态，哪些保证可以成立

在仓库根目录用 Node.js 24 离线运行。第一条命令问两枚按钮都可用时，接下来 20 步中的任一次复制失败能否保住两枚按钮。第二条固定实现，改变时限。第三条看 Shadow 拿到两位调度信号后，还需哪些值才能断定预热会被拒绝。

```sh
node scripts/region.mjs buttons --at '{"canUndo":true,"canRedo":true}'
node scripts/region.mjs buttons --curve --horizon 100
node scripts/region.mjs blocked --at '{"active":true,"scope_pending":false}'
node scripts/region.mjs --verify
```

最后一条复核九个问题和两批原件证据。用 `--json` 查看单题的所有并列答案、删项见证和未知路径。[第十九期报告](experiments/region/report.md)给出换合同、重新采集和测量成本的方法。所有结论都有明确的初域、动作、环境和观察边界。

## 先给出设计，或只给一条需求

在 Node.js 24 或以上版本中运行下面的命令。两条命令用同一份 Storybook 源码证据，分别从不同的问题出发。

```sh
node scripts/refine.mjs --all
node experiments/refinement/retention.mjs
```

第一条检查三个版本的受限模型是否符合独立设计的导航操作，并复核原类记录。它分开报告正常、抛错和已经产生外部作用的路径。第二条只问容量何时会淘汰最早的快照，反推最短反例、所有动作组合的步数保证和足够的观察字段。见[实验与可复验范围](experiments/refinement/report.md)。

## 先看一条保证有多少证据

用 Node.js 24 或以上版本，在仓库根目录运行

```sh
node scripts/evaluate.mjs writer
node scripts/evaluate.mjs writer --audit
node experiments/assurance/metrics.mjs
```

第一条命令只看 Shadow 三版保存程序的计划和预算内记录。它分开列出有限模型结论、已取得的反例、仍未判定的范围和建议补测的输入。第二条才核对全量记录。第三条比较相同预算下不同选测方法的命中和成本。

换成 `history` 可评估 Storybook 的撤销历史。`node scripts/evaluate.mjs history --json` 能定位每条义务与源码边界。`node scripts/assure.mjs report history --json` 列出完整轨迹。复验不需要启动应用。重新采集要有对应的源码和工具链，详见[实验报告](experiments/assurance/report.md)。

## 出错之后，怎样决定下一步

从 Storybook 撤销和 Shadow 异步保存的[失败路径](experiments/retry/report.md)出发，追到失败前真正写过的位置、已经发出的事件和仍待完成的回调。把一次成功与失败后再试的两条历史交给同一份验收条件。还能反过来问，给定眼下看得见的信息，有没有一个所有可能起点都能接受的处置。

```sh
node experiments/retry/check.mjs
node experiments/retry/cli.mjs conflict experiments/retry/contracts/policy-ir.json experiments/retry/contracts/policy.json
```

第二条命令使用[三个可能的保存后态](experiments/retry/contracts/README.md)。它比较四种候选策略，在没有共同方案时给出冲突条件和逐项删除的见证。能否获得区分这些后态所需的回执，必须另查实现。

## 需求和源码怎样对上

从[同一组调度状态](experiments/compile/explorer/index.html)出发，试着只预测一个动作能否启动，再加上另一个动作。原先忽略的字段可能已经决定了第二个答案。

第十五期把[人写的约束](experiments/compile/contracts/request.json)和[从实现提取的状态变换](docs/compilation.md)分开编译。两边在有类型的参数、状态、返回和观察上对齐。工具可以发现前提没有对象、要求彼此矛盾、实现偏离某条后件，以及当前还缺哪一类证据。能处理的语义范围见[四组语言的实验](experiments/compile/report.md)。

```sh
node experiments/compile/check.mjs
node experiments/compile/views/ask.mjs shadow_request experiments/compile/views/request.sbs.txt
node experiments/compile/views/ask.mjs paint_expanded experiments/compile/contracts/legacy.json
node experiments/compile/contract-text.mjs experiments/compile/views/request.sbs.txt --check experiments/compile/contracts/request.json
node experiments/compile/cli.mjs contract experiments/compile/contracts/contradiction.json
```

第一条离线复验已存证据。两条 `ask` 命令分别问“连续请求两次需要记住什么”和“Paint 的新实现还能不能满足旧约定”。可以改写[两次请求](experiments/compile/views/request.sbs.txt)的副本再查询。最后两条单独检查文本与 JSON 的等价性和一对互斥要求。运行条件和从源码重采的方法见[报告](experiments/compile/report.md)。

## 给两版源码，能自动决定跑什么吗

第十四期把问题限定为同一输入的返回与声明效果是否保持。工具读取固定 Git 对象，发现候选、提取依赖与条件、保存旧见证，再决定哪些可以沿用、哪些需要重新计算、哪些必须补证或暂时答不了。可执行的是支持范围内的隔离调用。在发布和清理这样的场景中，返回成功还不足以判断最终的目录内容。

```sh
npm run sbs -- prospective list
npm run verify:prospective
node experiments/prospective/check.mjs
```

[第十四期报告](experiments/prospective/report.md)给出单仓库自动运行和分阶段复验的命令。主试验少跑 231/512 次受支持的真实调用，但静态准备时间超过批次省下的时间。可以在[对照页](experiments/prospective/explorer/index.html)查每项判断。[追加的字体函数](experiments/prospective/challenge/index.html)把旧输入全部重跑也看不到变化。发现这个遗漏后，[条件提取器](experiments/prospective/frontier/notes.md)从新增分支自动找出两个新输入，两版原件在这两项上都给出了不同结果。

## 怎么判断一个状态能不能省掉

Shadow 里照片的标记和星级没变，可能一直没动，也可能被改过又恢复。若只要求“拒绝过期请求”，全部拒绝就能做到。再加上“其余条件满足时，必须放行有效请求”，只看这两个字段就无解。SBS 用两条实际历史给出反例，再加入持久化的事件序号检验能否分开。Paint 的草稿失败和 Storybook 的异步重试提供了另外两种约束。

```sh
npm run sbs -- maintain list
npm run sbs -- maintain explain shadow
npm run sbs -- maintain policy
npm run verify:maintenance
```

先看[第十三期报告](experiments/maintenance/report.md)中的实际反例和成本。`explain` 比较逐版全量计算、按文件重算、按语义重算和按实际读取的前提重算。`policy` 把七种不同要求作用到同一批历史上，分别报告只掌握已见样本和显式限制在这些样本时的答案。

## 哪些异常可以直接求出来

给定起始条件，执行 n 个合法动作，软件能到达哪些状态？哪些输入会使某项承诺必然失效？SBS 用外部契约定义这些问题，从受控执行学习行为表，合并对当前问题等价的状态，再把求出的反例交回真实软件核对。每个结论注明动作边界、观察和环境范围。

在 Paint 中，两条历史都显示“正在计算，还没有预览”。第一次后台回复是否应该发布，取决于有没有排队的请求。若再等一次回复，还需要知道排队请求的参数。第十二期把 Paint、Shadow、Rhythm、Storybook、Wave 和 Vox 的固定版本接入同一套查询。可以看反例、导出有出处的行为记录、给记录施加独立的验收要求，或检查哪些结论仍缺证据。

```sh
npm run sbs -- transfer list
npm run sbs -- transfer explain paint
npm run sbs -- transfer ir rhythm
npm run sbs -- transfer law ir rhythm - <<'JSON'
{"op":"eq","path":["value",0,1],"value":"select-distinct"}
JSON
npm run verify:transfer
```

第四条命令问“再次选择该内容，一定返回这次传入的编号吗”。已有候选会复用先前编号。结果列出两条支持记录和一条反例。这个要求是用来挑战实现的假设。归档复验只需 Node.js 24 或更新版本。重新提取原件、复查 Lean 以及查看开放问题见[复验步骤](experiments/transfer/report.md)。

在 Shadow 的持久化组件上，可以把“恰好三步后，一定还有待办吗”交给从源码提取的模型。每步允许清掉加载、取走照片请求、撤销关闭应用中的任意一种。反推得到的条件是起初有待保存版本或待关闭照片。改变可选动作，答案会随之改变。第十一期把有证明的关系、有限模型计算、原件观测及未知条件分别记录。

```sh
npm run sbs -- behavior store 3 BTa
npm run sbs -- behavior diff
npm run sbs -- behavior mask
npm run verify:behavior
```

在 Shadow 第 353 版，连续提交 A、B、A，最后统一处理回调。每次都放行后台和每次都保持，最终都显示 A。只要第一次放行、第二次保持，第三次无论怎么选都会显示 B。这条条件可以从表中反推出。换到第 493 版，八种时序都显示 A。

```sh
npm run sbs -- interleave 353 'ABA!'
npm run sbs -- quotient 353 3 '0110*'
npm run sbs -- prove
npm run sbs -- async 352 AFX
```

第一条核对八次原件执行，第二条直接求受限条件下的所有可能结果，第三条复核逻辑证书，第四条显示一次错误恢复。下载项目后直接用浏览器打开 [index.html](experiments/async/explorer/index.html#orders)，可更换动作、控制器、时序和观察，不需要启动服务。

## 改了选择，哪里还需要复查

扫描中的图库只改了核对选择的逻辑。旧版把 A 加入候选，新版同一次点击把 A 从候选移除。对决不再产生胜者，快速比较也换了一对照片。第一条命令只用在线记录列出旧证据失效的位置。后两条对照未插桩原件的全查，追到上游写入。

```sh
npm run sbs -- propagation 642 changes
npm run sbs -- propagation 642 path 5
npm run sbs -- propagation 642 edge 44
```

[第九期](experiments/propagation/report.md)在 256 条同步流程中复查了 6,728 条证据，确认 3,481 条失效，14,742 条保留上次实测版。只跟着源码走会漏掉 261 条。按输入变化继续追，逐步重建与全查一致。同版合并相同状态与操作后，十次更新实测 3,196 步。局部修改受益最大，三个功能一起大改时逐条补测反而更慢。

## 一条预测多久没有在真实软件上核验

第 651 版的一条照片移动路径，模型沿用了第 557 版的观察。第 612 版改变了重置通知，这条路径直到第 651 版仍然预测错误。下面两条命令对照原方案与补充方案，可以逐步查看上次实测、上次写入和当前全查结果。

```sh
npm run sbs -- rolling 651 layout path 3731
npm run sbs -- rolling 651 layout path 3731 --finish
```

[连续版本实验](experiments/rolling/report.md)记录从首版到 100 次更新的总成本。补齐新状态后，旧状态的答案仍可能过期。当版查完变化动作下的可达转移，反而比限额复查少跑 2,023 条。这个结果来自揭盲后的实测补充，限于两套组件及固定六步路径。

## 哪条旧规则被推翻了

在 Shadow 选片网格中把第一张照片移到最后，旧版显示顺序不变，新版立即重排。第一个命令找到这条规则的反例。第二个命令显示，移动以后再次设宽，行数和首行张数也会推翻旧规则，但另一些字段只能标成未知。

```sh
npm run sbs -- blind 35 move.ids
npm run sbs -- blind 35 path 3995
npm run sbs -- blind
```

[历史留出盲测](experiments/blind/report.md)先冻结规则与套件，再封存所有方法的报警，最后全查。复用旧表时，SBS 用 741 条路径命中 62/68 项，三元用 2,254 条命中 50 项，四元用 36,317 条命中 62 项。按首次出现分歧的规则计，三者都找到 50 项。首次建表的代价和未命中的具体状态，限制了能替代的测试范围。

## 失败后可以重试吗

在 Shadow 的三份真实提交中，同样显示失败，改变错误的可重试标记会使新版的回答分叉。第一个命令对照只差一个标记的两条路径。第二个命令展示清单可见、服务接受、渲染得到像素之间的区别。两者都只读存档。

```sh
npm run sbs -- shadow
npm run sbs -- shadow bridge
```

[第六期报告](experiments/shadow/report.md)比较相同预算下的有序三元组、四元组、按失败原因分组、反例配对和反馈追问。三组旧版规则分别对应重试、取消和恢复。共 14 个读数，其中 8 个在发生变化的版本上通过了原样复核。

## 两幅空白画面能否合并

运行 `npm run contrast:observation`。两张空白画面单独去蒙版、补画或撤销都分不出来，先撤销再补画却出现了区别。

第五期让 Paint 的真实笔刷和 WebGL2 渲染器处理 512 种历史。只看当前画面，8 类就够了。还要处理撤销后再编辑，512 种全部可以区分。把同一个局部规则应用到不同位置，8 个均匀样本又能预测 1,008 组非均匀样本。羽化和编辑上限分别暴露了邻域与历史依赖。详见[第五期结果及限制](experiments/paint/observation/report.md)。

## 一个蒙版按钮为什么不能直接禁用

图层行的蒙版按钮承担两件事。普通点击请求编辑，⌘ 点击把蒙版载入选区。切换目标图层和父组的可见性及锁定状态后，16 种组合中有 15 种不能进入编辑，却仍可载入。直接禁用整颗按钮会让两种能力一起消失。

```sh
npm run sbs -- mask
npm run sbs -- impact visible
npm run sbs -- diff --ref=06ae83d
npm run sbs -- action 蒙版羽化 --ref=a506f02
```

这些查询读取本地存档。它们分别从验收承诺、状态字段、版本变化和具体动作进入同一份证据。运行 `npm run sbs -- list` 可查看采集时工作树的动作名。下面一条命令会在指纹匹配的真实组件上依次尝试普通点击和 ⌘ 点击。

```sh
npm run sbs -- replay 图层属性 编辑蒙版/添加蒙版 完成蒙版编辑 解锁/锁定 编辑蒙版 ⌘编辑蒙版
```

## 同样的操作，下一版还成立吗

运行 `npm run contrast:versions`。例如在草稿开始写入后马上改名，旧版放弃这次写入，后续版本会追写到最新内容。再往后两次改动换了草稿协议，同一问题的答案仍相同。

七个真实提交中，旧规则有 70/84 次能原样沿用。共同输入的 5 项变化，三元组和迁移方法都找到了。另有 9 项只在新增输入上失效。迁移必须主动询问新增输入，单测旧代表会漏掉这 9 项。[第三期报告](experiments/paint/versions/report.md)列出了所有测量口径和成本。

## 三元组一样，保存结果也一样吗

运行 `npm run contrast`。两条九步路径各覆盖完全相同的 26 个有序三元组。保存结束前六项读数都相同，文件里的图层都叫 B。第一条撤销回保存起点，第二条在新分支上又得到了同名的 B。只有第二条仍显示未保存。

第二期让程序从可观察的历史中挑选能区分反例的字段，再用更长的路径检查。当前建议用三元组和四元组安排广泛测试，把反例用于修正模型和保留短回归用例。实验按[正常编辑和注入对照](experiments/paint/refinement/protocol.md)分别计分。

## 五步看清一个反例

两次改名依次得到 L1 和 L2。两条路径在保存结束时都停在 L2。第一条保存的是 L1，撤销后正好回到已保存版本。第二条保存的是初始版本，撤销后仍有未保存的修改。

```sh
npm run replay -- background edit start edit ok undo
npm run replay -- background start edit edit ok undo
```

输出逐步列出契约预期和真实组件观测。下面这条命令让一次性夹具错误地把当前版本标为已保存，演示如何定位首次分叉。

```sh
npm run replay -- background start edit ok --fault=ack-current
```

## 复验

本机使用 Node 24。第十二期和第十三期的离线检查只用 Node 内置模块，第十一期另用 Python 3 复核。早期 Paint 组件回放默认加载相邻的 `../paint` 工作树及其现有 `node_modules`，可用 `PAINT_ROOT` 指定另一份可信的 Paint 仓库。跨项目复采用 `SBS_REPO_ROOT` 指定各仓库的共同父目录。无需为本项目安装 npm 依赖。

| 命令 | 用途 |
|---|---|
| `npm run model` | 不加载 Paint，输出小模型、规模变化、反例和增量对照 |
| `npm test` | 独立穷举核对签名、证据失效和组件测试 |
| `npm run verify:prospective` | 离线核对第十四期预先封存的选择、执行记录和独立审计。原件复采与证明检查见[第十四期报告](experiments/prospective/report.md) |
| `npm run verify:maintenance` | 离线核对第十三期版本轨迹、条件策略和证书。原件复采、成本对照和重新检查 Lean 见[第十三期报告](experiments/maintenance/report.md) |
| `npm run verify:transfer` | 离线核对第十二期六个适配器、反例、条件写入和规则应用。复采与重新检查 Lean 的命令见[第十二期报告](experiments/transfer/report.md) |
| `npm run verify:behavior` | 离线重算第十一期的控制流、有限模型、证据和投影。加 `-- --source` 重提取固定源文件，加 `-- --lean` 重检证明 |
| `npm run verify:async` | 复核[第十期](experiments/async/report.md)异步恢复、局部更新、外部验收和证明。加 `-- --source` 核对提交，加 `-- --live` 编译五版控制器重新采集 |
| `npm run verify:actions` | 复算动作表、组合计数、同构代表和交互页数据。加 `-- --live` 重跑原生计时及代表 |
| `npm run verify:mixed` | 复算黑盒主动查询、混合时序、取商映射和异常条件。加 `-- --live` 重新在线选路并全查 |
| `npm run verify:propagation` | 离线核对[第九期](experiments/propagation/report.md)的检查点、依赖传播、失效清单与同版合并。加 `-- --source` 核对来源，加 `-- --live` 重跑六组、独立全查及三轮补充实验 |
| `npm run verify:rolling` | 离线还原[第八期](experiments/rolling/report.md)的 100 轮增量、模型与成本。加 `-- --source` 核对来源，加 `-- --live` 编译并重放主组和补充组 |
| `npm run verify:blind` | 离线核对[第七期](experiments/blind/report.md)的冻结记录、规则、套件和裁判。加 `-- --source` 核对 Git 来源及补链，加 `-- --live` 重跑 52 个目标 |
| `npm run verify:shadow` | 离线复算[第六期](experiments/shadow/report.md)。加 `-- --live` 重跑三版队列，加 `-- --bridge` 编译并核对桌面服务与 CPU 渲染 |
| `npm run capture:shadow` | 从 `../shadow` 或 `SHADOW_ROOT` 的固定 Git 对象重采三版队列，在新的 `runs/shadow-*` 中保留每次结果 |
| `npm run contrast:observation` | 查看实测的像素反例、合并边界、编辑上限和补测对照 |
| `npm run verify:observation` | 离线复算[第五期证据](experiments/paint/observation/evidence/manifest.json)。加 `-- --historical` 重采两份提交，加 `-- --live` 再核对工作树 |
| `npm run observe` | 用 Paint 已安装的 TypeScript 和本地 Python Playwright 的离线 Chromium 运行 WebGL2 实验，写入新的 `runs/observation-*`。[环境与协议](experiments/paint/observation/protocol.md) |
| `npm run sbs` | 默认查看 Paint 蒙版的五条暂定承诺。加 `-- --help` 列出各期查询入口 |
| `npm run discover` | 读取五个固定提交和当前工作树，用 Paint 已安装的 TypeScript 编译受控组件，结果另存到新的 `runs/discovery-*` |
| `npm run verify:discovery` | 离线重算[第四期存档](experiments/paint/discovery/evidence/manifest.json)。加 `-- --historical` 重采五个提交，加 `-- --live` 还核对工作树 |
| `npm run experiment` | 重跑三套设计、计时和故障对照，每次写到新的 `runs/paint-*` 目录 |
| `npm run contrast:versions` | 直接对照七版的保存、草稿、撤销和画风候选 |
| `npm run evolve` | 读取七个 Git 对象，独立采集、选路并实际重跑八套方法，另存至新的 `runs/versions-*` |
| `npm run verify:versions` | 从[第三期存档](experiments/paint/versions/evidence/manifest.json)复算。加 `-- --live` 重放七版套件和文件互读 |
| `npm run forecast` | 用最后一版冻结规则核对当前工作树，要求动作能力一致，输出到新的 `runs/forecast-*` |
| `npm run verify:forecast` | 离线复算[第三期工作树附录](experiments/paint/versions/forecast/forecast.json) |
| `npm run contrast` | 在真实组件上复现第二期的两条同三元组路径，显示查表预测和实测结果 |
| `npm run refine` | 重跑第二期，输出到新的 `runs/refinement-*` 目录。复用一期的首错表，需要原 Paint 指纹 |
| `npm run verify:refinement -- --current` | 对照当前 Paint，重算[第二期存档](experiments/paint/refinement/evidence/manifest.json)中的分组、反例、套件和分数。仅离线复算可省去 `-- --current` |
| `npm run history` | 从 Git 对象加载相邻两版源码并重跑，结果输出到标准输出 |
| `npm run native` | 用本地 Rust 及 Cargo 离线缓存，在临时目录核对原生草稿存储 |
| `npm run verify` | 校验 [存档](experiments/paint/evidence/manifest.json)，重建图、路径、覆盖计数和故障分数 |
| `npm run verify -- --current` | 额外比较存档与当前 Paint 文件的指纹。出现漂移应另做新实验 |

每次主实验只在全部检查完成后生成 `manifest.json`。旧证据不会被自动覆盖。Node 的 TypeScript 变换仍会打印实验性功能提示。历史组件与原生存储是独立验证层，均不启动桌面窗口。

第三期采集时，当前 Paint 工作树已有五个文件与前两期存档不同。前两期的离线复验仍可执行。二期的 `contrast`、`refine` 和要求 `--current` 的检查都需要匹配旧指纹。第三期的历史实验直接读取固定提交，不依赖当前 Paint 源码和旧快照相同。
