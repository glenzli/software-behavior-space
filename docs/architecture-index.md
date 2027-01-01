# SBS 架构与职责索引

SBS 的目标是判断软件在什么条件、操作范围和观察精度下满足独立需求，并保留未获证的边界。已有实验验证了若干共同数学结构及其受限实现；本页按职责组织这些成果，不增加数学机制或软件功能，也不把局部模型提升为整个软件的保证。

## 1. 数学主线

[核心数学规范](sbs-core-spec.md) 是四个核心对象及其相互关系的统一定义。阅读时区分如下职责：

|对象|回答什么|边界|
|---|---|---|
|带类型和资格的原始行为关系|程序从什么前态、在什么动作及环境响应下产生什么后态、有序效果和退出？|未按需求过滤；来源、身份、时钟、覆盖与 OPEN 分开。|
|独立需求监视器|这段行为是否满足声明的约束？|需求独立于实现；单次完成、有限前缀、策略、期限等不能互换。|
|相对于需求与上下文的商|哪些差异在当前观察和允许后续下可以忽略？|没有全局最粗结构的承诺，新增观察可能要求细化。|
|可组合的证书|结论由哪些当前有效的前提、规则和见证支持？|上下界、覆盖、值、见证和策略须分别有证据。|

组合、投影、细化、迁移和撤回采用[规范第二部分的既有规则](sbs-core-spec.md#二连接四对象的基本规则)，不是五套新增算法。各规则在其已核验的作用域内使用；没有基础来源资格的结论保持未知。

现有工程的阅读次序如下，箭头只表示依赖方向，不表示所有环节已对任意软件自动连通。也可以直接在已资格化的细关系上判定；取商不是强制步骤：

```text
源码与版本 → 语言资格 → 原始行为关系
                              │
独立需求 → 监视器 ────────────┤
                    合格身份与时钟连接、相对观察及取商
                              ↓
                     按目标选择已有判定核
                              ↓
                     独立复验 → 类型化证书
                              ↕
                     证据维护、缺口与撤回
```

## 2. 语言前端和行为表示

源码资格与行为模型是两层责任。前端需要签发受支持语法、声明范围、独立响应覆盖和环境前提；数学内核只消费有资格的关系。并不要求所有语言使用同样的 AST 或同样的原始 IR。

|职责|已有实现及阅读材料|当前界限|
|---|---|---|
|标量值、约束及同步更新|[compile/ir.mjs](../src/compile/ir.mjs)、[约束编译](compilation.md)|支持已声明类型及有限结构；空持久状态投影不代表应用无副作用。|
|有序状态变化、回调与异常|[retry/ir.mjs](../src/retry/ir.mjs)、[恢复约束](retry.md)|复用既有值类型，保留失败前的写入、外部响应及退出；OPEN 不产生完整后态。|
|带来源的局部关系|[qualified_cut/compile.mjs](../src/qualified_cut/compile.mjs)、[资格化切面](qualified-cut.md)|独立核对局部 guard、读写、响应与源锚；局部行不证明整个调用或后续。|
|语言特定资格|[Python](python-qualification.md)、[TypeScript](typescript-qualification.md)、[C++](cpp-qualification.md)、[Rust 查找义务](rust-lookup-obligations.md)|前端的语法范围、外部契约、所有权与来源证据由各自 owner 持有；语法候选不等于完整关系。|

四组语言的真实源码实例、支持语法、历史受控观察及未获证范围见[源码资格覆盖](source-qualification-coverage.md)。例如 Storybook 的精确归档类片段已经复绑既有有状态 BIL，并核验固定前态与声明的连续调用接缝；它不是任意新源码的自动 lowering。[实例及限定范围](storybook-stateful-seam.md)。Wave 的同一 owner 两步关系也只在独立的完整 frame 与正常外部响应合同下成立。[串行接缝](raii-release.md)。这些业务实例及夹具取值留在各自 provider 和档案中，不定义新的核心对象。

## 3. 评估与证据所有权

|职责|已有复用 owner|何时使用|
|---|---|---|
|共同边界、需求观察和过程残余|[call_link](../src/call_link/)、[三值监视器](../src/feedback/monitor.py)、[obligation/product.py](../src/obligation/product.py)|同一中间身份与时钟证据充分时组合；按独立需求消费已获资格的装饰效果、更新义务和历史残余。无法胶接时保留缺口，不从相同末态推断身份。|
|观察与抽象|[原商内核](../src/contracts/quotient.mjs)、[观察族核验](../src/observation_family/relation.mjs)、[取商说明](quotients.md)|确定目标所需精度，核验在对应关系和上下文中允许的消去。旧固定投影公式及压缩格数不自动通用。|
|根据目标判定|[有限区域求解及独立核验](region.md)、[时域秩](horizon-rank.md)、[需求相容性](compatibility.md)、[环境与策略](environment.md)|安全、坏见证、必要动作、共同策略等分别使用已有合适的核和证书；不合并成单一通过标志或通用求解器。|
|证书与依赖|[certificate_dag/ports.py](../src/certificate_dag/ports.py)、[依赖重绑](certificate-dag.md)|绑定当前类型、scope、有效依赖、覆盖与见证。输入发生变化时重验或撤回，不把相同数值视作相同证书。|

这些实现只在各自已验收的有限条件内复用，不承诺自动发现所有依赖、任意版本间语义对应或自动取得真实观测权限。

一个直观例子是 [Python 方向映射](python-orientation-entry.md)：相同六个入口输入、两版源码分别独立资格、四项独立需求。修改一个表项，精确映射的条件判断发生变化，而另一个需求可保持原结论；缺字段的观察仍是 UNKNOWN。这里原始关系、监视与证书身份不是同一对象。

## 4. 工程入口和历史证据

- [当前统一入口](assessment-current.md)以 scripts/sbs_current.py 及固定 provider 名册分派，原 source owner 仍独立负责资格和复验。入口本身不是来源证明；支持哪些语言、请求和时钟由登记范围决定。
- [独立需求批评估](assessment-batch.md)复用同事务内的合格来源和名册，逐项调用原监视器；[当前证据维护](assessment-maintenance.md)绑定原需求、源与工具，变化触发核验或撤回。这些接口不授予跨事务缓存或实际运行权限。
- [代码导航](../SKELETON.md)保留具体文件归属与各历史实验入口。[实验入口和报告](../README.md)连接封存的源码范围、模型、独立验收条件、受控观察、checker、反例与 receipt。这些档案保留已核验的条件数学/静态证书和历史受控观察；后者用于校准，不替代实际应用全覆盖。

**工具依赖与历史证据。** [标量求值核](../src/compile/ir.mjs)和[三值谓词核](../src/feedback/monitor.py)不依赖应用或夹具。现有 Python [源码资格器](../src/python_qualification/frontend.py)实际加载 experiments 内固定的[旧静态 AST 模板](../experiments/compile/python/frontend.py)；[公共证据工具模块](../src/feedback/runtime.py)导入时核验旧 [theory 档案](../experiments/observation-certificates/python-vertical-slice/theory/)的 SHA256SUMS、pins.py、registry.py，并导入其中 Registry。这些是已验收 Python 方向映射固定六点单次调用所需的工具依赖（不是执行应用源码或使用历史答案），受既有证书的字节 pin 约束，不能当成可清理的实验结果。历史受控观察、独立预期和实验回执则按各自来源与范围提供证据。

现阶段先按以上职责组织数学说明和代码导航，不搬动已经被历史证明固定字节（pinned）的源 owner、工具或回执；同名或同值的实验也不因此合并证明。对于缺少别名、调用者、外部响应、生命周期及真实环境证据的工作，继续标记局部实验或 OPEN。当前真实应用的自动保证仍未获证。
