# 软件行为空间 · Software Behavior Space（SBS）

当软件变化时，哪些用户承诺仍然成立？在给定初始条件、操作范围、环境和观察精度下，能够给出的保障有多强，又有多少尚不能判断？

SBS 将软件实现表示为带有来源与资格的行为关系，把需求作为独立约束，在与问题相称的抽象层上进行数学判定，并为结论保留可复查的证据。目标是让软件的行为及其保障能够被评估，不是把测试数目当作保证，也不是一开始就要求精确建模整个软件。

## 1. 数学结构

[核心数学规范](docs/sbs-core-spec.md) 是项目关于行为、需求、抽象与证书的统一定义。四个对象构成主线：

|对象|职责|
|---|---|
|带类型和资格的原始行为关系|描述前态、动作、环境响应、有序效果、退出和后态；绑定作用域、资源身份和声明时钟。不根据需求预先筛选行为。|
|独立需求监视器|给定要满足的约束、量词、初始范围、观察与控制权限、计步单位，消费合格的装饰行为词。需求与实现相分离。|
|相对于需求与上下文的商|在所需保存性获证时，将对当前问题没有区别的细行为用同一抽象对象表示；观察或上下文变化时可能需要细化。|
|可组合的证书|绑定结论、前提、来源、覆盖、实际消费的依赖和见证，记录哪些保障获证、哪些仍有缺口。|

在固定作用域与共同世界中，原始关系上的合格下界、上界满足

$$
R^-_{\sigma,\omega}\subseteq R_{\sigma,\omega}\subseteq R^+_{\sigma,\omega}.
$$

这给出相对于声明模型的下、上界，而不是自动证明模型等于真实运行。源码对应、相关迹覆盖、观察与控制资格是独立的证明条件。若上界已覆盖全部相关行为，且上界中全部相关行为均满足目标，则可证明相应的全称约束；若有连贯、合格的下界反例，则可以证伪对应的需求。用更粗的模型看到的可疑行为未必是实际反例。

SBS 不要求所有需求共用同一精度。对固定问题，有保真资格的抽象可以缩小需要判定的空间；没有这种资格时保留细结构或报告缺口。逐边资格不能自动推出连续调用、任意长度历史或真实环境下的保证。

[系统设计](docs/system.md) · [行为中间层与约束编译](docs/compilation.md) · [取商与观察](docs/quotients.md) · [证书接口及依赖](docs/certificate-dag.md)

## 2. 约束与可给出的保障

需求可以在实现之前提出，也可以用来检查已有实现。需求不从程序自身的输出反推，而是独立规定允许的行为、结果和条件。不同问题需要不同的判定及证据：

- **定性判断：** 在合格作用域内满足要求，或有可复查的合格反例。
- **定量保障：** 在明确的操作时钟、初始范围与环境条件下，判定有限前缀、边界或保障范围；它们不能由若干次通过的测试外推。
- **精度与缺口：** 哪些观察可以消去、哪些信息必须保留，哪些结论还需要细化模型或补充来源证据。

具体判定依赖问题和已核验的关系，不以单一分数替代不同保障。证书的组合、投影、细化、迁移与撤回遵循[规范中的既有条件](docs/sbs-core-spec.md#二连接四对象的基本规则)。

对于当前普通全称单调用评估：

|结果|含义|
|---|---|
|SAT|在非空声明域内，来源覆盖闭合，全部相关点均获证满足本项需求。|
|UNSAT|存在当前作用域内已获资格的坏见证；同一需求的其余未知点仍被保留。|
|UNKNOWN|尚无足够证据判为 SAT 或 UNSAT，例如来源不闭合或观察字段不足。|

来源 OPEN 与已获资格完成后的观察缺口不同。前者没有获证的完成时钟、返回值或完成见证；后者有条件完成，但当前需求读取的必要值不足。两者都不能用成功、空行为、实际拒绝或运行故障代替。

## 3. 工程结构与验证流程

工程按六项职责组织：Behavior（行为）、Requirement（需求）、Qualification（资格）、Assessment（评估）、Evidence（证据）和 Maintenance（维护）。它们对应上述数学对象与工具职责，而不是六套重复的模型或六个已经完全独立的代码包。详见[架构和 owner 索引](docs/architecture-index.md)。

```text
源码、版本、调用范围 ──→ 语言资格 ──→ 合格的有类型行为关系
独立需求、观察与时钟 ──→ 需求监视器 ────────────┤
                                 合格时取商或直接判定细关系
                                               ↓
                                     独立判定与证据签发
                                               ↓
                                     证书、复验及报告
                                               ↕
                                    依赖维护、缺口与撤回
```

当前普通有限标量路径已有实际复用实现：

- [共同语义核](src/compile/ir.mjs)负责标量类型、表达式与值；[来源到有限关系的共同 owner](src/scalar_qualification/compile.mjs)依据各语言已获资格的结构生成有限输入点名册、有序语句级记录及退出。
- [独立监视器](src/feedback/monitor.py)及[有限名册消费者](src/assessment/roster.py)对同一个未按需求过滤的关系逐项判定。不需要先取商，也不要求所有问题使用同一个求解器。
- [当前标量评估 owner](src/assessment/scalar_calls.py)负责原来源资格的独立重建、逐需求判定、证书身份和精确复验；[统一 CLI](scripts/sbs_current.py)负责明确路由，不是来源资格的证明权威。

现有固定接口还有各自适用的资格、抽象、评估及维护工具；按其证书范围使用。[当前证据维护](docs/assessment-maintenance.md)不承诺自动适用于所有来源。历史档案中的部分工具仍是现行兼容依赖，受既有证明字节绑定；不能把所有 experiments 内文件都视为已经脱离工程的历史输出。

## 4. 当前可用范围与证据边界

[普通标量评估](docs/assessment-scalar.md) 已使用同一有限 IR、独立需求和证书复验流程处理四种语言来源，但各语言的原始语义和来源资格不同。

|来源|当前有限资格|
|---|---|
|TypeScript / JavaScript|普通 `.ts` 函数，精确 JavaScript primitive Number（安全整数）/boolean，固定 TypeScript 解析器；未建立任意独立 `.js` 文件的当前原始入口。|
|Python|普通 `.py` 函数，精确 builtin int/bool 及共同安全整数域，固定 CPython AST 配置。|
|[C++](docs/assessment-cpp-scalar.md)|普通 `.cpp` 函数，固定 C++20 目标及 Clang typed AST，canonical 32 位有符号 int/bool，独立核每个到达的整数中间值。|
|[Rust](docs/assessment-rust-scalar.md)|普通 `.rs` 函数，封闭的 Rust 2024 i32/bool 语法及局部类型和绑定，另有固定 stable rustc 的同源编译接受及 MIR 旁证；MIR 不是逐源码节点的 typed AST。|

共同范围是一个孤立函数、1–4 个确切标量参数、1–64 个不同的有限声明输入点，以及受支持的加减、比较、布尔短路、条件与不可变局部绑定、明确退出。具体语法、工具身份以及输入域和前提见各资格合同。语言特定的位宽及编译证据继续保留在各自记录中。C++、Rust 的声明点或实际到达的整数中间值超出 i32 时为 OPEN，不截断，也不假定回绕或实际异常。

[普通 TS/Python 样例](test/fixtures/scalar_ordinary_cases.json)、[C++](test/fixtures/scalar_cpp_i32_cases.json) 和 [Rust](test/fixtures/scalar_rust_i32_cases.json) 保留各自有限输入、独立预期和负向边界。这些是有范围的模型和来源资格证据，不是现实运行次数或全软件覆盖率。当前普通 scalar 通路不导入或执行应用、不链接或运行被检查函数；C++/Rust 只调用已固定的编译器进行静态来源资格检查，并在各自合同中保留必要证据。

尚未获得通用语言转换、任意类型和可变状态、真实应用调用者、外部服务、跨调用行为或生产运行的全面资格。当前普通评估的 `actualRuntime` 始终为 `UNKNOWN`。不同 provider、研究中更宽的声明模型及真实受控观察各有独立作用域，不能作为这里的全局保证。

## 5. 使用导航

**普通有限函数：** 先阅读[标量请求、工具和需求格式](docs/assessment-scalar.md)，给出明确工作区、源码路径及 SHA-256、入口和调用者有限输入，并单独准备 1–8 项独立需求。使用同一入口的三个步骤：

```sh
python3 -B scripts/sbs_current.py scalar qualify --workspace WORKSPACE --source-request Q.json > qualification.json
python3 -B scripts/sbs_current.py scalar assess --workspace WORKSPACE --request REQUEST.json --qualification qualification.json --proof > proof.json
python3 -B scripts/sbs_current.py scalar verify --workspace WORKSPACE --request REQUEST.json --qualification qualification.json --proof proof.json
```

TypeScript 每步另指定已固定的 `--typescript-parser`；C++、Rust 每步使用各自已固定的 `--source-compiler`。参数和环境要求见对应合同。没有适当工具时不跨工具回退。默认返回 JSON；证明包含原资格、未过滤的名册及逐项结果，明确 verify 成功才表示本次独立重验。

其他已核验入口：

- [固定来源评估和 provider 能力](docs/assessment-current.md)。
- [原固定 TS/Python 多需求及可选 Markdown 视图](docs/assessment-batch.md)，与新的普通 scalar 请求及报告格式不同；当前 scalar 不自动获得该展示或维护能力。
- [第一次使用：固定 Python 方向映射的完整示例](docs/python-orientation-entry.md#方向映射的日常复验入口)。
- [历史和有限项目来源资格覆盖](docs/source-qualification-coverage.md)，按各历史证据的实际范围阅读，不替代上述当前普通标量合同。

**阅读顺序：** [数学规范](docs/sbs-core-spec.md) → [架构索引](docs/architecture-index.md) → [代码导航](SKELETON.md)。

## 6. 研究与历史索引

实验用于发现、检验和校准数学结构及工具边界，不是现行架构的组成期次。各实验的独立请求、源与模型版本、前提、checker、受控观察和报告留在原目录；引用须按原声明范围阅读。

- [历史项目、工具及实验代码导航](SKELETON.md)
- [历史 README 完整研究索引、逐期记录与复验命令（冻结版本）](https://github.com/glenzli/software-behavior-space/blob/270efdbe691b5213c452bef675aabfbdad1f6d6b/README.md)，原文保留于 Git 提交 `270efdbe691b5213c452bef675aabfbdad1f6d6b`。
- [研究方向与退出条件](docs/research.md)

**工作约定**　实验、适配器和报告留在本仓库。只读加载明确允许的同机个人项目源码或固定 Git 对象。样本使用空白文档、合成数据和独立临时数据库，禁止连接用户的工作文件、真实草稿目录或在线服务。
