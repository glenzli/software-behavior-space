# 第四十二期 · 从语言前端到同一个有限行为切片

[实验报告](../experiments/qualified-cut/REPORT.md) · [归档证书](../experiments/qualified-cut/receipts/proof.json)

## 1. 共同的是资格，不是所有语言语义

编译器需要给 SBS 提供未经过需求筛选的关系。设一个固定来源、环境、对象与调用者控制切面的真实关系为 T，投影为 π。一个合格的部分表示同时记下两种资格：

    R⁻ ⊆ π(T) ⊆ R⁺

这里只在已声明作用域内解释 π(T)。R⁻ 是已经有资格的关系，R⁺ 是可能后继的覆盖；二者不能从某个安全策略的已允许动作反推。若只证明了局部结构模型，就只在该模型和来源前提下解释这两个关系，不声称是实际生产运行的上下界。固定、已完整覆盖的一个有限投影点可以发 exact 资格；没有资格的点只能 OPEN，还可能离开当前声明载体，不能把它补成空关系或者恒等边。一个明确不满足入口前提的点则标成 OUTSIDE_DECLARED_CUT，不是实际程序拒绝，也不意味着程序其它作用域不能进入该点。

现有 sbs.compile/ir 已能计算同步前态表达式、后态更新和标量返回；已有 sbs.feedback 的 STEP_RELATION 可以在合格闭合控制域内表示单步关系。本期补在这两者之前：从已有 AST/IR 前端接收一个有限、带源资格的局部动作，核对它的有序效果和控制边界，再产出明确的局部关系证据。它不是一个替代整语言编译器的新 BIL，也不直接调用 monitor、策略求解、取商或证书优化。未获证的调用者控制不能被压成完整 STEP_RELATION。

### 前端盘点

| 语言及已有层 | 已有能力 | 当前边界 |
|---|---|---|
| [TypeScript](../experiments/compile/ts/adapter.mjs)、[TS 调用入口](../src/feedback/typescript/frontend.mjs) | TS AST、符号位置、直接标量与受控集合/async 登记片段 | 动态接收者、逃逸别名、任意 callback 与 getter 未覆盖。运行在 JS 不代表已建立任意 JS 前端。 |
| [Python](../experiments/compile/python/frontend.py)、[OCR](../src/feedback/ocr.py) | AST 标量表达式、固定生命周期片段与锁步 IR 检查 | 动态调用、未观测 context-manager 出口等仍未知。 |
| [Rust 标量](../experiments/compile/rust/adapter.mjs)、[MIR](../src/behavior/rust-mir.mjs) | 窄整数/常量绑定、已知原子分配器、部分受控 AST 效果 | 宏扩展、任意 trait/动态派发、借用和外部调用的全语言语义未证明。 |
| [Clang C++](../src/behavior/clang.mjs)、[C++ 标量](../experiments/compile/cpp/adapter.mjs) | 物理 AST、声明 ID、字段和部分正常控制流 | 宏、别名、复杂析构/回调、任意并发与外部效果未覆盖。C 已有[固定接线切片](../docs/call-link.md)，不是通用 C 前端。 |

本期实作只在两个已有资格的 C++ 和 Rust 原件切片上验收。不是说其它前端已升级，也不为它们虚构缺少的来源证明。

## 2. 最小动作证书

单个局部动作的共同资格包括：

- **来源**：完整源码文件 SHA、原字节跨度、受阅旧 AST/IR 证据与各自工具版本。sourceRef 与 qualificationRef 分开。
- **身份**：属主资源、固定生命周期、声明位置、投影表示。locationRef 不是变量名或 token 数值；多位置不别名是语言前端必须给出的前提，不由字符串不同自动推出。所有 Rust 三个 CAS 切片绑定同一个符号化原子对象和代次。actor 是作用域内控制角色，不能当成实际线程或全局调度身份。
- **动作**：独立 actionRef 绑定源码、资格、作用域、动作/actor、明确的时钟种类、入参类型、结果类型与解释；cutRef 绑定整个局部模型。入口区分 METHOD_ENTRY、QUALIFIED_LOOKUP（以前置来源资格为前提）、PRIOR_SCOPED_EXIT（明确同一资源和同一次调用的前一退出）和未获证入口。
- **前后态**：有限有类型的前态和参数、入口谓词、互斥且覆盖声明域的 guard、标量结果、逐位置更新。没有写入只能在已获证投影内按 frame 保留。
- **效果与控制**：有序 read/write/RMW/exit，与实际源跨度绑定，保留本步即使值不变也执行写操作的区别。控制标签是 RETURN、CONTROL_CONTINUATION 或 PREFIX_BOUNDARY。CAS 的成功 return 只代表局部结果选择，不测量从 CAS 到实际函数返回的延迟。PRIOR_SCOPED_EXIT 不证明某个调用者真的发生过，调用闭包仍需单独获证。
- **观察与未知**：实际原件前后值、返回与 AST 导出效果顺序分别保留证据来源；局部前缀不等于整函数返回。未获证切片不构造后态、返回、原件反例或 journal，R⁺ 为 OPEN（carrierClosed=false）。

compileCut 仅接收语言前端已经获证的结构，不提供从任意用户文件到资格的入口。独立候选检查重新读原件封存来源，不能由自封 hash 的候选记录指定自己的资格。

## 3. 为什么能用现有 scalar BIL

在一个固定有限前态和参数域 D，每条已知退出分支有类型正确的 guard g_k、返回 r_k、同步后态 U_k。

    forall d ∈ D, pre(d): exactly one g_k(d).

调用现有 declarations、infer、normalizeIR、prepareIR、stepModel 核验标量域及每个入域点。唯一分支给出该点的确定标量后态及结果。这里没有发明新的表达式求值，不尝试求解全语言程序，也不把样本枚举称为任意实际状态全覆盖。

另核每条分支的有序事件账本：源跨度可追溯、guard 所读位置在写之前可用、前态表达式所用位置在同位置覆盖写之前可读、写目标与同步后态的更新键一致、每个切片只有已知的唯一位置更新（需要多次同位置写时应先细化）、唯一局部退出位于末尾。按账本更新投影前态，其末态必须等于标量 U_k。仅靠这个结构验证不能推出源程序真的按如此顺序执行；那是独立语言前端的资格，本期复用已受阅的源结构。

共同 IR 的 effects:[] 只意味着这个标量投影的计算可交给旧求值器。外层仍保留真实源切片对应的**有序局部效果账本**；不能把空的标量 effects 当成源本身无状态或无副作用的承诺。未覆盖外部调用必须退出该片段并返回 UNKNOWN，不隐含空副作用。

由此既有 BIL 值计算与作用域/效果资格分离；数学上的原始关系保留所有已获证分支（包括 false 返回、失败的 CAS、重试与前缀退出）。以后先定义独立需求、控制玩家或策略，再选择允许边。若要组合两个局部切片，还必须证明共用对象身份及代次、时间/入口控制兼容、中间状态真实匹配和上界覆盖。不因两者都使用 Boolean/整数而把一个 C++ 整方法接到一个 Rust CAS 微步。

## 4. 本次两个来源

- Wave 的 collectRetired 在第三十八期固定夹具下查看 reader 计数，零时调用 retired.clear（包括原本为空时），再返回 empty()。本期只投影计数和非空位，旧真实 252 个 collect 记录逐一匹配六个投影格；不是删掉实际 vector 或证明析构行为。旧 generic Clang lower 的 UNKNOWN 与本期 narrow fragment 的来源资格并存。publish 的所有权和指针链在此新 adapter 未翻译，原第三十八期的独立证据不被撤销。
- Shadow Rust 的 claim_terminal 两次 CAS、取消函数的 CAS 门槛：先复用旧完整 syn AST 离线资格。强 CAS 成功是同一对象局部 RMW，失败是读取；动作时钟是 CAS 微步，不是函数、取消服务或渲染器整体计步。CAS1 观察 CANCELLED 后可能进入 CAS2；CAS2/ACTIVE 在已声明单调同代前提下不属于该入口。cancel 成功 CAS 是前缀边界，其后的 native/foundation 信号和最终 bool 未获证；实际 token→Arc 查找本身未获证。

两个来源的资格不同。Wave 具有固定夹具真实 before/after/return 的归档记录；Rust 的 8 个局部格使用已受阅的 AST/标准强 CAS 结构及条件模型，原先隔离 native 结果仅为既有归档，不是本期针对每个格的新生产见证。二者的 ordered journal 都是源结构导出的抽象效果，不是新的原件微时序采样。
