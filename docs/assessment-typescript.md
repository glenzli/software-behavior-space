# 固定 TypeScript 提供者加入单次调用评估（阶段 55）

阶段 53 已有显式的两个提供者、类型化封装及原核复验。阶段 54 的 Paint TypeScript 原始源资格回执现接入同一独立退出谓词消费者。不更改冻结阶段 50–54 的代码和证书，新的版本化入口对旧 provider 请求直接使用阶段 53 的原流程；TypeScript 增加一个固定注册分支，保持同一请求封装和返回报告格式。

    python3 -B scripts/assessment_v2.py --request experiments/assessment-typescript/requests/typed-returns.json
    python3 -B scripts/assessment_v2.py --request experiments/assessment-typescript/requests/mixed-accept.json --proof
    python3 -B scripts/assessment_v2.py --request experiments/assessment-typescript/requests/typed-returns.json --check experiments/assessment-typescript/receipts/typed-returns-proof.json

显式 provider TYPESCRIPT_SINGLE_CALL_ARCHIVE，提供者回执、源文件、AST-only 依赖和源类型前提独立固定。注册扩展 experiments/assessment-typescript/provider-v2.json 持有旧注册表摘要、TypeScript 描述和工具 pins，并在当前选定 provider 指纹中绑定扩展及新入口代码；不能由请求提供任意模块或可执行指令。原名册和原入口仍可复验历史封装。当前 TypeScript 加入而不是覆盖 Python。

## 条件域与源名册

提供者原核从固定 TypeScript 原始字节独立复验源及短路路径名册，只载入已固定哈希的语法解析器，不加载或执行应用源码、模块或方法。不由消费者第二次实现语法语义或推断覆盖。

- 当前 caller 合同为 ISOLATED_ES2022_EXACT_PRIMITIVE_STRING_OR_NULL_CALL_V1，输入类型为 EXACT_PRIMITIVE_JS_STRING_OR_NULL；只有资格化有限 primitive string 源点可成为精确结果；null 和源类型外字符串进入声明输入名册时保持 OPEN。
- 已资格化的 isSelectionTool 在十九个有限字符串输入上只有条件 Boolean RETURN，六条独立短路 source path（五个 true 路径及一个 false 路径）。同源直接 helper 的入口、结果、短路效果按原 qualification 记录，但仍是单次外层调用的一次已完成退出，不自动成为环境中的额外时钟步。该条件不声称任意活体 TypeScript 调用都无异常。
- 混合 caller 的三点仅有一个已资格化 select 返回 true；unknown-tool、null 未获证，整域名册语义覆盖不闭合。空的某个已资格化路径域仅表示该声明域没有匹配点，不是全源不可达。从语法上可定位 textInput 的若干位置，也不足以给 DOM/global 操作合格的返回或异常结果。
- 继续保留源点、case 作用域、actor、源/语义/资格引用、短路有序 journal 摘要和源 anchor 引用。不同命名 AST 角色可以指向同一字节跨度；保留其原提供者映射，不能因跨度相同合并操作。历史十九点仅在同一原资格输入域绑定；混合域 select 的结果虽同，仍是独立条件源结果，不复用为该域的历史实际观察。

所有纯退出评估复用阶段 52 的 roster 消费者和现有 monitor DSL，要求完整非空声明输入及语义名册、所有点为资格化单值出口，且禁止谓词在每点确定为假方能签发全称 SAT。已资格化坏点可反驳该条件全称要求，即使另有 OPEN；OPEN 本身不构成反例、虚构成功或耗用完成步。观察仍为 QUALIFIED_PARAMS_AND_EXIT_ONLY；不把有序操作的绑定摘要扩大为任意效果合同。

TypeScript 和 Python 时钟使用 SERIAL_FUNCTION_CALL_COMPLETION 同一个计步种类，但各自的函数、caller、参数类型、前提、源和资格范围不同，TypeScript 的局部 helper 属于该具体外层源码合同。相同名称不允许跨提供者拼接、替代或外推；驱动命令时钟仍另一个种类。实际未闭合退出不能得到 completedClock=1。跨调用、生产实际运行、全部环境、未资格化异常和域外载体均不明。

## 共用运输，不合并命题

新入口调用原生 TypeScript 单次退出适配器，其四对象报告与阶段 50/52 格式相同。封装复用阶段 53 的 native proof scope、report 绑定、装配及指纹核验，原根报告不修改。原 Storybook 和 Python provider 路由完全保留，旧证明通过 v2 复验时结果不因新注册项改变；新 TypeScript 是独立扩展注册版本，其自身的来源和依赖在 TypeScript 指纹内绑定。

实际验证结果见 experiments/assessment-typescript/REPORT.md。任何结论仍只在条件源作用域内，actualRuntime=UNKNOWN、mayPromoteLive=false、actualProbeExecuted=false；不执行生产探针、应用或原函数。
