# SBS 架构与职责索引

SBS 的目标是判断软件在什么条件、操作范围和观察精度下满足独立需求，并保留未获证的边界。已有实验验证了若干共同数学结构及其受限实现；本页按职责组织这些成果，不增加数学机制或软件功能，也不把局部模型提升为整个软件的保证。

工程阅读分为三个层次，而不是按实验期次组织现行系统：

- **核心与评估工具：** 共同数学对象、独立需求、判定与证据规则由各既有 owner 持有；核心的定义仍以数学规范为准。
- **语言适配与工程入口：** 语言/项目 provider 负责来源资格及其 scope，现有统一入口只分派并调用原 owner。适配器不因此成为共同数学核。
- **历史研究与兼容档案：** 实验在各自声明范围内使用既有工具与模型，保留原始前提、来源、独立预期、受控观察和复验证据；它们不定义第二套现行核心。现有部分档案路径仍含活跃兼容工具，须按实际依赖标注（见第 4 节）。

仅有同名目录、接口或数值结果，不足以宣称模块独立。应能分别核对其语义责任及实际依赖边，在明确作用域内独立复验结果，并追溯到对应版本、来源、规则与证据。缺少这三项的边界仍是候选或条件实验。

## 1. 数学主线

[核心数学规范](sbs-core-spec.md) 是四个核心对象及其相互关系的统一定义。阅读时区分如下职责：

|核心对象|输入与数学结构|输出及资格边界|
|---|---|---|
|带类型和资格的原始行为关系|固定作用域、共同世界、细态/初态、动作、环境响应；装饰边记录有序效果、退出、身份及声明时钟。|在同一声明作用域与世界内签发合格行为上下界 $R^-_{\sigma,\omega}\subseteq R_{\sigma,\omega}\subseteq R^+_{\sigma,\omega}$ 及覆盖；作为源码行为还需独立证明来源对应。未按需求筛选，缺证留 OPEN，逐边资格不自动成为连续调用资格。|
|独立需求监视器|独立需求 $Q$ 给定量词、初始范围、目标、时域、观察与控制权限；在合格装饰词上消费监视器残余，确定性情形用部分变换 $\tau_e$。|保存该目标所需的监视残余、定义性与观察缺口；相应判定核另行判定。单次完成、有限前缀、策略、期限等不是同一结论。|
|相对于需求与上下文的商|同一有类型细载体与固定需求、允许插接上下文族 $\mathcal Q,\mathcal C$；按合法观察和该目标的后续判定定义等价。|只有所需保存性和定义性获证时，才用类代替细对象；可以直接判定细关系。没有全局最粗结构承诺，新增观察可能要求细化。|
|可组合的证书|当前作用域 $\sigma$、明确前提 $\Gamma$、定量或定性的独立陈述 $P$、实际消费的规则和依赖。|带类型判断 $\Gamma\vdash_{\sigma}P:\mathcal E$；值/上下界、见证、覆盖、策略、缺口须有相应证据。证据或核验不足仍 UNKNOWN，不等于源命题为假。|

六项工程职责是对这些既有数学对象与工具的阅读索引，不是另立六个数学对象或承诺六个已经完全独立的代码包：

|职责|已有 owner 与边界|
|---|---|
|Behavior（行为）|[标量 IR](../src/compile/ir.mjs)及规范中的带类型原始关系，有序效果/退出与前后状态依其资格表示，不含需求筛选。|
|Requirement（需求）|[独立谓词监视器](../src/feedback/monitor.py)与[需求入口](assessment-current.md)，说明要判定什么、观察什么及采用什么完成时钟。|
|Qualification（资格）|[普通四语标量资格 owner](../src/scalar_qualification/compile.mjs)、[原 Python 静态前端](../src/python_qualification/frontend.py)及[各语言覆盖](source-qualification-coverage.md)，核对源码、条件、响应和来源覆盖，明确 OPEN。|
|Assessment（评估）|[单调用名册消费者](../src/assessment/roster.py)、[普通标量评估 owner](../src/assessment/scalar_calls.py)和[原固定批评估](assessment-batch.md)，在当前有资格的行为域上按独立需求判定；取商及其他判定核只在其各自合格范围内使用。|
|Evidence（证据）|[证书端口](../src/certificate_dag/ports.py)及[原当前 owner 的签发/复验](assessment-current.md)，绑定来源、作用域、工具、覆盖与见证，保留未知。|
|Maintenance（维护）|[现有证据维护规则](assessment-maintenance.md)，明确保持同一原需求及其来源身份，变化时重验、撤回或保留未获证范围。|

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
|语言特定资格|[普通四语标量合同](assessment-scalar.md)、[Python](python-qualification.md)、[TypeScript](typescript-qualification.md)、[C++](cpp-qualification.md)、[Rust 查找义务](rust-lookup-obligations.md)|前端的语法范围、外部契约、所有权与来源证据由各自 owner 持有；语法候选不等于完整关系。|

四组语言的真实源码实例、支持语法、历史受控观察及未获证范围见[源码资格覆盖](source-qualification-coverage.md)。例如 Storybook 的精确归档类片段已经复绑既有有状态 BIL，并核验固定前态与声明的连续调用接缝；它不是任意新源码的自动 lowering。[实例及限定范围](storybook-stateful-seam.md)。Wave 的同一 owner 两步关系也只在独立的完整 frame 与正常外部响应合同下成立。[串行接缝](raii-release.md)。这些业务实例及夹具取值留在各自 provider 和档案中，不定义新的核心对象。

## 3. 评估与证据所有权

|职责|已有复用 owner|何时使用|
|---|---|---|
|共同边界、需求观察和过程残余|[call_link](../src/call_link/)、[三值监视器](../src/feedback/monitor.py)、[obligation/product.py](../src/obligation/product.py)|同一中间身份与时钟证据充分时组合；按独立需求消费已获资格的装饰效果、更新义务和历史残余。无法胶接时保留缺口，不从相同末态推断身份。|
|观察与抽象|[原商内核](../src/contracts/quotient.mjs)、[观察族核验](../src/observation_family/relation.mjs)、[取商说明](quotients.md)|确定目标所需精度，核验在对应关系和上下文中允许的消去。旧固定投影公式及压缩格数不自动通用。|
|根据目标判定|[有限区域求解及独立核验](region.md)、[时域秩](horizon-rank.md)、[需求相容性](compatibility.md)、[环境与策略](environment.md)|安全、坏见证、必要动作、共同策略等分别使用已有合适的核和证书；不合并成单一通过标志或通用求解器。|
|证书与依赖|[certificate_dag/ports.py](../src/certificate_dag/ports.py)、[依赖重绑](certificate-dag.md)|绑定当前类型、scope、有效依赖、覆盖与见证。输入发生变化时重验或撤回，不把相同数值视作相同证书。|

这些实现只在各自已验收的有限条件内复用，不承诺自动发现所有依赖、任意版本间语义对应或自动取得真实观测权限。

当前[四语普通标量评估](assessment-scalar.md)在共同 IR 和有限未过滤名册上使用同一独立需求、证据及精确复验 owner，不要求先做商。语言资格保持独立：TS/Python 各用固定解析器及安全整数域，C++/Rust 各有固定编译器与到达 i32 子表达式义务，C++ 使用 typed AST，Rust 以完整闭合语法及局部类型与绑定为依据，MIR 仅作同源编译接受旁证。证据保留原来源及宽度义务，OPEN 不成为完成。普通标量路径当前只提供有限单调用的条件静态 JSON 结果。

对应到原固定 TS/Python 单次评估，输入源和调用合同先由原 provider 签发 QUAL，其中 relation 提供合格的有限原始行为及未获证缺口，而不是应用运行轨迹；R 的每项独立 requirements 给出 Q。现有普通 batch 在合格且未过滤的 declared roster 上直接判定，无需先构造商；PROOF 绑定每项判定、来源、覆盖及见证，verify 由原 owner 独立重验。已发布的 [TypeScript 八点两需求](../experiments/assessment-batch/receipts/ts-two-report.json) 与 [Python 六点三需求](../experiments/assessment-batch/receipts/python-three-report.json) 共用该有限单次报告形态；[可选 Markdown](assessment-batch.md)只重排成功核验后的原结果，不改变四对象或资格。

另一个例子是 [Python 方向映射](python-orientation-entry.md) 的历史两版本、六个入口输入、四项独立需求实验：修改一个表项，精确映射的条件判断发生变化，而另一个需求可保持原结论；缺字段的观察仍是 UNKNOWN。它是原始关系、独立监视及证书身份相分离的条件证据，不是通用状态抽取、取商或跨版本证明迁移已经完成。各原件的语言覆盖见[当前入口与历史证据矩阵](source-qualification-coverage.md)。

## 4. 工程入口和历史证据

- [统一 CLI](../scripts/sbs_current.py)按[普通四语标量](assessment-scalar.md)或[原固定 provider](assessment-current.md)的明确合同分派，原 source owner 仍独立负责资格和复验。入口本身不是来源证明；支持语言、请求和时钟由各自合同决定，普通标量不自动继承固定 batch 的 Markdown 或证据维护。
- [独立需求批评估](assessment-batch.md)复用同事务内的合格来源和名册，逐项调用原监视器；[当前证据维护](assessment-maintenance.md)绑定原需求、源与工具，变化触发核验或撤回。这些接口不授予跨事务缓存或实际运行权限。
- [代码导航](../SKELETON.md)保留具体文件归属与各历史实验入口。[README 的研究与历史索引](../README.md)保留原冻结 README 入口，连接封存的源码范围、模型、独立验收条件、受控观察、checker、反例与 receipt。这些档案保留已核验的条件数学/静态证书和历史受控观察；后者用于校准，不替代实际应用全覆盖。

**工具依赖与历史证据。** [标量求值核](../src/compile/ir.mjs)和[三值谓词核](../src/feedback/monitor.py)不依赖应用或夹具。现有 Python [源码资格器](../src/python_qualification/frontend.py)实际加载 experiments 内固定的[旧静态 AST 模板](../experiments/compile/python/frontend.py)；[公共证据工具模块](../src/feedback/runtime.py)导入时核验旧 [theory 档案](../experiments/observation-certificates/python-vertical-slice/theory/)的 SHA256SUMS、pins.py、registry.py，并导入其中 Registry。这些是已验收 Python 方向映射固定六点单次调用所需的工具依赖（不是执行应用源码或使用历史答案），受既有证书的字节 pin 约束，不能当成可清理的实验结果。历史受控观察、独立预期和实验回执则按各自来源与范围提供证据。

对上述依赖边界，另有一条旧证及一个未合入现行代码的独立候选检查：冻结历史版本（553d38b）的 [Python return-one 原证明](../experiments/assessment-current/receipts/proof-return-one.json)得到精确原报告；本地隔离候选（候选及复验回执尚未纳入公开仓库）中的普通 Python 原版六输入、四项独立需求通过现有 qualify → assess → verify，在没有旧图工具文件的独立根中签发、再验新证明，24 个逐点需求结果与原独立预期一致（[原固定来源与需求](python-orientation-entry.md)）。这两个结果只支持各自明确版本和有限单次调用端口，不是整个 runtime owner 已独立、其他证据已迁移或真实应用运行的结论。现行仓库仍采用上段所述兼容依赖；不得把独立候选的验证结果当成已合入的实现。

现阶段先按以上职责组织数学说明和代码导航，不搬动已经被历史证明固定字节（pinned）的源 owner、工具或回执；同名或同值的实验也不因此合并证明。对于缺少别名、调用者、外部响应、生命周期及真实环境证据的工作，继续标记局部实验或 OPEN。当前真实应用的自动保证仍未获证。
