# 统一评估入口：显式选择资格范围与原生证明（阶段 53）

阶段 50 的驱动命令评估与阶段 52 的已资格化单次退出评估使用同一报告结构，但不是同一命题。现在从一个入口显式选择其中一个提供者，保持原核、原生证明、报告内容和各自的来源资格。没有合并不同的时钟、动作、量词或推理核。

    python3 -B scripts/assessment.py --request experiments/assessment-entry/requests/storybook-policy.json
    python3 -B scripts/assessment.py --request experiments/assessment-entry/requests/python-typed-exits.json --proof
    python3 -B scripts/assessment.py --request experiments/assessment-entry/requests/python-typed-exits.json --check experiments/assessment-entry/receipts/python-typed-exits-proof.json

## 固定的提供者名册

请求格式为 sbs.assessment-entry/1，显式 provider，加一个完全独立的 nativeRequest。注册表 experiments/assessment-entry/providers.json 是固定有版本的来源名册，由当前入口核对完整字节 SHA-256。元数据不是可执行路径；代码只给两个固定已审查的提供者绑定原有函数，调用者不能指定模块、命令或验证器，也不会按名称猜测或自动切换目标。

| provider | 允许目标 | 时钟 | 观察 |
|---|---|---|---|
| STORYBOOK_COMMAND_ARCHIVE | NONBLOCKING_POLICY / UNRESTRICTED_PREFIX_SAFETY | DECLARED_DRIVER_COMMAND_INCLUDING_IDLE_OR_REJECTION | FULL_DECLARED_PRODUCT_STATE_ONLY |
| PYTHON_SINGLE_CALL_ARCHIVE | ALL_DECLARED_SINGLE_INVOCATION_COMPLETIONS | SERIAL_FUNCTION_CALL_COMPLETION | QUALIFIED_PARAMS_AND_EXIT_ONLY |

前者的原始源账本及阶段仍由阶段 50 原核验证；后者的原始 Python 静态资格与条件单次输入域仍由阶段 51/52 原核验证。此处只复核提供者在当前名册内、原请求类型、时钟、量词、观察和原始回执身份匹配，再交付原核核验独立需求。真实输入域、守卫、效果、OPEN、控制权限或语义覆盖不由入口另行推断。拒绝未经注册类型的请求不能当成已反驳原命题。

## 作用域与证据身份

typedScope 绑定所选提供者、范围类型、目标、时钟、观察、源请求摘要、独立需求摘要、原请求摘要、注册源回执及条件权威。dependencyFingerprint 绑定该提供者描述摘要、注册源回执、原核工具与输入结构摘要、当前所有选中提供者的依赖文件，以及此入口与注册表字节散列。检查前后重绑同一份依赖清单。

同一提供者两个不同独立请求可有相同依赖指纹，但原请求、需求、范围或当前见证仍分别绑定；这只是**依赖身份相同**，不是命题相同、证明可复用或免验。不同提供者即便共享一部分底层工具，范围和源证据身份不同，指纹也不同。修改任何选定的归档源、回执或工具字节，会令注册的旧证据失配；需经明确新版本准入和当前证明，不能重算候选散列绕过。未读的其他提供者源码不用于当前结果。整个注册表的变更也须显式批准新版本，保留旧版本是可回放的条件之一。未来 TypeScript 等其他来源需要独立评审并固定注册，不存在从外部任意动态加载。

新封装的 sbs.assessment-entry-proof/1 持有准确的 nativeProof、其结构摘要，以及原核 nativeReport（报告自身为阶段 50/52 的 sbs.assessment-report/1）。输出 sbs.assessment-entry-report/1 的 report 字段就是未修改的原报告；调用者按 typedScope 选择其解释，而不是把所有 SAT 都解释成同种保障。原报告的所有字段仍由原核持有。

校验封装时先验证当前依赖与候选范围、原请求、seal 和原证明摘要，再由静态选定原核重演自己的证明；最后逐字段比较完整封装。跨提供者 graft、修改目标/时钟/原报告后仅重算 seal 均不构成证据。整个流程保持 actualRuntime=UNKNOWN、mayPromoteLive=false、actualProbeExecuted=false；不执行应用或新探针，不提供额外跨调用或长时域证明。

实验记录和负控见 experiments/assessment-entry/REPORT.md。
