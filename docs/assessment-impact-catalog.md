# 显式扩展当前证据名册：由九项到十五项（阶段 62）

已有 Stage56 精确字节名册仅登记 Stage53/55 三个提供者的九份评估封装。Stage59 新增六份 C++ 条件有状态单次方法评估证书。当前以独立、固定的登记扩展纳入这六份结果，保持原九份登记名册、证明和复验报告不变。**不新增评估提供者或证明入口，只扩展已公布证据的只读影响名册。**

    python3 -B scripts/assessment_impact_catalog.py --scan
    python3 -B scripts/assessment_impact_catalog.py --scan --check experiments/assessment-impact-catalog/receipts/baseline-proof.json
    python3 -B scripts/assessment_impact_catalog.py --scenario experiments/assessment-impact-catalog/requests/shared-bil-change.json

旧 Stage56 入口及原九份报告仍照常复验。扩展 experiments/assessment-impact-catalog/inventory-extension.json 绑定原名册 SHA、C++ provider 依赖指纹、原六份各自独立要求及封装字节 SHA、原 seal、原 nativeProofRef、独立 typedScope、原条件状态。显式校验新的登记身份与旧条目或路径不重复，所有共享依赖具有一致的预期 SHA。新增六份的方法时钟是 SERIAL_METHOD_COMPLETION，输入范围为已资格化 projected method cell；不将其归为函数式调用、驱动命令或可重复状态图。当前登记十五份仍不是全项目证明集合。

## 复验与影响

继续复用 Stage56 的固定路径观察、既有封装和请求身份核验、假设变更检查、以及 Stage44 元数据 DAG 规则，不重写状态或数学求解器。四个 provider 依赖向量、十五个独立需求/证明档案身份、十五个计划规则，共三十条消费边。四个提供者实际登记依赖向量合并重叠为 143 个固定文件，再加十五个请求和十五个证书档案，合计 173 个固定文件。检查当前这些确切路径，不从其他目录发现未登记证明。

- 所选 provider 完整登记依赖不变且需求/证明文件准确时，旧档案身份仍存在；未重新核验当前原核或语言执行环境。实际运行、源覆盖充分性、新版本证明或运行观察许可仍 UNKNOWN。
- provider 依赖失配，受影响的该 provider 当前记录先撤下，安排 current provider 独立资格化与当前依赖注册、原核重新发证与复验。不是数学反驳，也不是跨源传输旧证明。
- 若只有独立需求变化，不自动撤下同 provider 的其他结果；该需求需要重评，旧封装仍留作历史证明。若候选证明档案变化，需核验当前候选。
- 未登记候选的增加不会自动签发登记或源资格。Stage57 Rust docket 仅语法/补证义务而非完整调用结果；其他跨调用 glue、符号理论等也没有因为与 C++ 有关而被夹带登记。

场景入口只对完整精确字节基线叠加明确给出的假设变化。举例：固定 C++ 旧 AST 或原 header 字节改变，当前六份 C++ 资格影响；若修改三个 provider 共同依赖的 scalar BIL 核，则 Python、TypeScript、C++ 十三份都需撤下，而未消费该依赖的两个 Storybook 原身份不变。共享 monitor 会影响全部十五份。这是已登记实际消费依赖下的精确字节影响范围，非任意软件改动语义上最小需要重验的集合。

当前工具不调用任何原生资格或证明核、不编译或运行应用、不申请探针权限。DAG 仅复用内容相等的**计划规则体**，不复用语义值、覆盖或历史见证。若需跨源版本输运，须由当前独立提供者另证作用域、前态及环境、完整语义覆盖、身份和计步及当前共同见证；本阶段不建立任何这样的新结论，也不自动将来可能的重复 collect 证明和跨调用证书纳入当前登记。metadata checked=true 始终不是实际运行通过。

验收记录见 experiments/assessment-impact-catalog/REPORT.md。
