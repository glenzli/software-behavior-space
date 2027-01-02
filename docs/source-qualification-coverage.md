# 四组语言的源码资格覆盖

本页以已验收的现行入口及归档实验为依据，区分源码处理能力、数学关系及实际观察。不同语言的语法与作用边界不同；共用的是有类型的状态、动作、响应、效果、控制边界与证据接口，而不是一个通用的语言解析器。

| 证据 | 含义 |
|---|---|
| **源码与语法** | 独立核对源字节、受支持 AST 结构、绑定、声明位置及语句次序；有 AST 本身不代表语义已获证。 |
| **条件关系** | 在指定入口、输入域、环境、投影及响应合同内，可核对的前后态、结果和有序效果。未知响应保留 OPEN。 |
| **历史受控观察** | 已在指定隔离原件或夹具取得的记录，可校准关系，但不排除未观测行为。 |
| **连续调用资格** | 还需明确共同 owner/生命周期、完整中间状态及 frame、独立调用者和环境响应合同、时钟与新调用身份。相同值不能代替这些条件。 |

以下各实验的真实生产运行或整个应用范围仍未获证；数量只描述**各自固定作用域**，不是语言覆盖百分比、真实行为概率或软件可靠率。

## 从现有入口到评估报告

### 当前四语普通标量入口

[普通有限标量合同](assessment-scalar.md)通过同一 `scripts/sbs_current.py scalar qualify / assess / verify` 路径，使 TypeScript、Python、C++、Rust 共享有限标量 IR、独立需求判定和证书复验。共同范围为一个孤立的普通函数、1–4 个带名字的精确整数/布尔参数、1–64 个不同的有限声明输入点、受支持的加减、比较、布尔短路、条件及不可变局部绑定和明确退出。源码及工具资格仍分别取得：

|来源|独立资格边界|
|---|---|
|TypeScript / Python|普通 `.ts` / `.py`，分别为精确 primitive Number/boolean 与 builtin int/bool，整数限共同安全域；使用各自固定解析器。|
|[C++](assessment-cpp-scalar.md)|普通 `.cpp`，固定 C++20 目标及 typed Clang AST；canonical 32 位有符号 int/bool。|
|[Rust](assessment-rust-scalar.md)|普通 `.rs`，闭合 Rust 2024 i32/bool 源语法与局部类型绑定、固定 stable rustc 同源编译接受；MIR 是旁证，不是逐源码节点 typed AST。|

C++、Rust 额外核到达的整数子表达式是否在 i32 范围，证据保留在原资格与证明中，不把越界变成回绕、异常或实际拒绝。评估只能消费当前独立重建并核对的资格；声明点、来源、观察或工具的缺口按原规则保留 OPEN / UNKNOWN，实际运行始终 UNKNOWN。新标量报告为 JSON，不自动继承下节原固定入口的 Markdown 或证据维护。尚不支持独立普通 `.js` / C 源码入口，也不提供任意语言、整个应用或跨调用的资格。

### 原固定 provider 与历史证据

[四个核心对象](sbs-core-spec.md)的定义不绑定单一语言，[架构职责](architecture-index.md)则依现有 owner 映射；下表只列实际已验收的有限来源、独立需求与评估原件。原固定 provider 按 [当前统一入口](assessment-current.md)选择，不以历史实验代替本次源码资格，也不与上节普通标量合同混用。

|语言与范围|源码对应及抽象行为|独立约束/有限评估证据|报告与当前入口边界|
|---|---|---|---|
|TypeScript（当前固定 Paint 入口）|精确 primitive string/null 合同；[原八字符串资格](../experiments/assessment-active/receipts/qualification-eight.json)均为合格单次 RETURN，有序短路效果。|[原两需求批报告](../experiments/assessment-batch/receipts/ts-two-report.json)：SAT（8 PASS）、UNSAT（7 PASS、1 BAD）。|当前 raw 单次/同事务批评估 JSON；共用 [Markdown 批报告视图](assessment-batch.md)。不据此确认任意 TS/独立 JS 原始前端。|
|Python（当前固定 Shadow 整数表）|精确 builtin int、固定方向映射；[原六点资格](../experiments/assessment-current/receipts/qualification-orientation-six.json)为 3 RETURN、3 RAISE、0 源 OPEN。|[原三需求批报告](../experiments/assessment-batch/receipts/python-three-report.json)：SAT（6 PASS）、UNSAT（3 PASS、3 BAD）、UNKNOWN（3 PASS、3 观察缺口）。|同一当前 raw/batch JSON 与可选 Markdown；[两固定版本的四需求及入口纤维](python-orientation-entry.md)另属归档实验，不是公共报告的同一证明。|
|Rust（固定归档）|[局部来源资格](qualified-cut.md)的八个 CAS 微步格，不是整函数；lookup 仍有独立 OPEN 义务。|[归档条件调度证书](../experiments/shadow-cas-joint/archive/PROOF.json)在固定六条声明词上判定七项独立需求；4 SAT、3 UNSAT；坏成员是条件模型反例，不是实际反例或新增运行记录。|只读原证与各自归档范围；该证据不是任意 Rust 原件入口，现行普通有限标量合同见上节；尚无该合同的 Markdown 视图。|
|C（固定归档的跨语言入口）|固定 Rust/C typed tuple、payload 位置和共同中间态，并非一般 C 源码转换。|[原跨语言报告](../experiments/call-link/REPORT.md)的 210 组受控对照（420 个旧结果）及[兼容性证书](../experiments/call-link/receipts/proof.json)，实际 FFI 传输未获证。|读取原归档资料；未确认独立当前 C raw 评估/Markdown 入口。|
|C++（当前有限 Wave 成对入口）|固定 retained-owner/epoch/frame 与正常响应合同：504 声明点，352 条有条件完整 reset→collect，152 条未 offer 且底层尝试仍 OPEN。|[原 admitted-pair 证书中的报告](../experiments/assessment-wave-pair/receipts/g1-admitted-proof.json)：144 选中、360 未选；72 PASS、72 OUTSIDE_ENTERED_DOMAIN，SAT 仅该非空 admitted 目标。|[当前有限成对 CLI](assessment-wave-pair.md)的 JSON，不是普通单次 batch 的 Markdown。任意源码、生产调用者与额外接续仍未获证。|

原固定 TS/Python provider 共用 batch 的 [同一报告形态和可选阅读层](assessment-batch.md)：默认 canonical JSON 不改；Markdown 仅在本次原 owner 独立 verify 成功后重排已验收字段，不扩大语义、资格或任何语言范围。该纯展示层不是又一次源码验证。上述各结论不合并为一个软件质量分数或跨语言覆盖率；观察 UNKNOWN 不等于源 OPEN，未 offer 不等于实际完成。所有实例的实际运行仍未知。

## TypeScript / JavaScript

**已核验语法。** Paint 的原始 TypeScript 字符串分类入口支持一个原始字符串参数、严格相等、左至右短路 OR、同源直接纯 helper、固定语法类型域。独立生成短路路径 roster 和有序 journal；合格外层边界为 typed RETURN。[原始源码资格](typescript-qualification.md)；[归档回执](../experiments/typescript-qualification/receipts/proof.json)。Paint 旧历史提供 19 个隔离外层布尔结果，不是内层 journal 的实际时序观察。[同一调用内 helper 切点](assessment-current-continuation.md)仅核验到原外层 RETURN，不能转用为第二次调用的资格。

**有状态实例。** Storybook 的 ProjectHistory 有确切旧 AST、已生成的有状态 BIL 和独立 AST 指纹证据。第 98 期对整个类的 1,276 字节归档片段重新核对语法角色，重绑定此前已生成的 BIL，并在四条目、单 owner、受控同步 clone 的范围内核验 40 个状态/方法/环境槽（34 完成，6 OPEN）、七条连续调用词。同一生命周期、完整状态和 pending、异常后的捕获及继续合同须明确成立。四个旧初始化观察与六个旧调用 frame 用于校准，不是新实际证据。[有状态接缝](storybook-stateful-seam.md)；[复验回执](../experiments/storybook-stateful-seam/receipt.json)；[旧受控记录](../experiments/retry/storybook/evidence.json)。这是精确的既有 BIL 重绑定，不是任意新版源码的自动 lowering。

**异步实例。** Storybook 的集合登记、回调、等待与清理已有局部受控模型。[作用域与分支覆盖](closure.md)。在第 91 期选定作用域的 144 个条件赋值中，首次观察有 141 个已 settled、3 个仍 pending（不是 141 个实际完成记录；独立 Promise 完成时钟未获证）。后者首次观察已有资格，但原 Promise 的终结仍 OPEN；不同重置夹具的 fulfill/reject 记录不能补成同一 Promise 的后续。[阶段回执](../experiments/storybook-observation-phase/check.json)。

**未获证范围。** 任意对象与闭包、动态接收者、逃逸别名、getter/代理、重绑定、一般回调、异步调度及重入、任意应用模块及外部效果。已执行过 TypeScript 转译的 JavaScript，不等于已核验独立的任意 JavaScript 源前端。

## Python

**已核验语法。** Shadow RAW 的方向转换接受标准 builtin int、局部整数字面量表、成员条件以及固定 ValueError 构造，明确区分 typed RETURN 和 RAISE。原始源码资格的八个条件点有六个对应旧受控原件结果。[原始 Python 资格](python-qualification.md)；[归档回执](../experiments/python-qualification/receipts/proof.json)。第 96 期在两个独立的固定源码版本上分别核验六个输入、四项需求，源关系的完整性与需求读取不到字段的 UNKNOWN 分开。[版本及需求回执](../experiments/python-orientation-entry/receipt.json)。

**有状态实例。** 旧 infer-runtime OCR/Embedding 切片已有另一套有限 AST 前端、独立 AST/IR lockstep 检查及有序解释器。支持明确声明的全局 owner、局部/全局赋值、定型值、is None、纯布尔短路、return、raise、import、已资格化的非抑制嵌套 with 和逆序退出；外部能力来自独立脚本合同，而非猜测真实第三方行为。原 OCR 五状态×十二动作有 60 个受控交叉核验行；扩展菜单五状态×十六动作有 64 个受控行与 16 个 OPEN。原 Embedding 七状态×二十一动作有 147 个受控行。异常后的后续只在声明的捕获和共享 owner 合同内解释。[源资格与受控覆盖报告](../experiments/observation-certificates/python-vertical-slice/py/REPORT.md)；[完整归档](../experiments/observation-certificates/python-vertical-slice/py/adapter-results.json)；[能力声明](../experiments/observation-certificates/python-vertical-slice/py/manifests.json)。这些是独立旧入口的证据，不是当前整数表 provider 的能力。

**独立观察切点。** PagedContext 的两条旧原件交叉核对记录区分保留引用角色和 live owner，可认证选定切点的观察差异；没有整个调用完成时钟、物理指针或未来持续行为资格。[证据边界](../experiments/python-retained-cut/REPORT.md)；[固定证书](../experiments/python-retained-cut/archive/PROOF.json)。

**未获证范围。** 真实模型构造、任意动态属性/调用、自定义真值与描述符、monkeypatch、任意外部 context-manager 语义、别名及并发、一般 try/finally/async、真实模块初始化和调用者闭包。未确认的 scope exit 不产生完整后态或可直接接续的入口。

## Rust

**已核验语法与局部关系。** 旧受限整数表达式、源常量绑定以及固定字段解码/尺寸判断已有源码对应及受控证据。[四组语言的旧标量资格](compilation.md)；[跨语言尺寸证据](../experiments/call-link/REPORT.md)。Shadow 预览任务的 claim/cancel 有三处固定 syn AST 对应的强 CAS 切面，八个条件作用域格；它们分别记录局部 RMW、失败读取、控制前驱和原子微步时钟，不是整个函数或服务完成。[局部切面规则](qualified-cut.md)；[归档回执](../experiments/qualified-cut/receipts/proof.json)。

**有状态实例和历史观察。** 上述原子切面保留单一声明对象、代次与 actor 角色。旧受控实验的 189 个序列、774 次调用是历史观察边界。第 90 期六条双 actor 调度词是同一声明对象及局部响应合同内的条件数学关系，非新实际调度或一般并发保证。[固定调度证书](../experiments/shadow-cas-joint/archive/PROOF.json)。

**保留语法但无语义资格。** Shadow Rust lookup 已核对 22 个结构槽与 26 项独立补证义务，其中 21 项仍 OPEN；新关系、完成时钟和后态未获证。从名称、元组结构或结构锁不能推出 DefId、真实对象/分配代次、clone/Drop 和实际取消尾部效果。[lookup 资格缺口](rust-lookup-obligations.md)；[归档回执](../experiments/rust-lookup-obligations/receipts/proof.json)。已有 Storybook 保存版本比较与矩形编辑、Wave 发布版本检查的精确跨语言旧源片段及局部数值/版本分析，仍不能代替这些语言及外部响应证明。[旧源与作用域档案](../experiments/observation-certificates/versioned-numeric-recovery/REPORT.md)。

**未获证范围。** 通用原始 Rust 有状态前端、宏展开及泛型/trait 实例、一般借用与移转、对象生命周期、Option/Result/迭代与闭包的任意外部响应、锁/Arc clone/Drop、动态分派、取消尾部及真实调度。尤其不能由局部 CAS 资格推出 token lookup 到整个任务处理的实际接缝。

## C / C++

**已核验语法与历史观察。** Shadow 保存请求和清除的旧真实类字段变化，在八个初态的同一对象各执行五步，共 40 个旧观察与局部关系相符；timer 的单独一次回调观察不是一般调度保证。[旧报告](../experiments/compile/report.md)；[同实例受控记录](../experiments/compile/continuation/evidence.json)。Wave collectRetired 的归档物理 Clang typed AST 核对直接成员 receiver、类型、SeqCst load、guard、clear、empty 和 return；在固定声明域六格、252 个旧方法观察上重接局部关系。[C++ 源资格](cpp-qualification.md)；[归档回执](../experiments/cpp-qualification/receipts/proof.json)。

**有状态实例。** RAII reset→collect 只有在明确 retained-owner、活跃槽、正常标准库响应、全 frame 与同 owner/epoch 条件下才组合。504 个声明 state/slot 中 352 个条件完整连接、152 个未 offer（对应整体语义仍 OPEN）。旧历史分别校准局部边界，不构成新实际连续调用记录。[RAII 接缝](raii-release.md)；[归档证书](../experiments/raii-release/receipts/proof.json)。有序 primitive/SSA 进一步由上述受限资格派生符号关系，不扩大已有来源范围。[派生规则](wave-primitive-effect.md)；[复验回执](../experiments/wave-primitive-effect/receipts/proof.json)。

**合成语法实验。** 两个独立最小合成 C++ TU 实际取得 typed Clang AST，再机械降到有限 statement grammar；缓存读数再清除与先清除再读数给出不同返回，即使末态相同。两份来源仅为合成 fixture，条件 primitive/frame 合同独立声明，非实际业务 caller/运行资格。[合成语法规则](clang-statement-fixture.md)；[syntax 回执](../experiments/clang-statement/receipts/syntax-proof.json)；[effect 回执](../experiments/clang-statement/receipts/effect-proof.json)。

C 的既有正例是 Paint 固定 Rust/C 入口的尺寸和 payload 关联：210 个旧受控输入对照，420 个旧结果。关联完整 tuple 与字节位置，不只比较面积；实际 FFI 传输及外部效果未获证，并非通用 C 前端。[跨调用证据](../experiments/call-link/REPORT.md)；[归档证书](../experiments/call-link/receipts/proof.json)。

**未获证范围。** 任意 C/C++ 当前源资格、一般宏和预处理、复杂 CFG、别名/裸指针及所有权、外部库语义、最后所有者和 custom deleter、真实 caller typed AST、Qt callback 与多线程、异常/cleanup、任意发布与跨调用闭包、ABI/FFI 的完整实现。合成 AST 及固定 retained-owner 关系均不能提供这些自动保证。

---

共同准则见 [源码资格到局部行为切片](qualified-cut.md) 与 [SBS 核心数学规范](sbs-core-spec.md)。在声明域内完整覆盖的条件关系、历史受控原件观察、模型上的多步保障分别签发；缺少证据的后续保持 OPEN，不以同值、未见异常、旧样本数量或语法槽数量补足。
