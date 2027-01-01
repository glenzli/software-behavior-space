# 有状态串行方法的单次完成评估（阶段 59）

阶段 58 的 Wave collectRetired 固定 C++ 归档资格现通过一个新增固定 provider 接入现有评估报告与证明封装。不修改已有 Python/TypeScript/Storybook 冻结证书或把有状态方法降格成纯函数参数。当前入口兼容旧 provider 请求及完整封装原证明，新的 C++ 类型独立分派。

    python3 -B scripts/assessment_catalog.py --request experiments/assessment-method/requests/zero-clears-even-empty.json
    python3 -B scripts/assessment_catalog.py --request experiments/assessment-method/requests/mixed-accept.json --proof
    python3 -B scripts/assessment_catalog.py --request experiments/assessment-method/requests/zero-clears-even-empty.json --check experiments/assessment-method/receipts/zero-clears-even-empty-proof.json

固定 provider CPP_SINGLE_METHOD_ARCHIVE 由 experiments/assessment-method/provider.json 注册，复用阶段 53 证书和报告作用域绑定、封装及指纹核验；旧入口版本继续独立保存，不让新 provider 注册修改原来的核或收据。未注册的 Rust 语法/义务 docket 不是可消费的完整结果，不进入此分派。

## 有状态点、独立需求与限定时钟

沿用 Stage58 已复验的固定 owner、epoch、A/B 保留引用、两读者槽和至多三次 publish 的串行历史边界。源关系声明点为 (before,params)，不是纯参数；六个 collectRetired 点虽全部 params={}，却有不同 readerCount 与 retiredNonempty 前态。方法时钟 SERIAL_METHOD_COMPLETION 是这一具体串行完整方法的出口边界，不等于一条原子微步、普通函数局部调用时钟、真实时间、音频线程或重复调用。对原 fixture 的已声明有限投影，每一已资格化点的 raw typed RETURN、before/after、源有序投影 journal、位置/身份、原合格 cell lineage 和完整退出都由 Stage58 独立核验。消费者重演原 C++ 归档资格核（已存储 AST，非现行 Clang），不运行 Wave、原函数或源码，不自行推出库内部效果。

独立需求格式 sbs.assessment-method-requirement/1，目标 ALL_DECLARED_SINGLE_METHOD_COMPLETIONS，时钟 SERIAL_METHOD_COMPLETION，观察 QUALIFIED_PROJECTED_BEFORE_AFTER_OUTCOME_AND_ORDERED_EFFECTS。以现有 monitor DSL 读取 before、params、afterPrefix（此方法完整退出的资格投影）、outcome 的原类型化结果及其明确装饰字段 journal。不能读伪造的环境 choices。装饰仅为当前需求输入，原 typed outcome 不变；journal 是原来源下已资格化的有序投影，不是观察到的内部物理事件或全效果。比如读者零且 vector 已空，clear 写仍发生；前后投影相同不意味着无写。已知历史是外层 before/after/return 的 252 行、六个投影点，不能把内部原子读写当成历史观测。所有需要内部效果的见证明确保留 SOURCE_CONDITIONAL_ORDERED_PROJECTED_EFFECTS_NOT_HISTORICAL_OBSERVATION。

此独立时钟不复用阶段 52 的硬编码纯函数输入表，也不会把 before 偷放到 params。复用其有限单边界量词定理和同一三值 DSL：完整非空独立声明点及已资格化语义/分支覆盖，且每个点的合格完成均满足谓词，才可证全称 SAT。任一个当前同作用域资格化的坏完整结果足以反驳条件全称；缺失点不替代反例，其他点 OPEN 不擦除该坏结果。其他情况 UNKNOWN，源缺口和读数缺口分开。此方法不构造重复调用图，不作跨调用、运行时或全迹保证。

readerCount=3 的混合名册点在既定 fixture 内无资格，publish 的 ownership、alias/move 与嵌套操作仍未闭合。它们保留声明输入点和源缺口，不给真实后态、返回、异常、完成步或有序 journal。未获证完成的 clock=null，不套驱动尝试的 +1 或数值安全时域。候选义务不授予运行或补证权限。

## 依赖与报告

固定注册描述绑定原 Stage58 回执字节、旧 Stage38 原始源/完整归档文件（包含压缩文件实际 SHA，原核校验 raw 内容）、Stage42 Wave 历史资格、相关源核及当前工具。Stage58 自身保持未变。新方法 provider 不用纯函数观测合同或更改旧 provider 的依赖向量；通过 catalog 复验旧三类报告时与原封装逐字段相同。

保持 sbs.assessment-report/1 的四对象及 gapPlan 形态，主目标、时钟、输入域、效果装饰和权限须按此次 typedScope 解释。Stage56 的精确影响名册独立登记的是先前三个提供者九份结果，本次不是悄悄修改它的覆盖范围；新方法结果需在新的独立名册版本中显式登记，不能自动把所有已验证文件视为当前登记证明。

实际运行一律 UNKNOWN，mayPromoteLive=false，actualProbeExecuted=false；未获证物理时间、并发、库完整效果、最后 owner 析构、分配失败、域外 caller、全源异常及多调用组合。见 experiments/assessment-method/REPORT.md 的实测。
