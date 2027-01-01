# 已资格化分支名册如何进入独立需求（阶段 52）

阶段 50 已将 Storybook 驱动命令、义务产品与缺口重绑定跑通。阶段 51 给出 Python 单次调用的源资格证明。这里把后者接入同一评估报告结构，复用原源证明核和独立的三值监视器，**不是再写一个 Python 前端或通用求解器**。

入口：

    python3 -B scripts/assess_call.py --request experiments/assessment-completion/requests/typed-exits.json
    python3 -B scripts/assess_call.py --request experiments/assessment-completion/requests/typed-exits.json --proof
    python3 -B scripts/assess_call.py --request experiments/assessment-completion/requests/typed-exits.json --check experiments/assessment-completion/receipts/typed-exits-proof.json

接口仅接入固定阶段 51 的原始源资格档案。先核对源资格回执的文件字节和 seal 及工具、输入 pins，再通过已固定的原核只读检查命令重演验证；不允许调用者自带代码、验证器、源资格标记或随意缩小已声明域。此处的静态 AST 复核不执行原应用、模块或原函数。

## 名册、边界和监视器

固定有独立来源资格的作用域，令有限输入名册为非空集合 D；每个输入都有一个未筛选的独立点。源提供者还须交付独立分支名册及入口、守卫、效果顺序、身份和退出边界的资格。对每个点：

- 若来源核已证该点的完整单次调用结果为单元素精确关系，则允许消费其 RETURN 或 RAISE；异常是完成至调用者的类型化结果，不是 OPEN。源点、分支、ordered journal、sourceRef、scopeRef、qualificationRef、actorRef、actionRef 和 anchor 摘要保留。
- 无完整结果覆盖的点保持 OPEN，上载体未封闭。即使源语法能定位多个分支，也不能把语法名册当作语义覆盖，不能给 OPEN 加返回值、退出点、后续、效果或一个已经完成的调用时钟。
- 未指定的域外点本阶段不判断。输入名册完整与实际语义覆盖完整不同；上者不能推出下者。

需求独立给出目标 ALL_DECLARED_SINGLE_INVOCATION_COMPLETIONS、时钟 SERIAL_FUNCTION_CALL_COMPLETION、观察 QUALIFIED_PARAMS_AND_EXIT_ONLY 和 forbidden 谓词，仅允许原监视器 DSL 读取已资格化的 params 和 outcome。某个存在但未获证字段的读取返回观察缺口。不读取伪造的空前态、选择或后态；不接收多调用时域。监视器只在已资格化完整退出点运行；未完整结果的点即使谓词恒假仍未证完成。原事件序保留在源资格回执及绑定摘要，并不把退出观察扩大成任意事件谓词。

对每个已获证单值完成 r，计算 B(r) 为 forbidden 的三值结果：真为 BAD、假为 PASS、未定义为 UNKNOWN_OBSERVATION。未获证完成标为 OPEN_SOURCE（不同于观察缺口）。

- 存在合格的 BAD，可反驳全称命题：其当前同作用域合格结果是下界见证。这不依赖其他点是否尚 OPEN；见证属于独立声明的条件源调用，不等于生产执行观察。
- 全称 SAT 的充分条件是 D 非空、完整语义和分支名册覆盖，每个点的真实条件退出关系都为已证单值完成，且 B 在每点均为假。由覆盖及逐点蕴含证得所有声明调用完成且满足需求。不是任何一个开域谓词的真值规定。
- 其他情况为 UNKNOWN，而不是否定或无行为。源缺口与监视器缺口独立保留，不能伪造已知通过或无竞争响应。

精确名册在这个单次复验里是平凡身份抽象，不合并入口，也不把重复返回值当可复合相同状态。无需第二个图求解器。组合仍未资格化。

## 共用评估报告、不同前沿时钟

保留阶段 50 的 sbs.assessment-report/1 顶层字段及每个 stages 项的 sourceRelation、monitor、abstraction、certificate、gapPlan。sourceAcquisitionMode 区分此处的 CHECKED_QUALIFICATION_RECEIPT_ONLY 与原阶段的归档点补证；此处无时间阶段变化（stage=null，admittedStages=[]，rebind=null）。证书的具体字段依 primaryGoal 分派，**不能将某个分支的完成断言当作另一分支的非阻塞策略或无过滤命令前缀安全**。校验回执时重新核对 provider、作用域、独立需求，并逐字段复算输出；重算摘要不构成源资格。

首未知边界的方向与阶段 50 的首 OPEN 前沿相同：已获证且连贯的坏见证可否定适用的全称命题，而 OPEN 只给出补证缺口。时钟不同：Storybook 驱动尝试（包括拒绝与空转）可有合格的一步代价，Python 未闭合的单次函数尾没有已获证的完成步。此处不应用驱动时钟的秩、不输出数值安全时域；已知完整退出才记录 completedClock=1，未知退出为 null。真实运行、源外环境、观察/控制许可、多调用连接及全部时钟解释仍未知或未资格化。候选前沿无执行许可，不运行探针，也不合成通用源证明。

两个历史异常点与四个历史正常点的观测由原提供者独立绑定；另两个源条件证明仅来自静态资格，非历史运行观测。逐点区分历史证据与源条件，全部当前运行仍 UNKNOWN。
