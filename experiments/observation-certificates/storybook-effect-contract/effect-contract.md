# SBS：可核验的异步效果关系证书（Storybook nativeSync 第一次写尝试）

固定源 9e3353d39418f1577248dfe74d986099ebd4e16f。仅承接既有 storybook-causal 实验原件切片，不新造程序解释器，不执行原生存储、App 或全局调度。本轮产物是一个很小的 proof-rule certificate，可供已有查询驱动将来注册；**未接入/修改 driver，未写共享仓库**。目标不是证明产品安全，而是把「什么必须证明、什么真有反例、什么只能 UNKNOWN」变成可检查结论。

## 1. 同一个中间见证必须贯穿效果链

取一次 frontend 写尝试 A、一个活动对象/工作区及代 ω=(workspace, generation)。捕获 expected revision e 与 submitted revision s（e<s，canonical UTC 毫秒）。几个不同类型的 identity 不可相互替换：

- A 是调用尝试；K 是这一尝试成功的 native 项目状态文件替换（CAS commit）这一 **具体效果 occurrence**；D 是另一 native 严格修订操作的具体 commit；J 是 D 对应的某次 delivery occurrence。
- owner ω 同时关联 frontend 活动对象和 native 工作区代，不能仅用 workspace 名称。effect ID 表示对应实际写入，而非内容或 revision 字符串。重复送达可有不同 J 指向同一个 D。两个不同写入可具有相同时间。
- K 对应 A 的 expected=e、stored-before=e、stored-after=s；D 对应它自己的 before 和 stored-after=d。emit、delivery 必须引用同一个 D，不能独立从另一个提交寻找 d。frontend 的 written=true 则引用同一个 A,K，不是某次别的调用返回 true。
- 每个 occurrence 的 actor 和 kind 是类型，而非字符串分类的推测：frontend 与 native 及 transport 分层。invoke_request、durable_replace、emit、delivery、reconcile_accept、finally_clear、terminal outcome 是不同观察；其中任何一个发生都不自动补齐其余节点。

源依据：nativeSync.ts:31–44 只在 publishing 中暂存同 workspace update，:90–105 捕获两对象、send、await/verify 后才 written=true，:107–124 处理错误/清槽/回收/第一次返回或继续；ProjectContext.tsx:177–201 按 active 对象引用、回收结果推进 UI/history/dispatch，:275–279 到达时按 workspace 筛选；project_operations.rs:80–113 同一锁内 compare-and-save，:115–123 next_revision，:165–193 native mutation 先推进再 save 后 emit；:196–211 组装 payload；project_manager.rs:249–271 将请求交给 native save；project_storage.rs:44–69 validate/projection/history/temporary write+rename/rollback。

**实际源码未提供证书所有字段。** externalUpdates.ts:6–12 和 native emit :204–209 payload 有 workspace/state/base_last_modified/source 等，没有独立的 durable commit ID 或 workspace generation。检查源码可以证明某条局部赋值/调用顺序，却不能凭这个 payload 反推出唯一 native 写入、同代、投递完整性或真实跨进程因果。manifest 中的 K,D,A,J 是数学符号，未伪造原件实测 ID。既有 source-fixed equality guard 反例表明两个不同 metadata 写入可在合法等 revision 条件下先后通过 CAS；该反例仅源守卫模型，未实际执行 Rust。真实证据若不可取得，这部分 premise 就保持未证。

## 2. 证书及无历史枚举的排除证明

对行为关系 T，在固定查询/环境/观察 cut 内保留 L⊆T⊆U。此处 U0 包含原生 effect 可能相关或未知的开放 product，L 只有同 scope 可重放的完整相应观察，不能把 mock lower 迁移到 native production。refinement 必须有 T⊆U1⊆U0 的已证必要条件。以下上界结论都采用这一方向，不反向声称所有未排除 trace 可达。

manifest 的 candidate 是 e<d≤s 且得到 written success 的 bad witness；节点关系有 publishing begin≺request≺K≺ack≺finally clear，D≺emit≺J，begin≺J≺clear。这里 ack 是 frontend 确认成功的处理节点，不是泛化成所有 response 到达时间。没有假定 emit 与任一 ack 的全局墙钟顺序；callback 可延迟。没有假定每个 D 一定送达。仅当 query 里的 winner J 已具有 genuine D 关联，才应用因果约束。

前提注册（manifest 的文字本身固定并由 checker 校对）：

| ID | 语义 | 自动现有验证的边界 |
|---|---|---|
| P1 | 有效 canonical UTC-ms；严格 next_revision 不溢出 | 固定 source 的 checked_add、format 可推出局部条件；全局 canonical 未证。实际原 TS mock 非 canonical 同时间别名、NaN 的负控已经否定无条件简化。 |
| P2 | 同 workspace generation、所有相关 commit 在同一可比较锁序下、无跨路径回退/reset | 固定选定路径可见锁和 compare guard；全域 owner 闭包与无 reset 不能由这几行推出。 |
| P3 | J 来自具有严格推进属性的真正 D，且对应 revision d/emit/delivery 身份是同一个 | 目前没有生产端 receipt/身份绑定，缺失。payload 名称相同不够。 |
| P4 | 同一 A 的 frontend written success 确认真正 K；expected=e, submitted=s 与 commit pre/post 正确绑定 | 原生 save 返回链、frontend await/verify 是局部根据；未获得跨进程同 attempt/commit 观测凭证。 |
| P5 | 第一次正常回收、active 同对象、引用及 slot 隔离、migration 保持 revision、回调不抛/不重入 | 独立 TS mock 有这些局部行为；全真实 merge/provider/外部 owner 未证。 |

P1–P4 足以做下面的 chronology 矛盾，只要已绑定那个 specific winner；P5 是将它映射为这条正常 frontend 第一次回收查询的保守限定，不是代数负环所需。以后若能直接独立证明实际 winner/attempt 绑定，可去掉不相关 P5 条件；不能把 P3 随意换成 timestamp 相等。

**定理（必要排除，不是完整可达关系）。** 在上述环境中，K,D 是同一代两个不同实际持久 commit，锁序总能分成 D<K 或 K<D。若 D<K，单调性和成功 CAS 的真实 pre=e 给 d≤e。若 K<D，则 D 之前的实际 revision≥s，D 是严格推进，所以 d>s。故成功与 e<d≤s 不可能；不必枚举介入写、延迟投递排列或 payload。即便有无界数量的其它有限介入更新，结论只依赖这些更新的单调链；同一 D 的多次 delivery 不影响其 revision。

用标准整数差分约束编码 x→y:c 表示 y−x≤c。bad query 编出 d→e:−1（e<d）和 s→d:0（d≤s）。两个 branch 各产生两个边的 UNSAT 证书：

- D<K: e→d:0，接 d→e:−1，负环总重 −1。
- K<D: d→s:−1，接 s→d:0，负环总重 −1。

逐边求和得 0≤−1。checker 不接受求解器只说 UNSAT：先验证 owner/attempt/effect/delivery 的统一类型与身份、D≺emit≺J 接线及两种未预先排序的可比顺序，再根据分支规则构造允许的差分边集合；最后验证每个提交的 cycle 只用允许边、首尾连接、负权和，且两顺序分支皆覆盖。不得把附加任意 happens-before 条件悄悄塞入来缩小查询域。没有共同 identity 的候选不具备这条推导资格；判作缺前提，不是推断无论如何不可达。

证书验证复杂度：当前图固定小、一般可用图可达性核对偏序，差分矛盾检查与证书边数线性；这里两个长度 2 证书。现有 tiny checker 用闭包的简单三次方实现，不主张通用性能或压缩任意跨进程程序。对于存在未知 owner mutation 的输入，单调性保护就断裂，重新放进上界而不是继续套旧证明。

## 3. Prefix 和 terminal 的类型不能互换

把执行看成 occurrence 偏序及已发生的向下闭 prefix。一个具体效果发生的正证据可随 prefix 扩展保留；以后报错或 finally 清本地槽并不能删除已经发生的外部 effect。反过来，在 prefix 尚不完整时没见到外部 effect，不能证明没有发生。若查询是 terminal-error ⇒ no-durable-replace，全称证明要覆盖所有相关 terminal traces；反例必须同时给这个 terminal error 和**同 owner/attempt** 的真实 durable receipt。仅看到 request 或 mock response 并不满足后一条件。

实际受控原 TS 的 switched_after_mock_transport_resolve 记录：invoke(update_project_state) 已发出、late deferred 在 publishing 暂存，fixture 主动使 isActive=false，然后 mocked invoke resolve；workspace verify 抛 PROJECT_WORKSPACE_CHANGED，finally 清槽，未回收 late。它真实反驳「在这个受控语义 scope 内，workspace error⇒未发出写请求」。但 mocked success 后还没 written=true；native durable replacement 的发生情况不在 mock 观测中。真生产的端到端‘错误⇒未写文件’仍 UNKNOWN。

另一种 cut 错误：归档 first-attempt harness 在第二次外部调用时故意抛 STOP_AFTER_FIRST_ATTEMPT，以观察前一轮继续还是直接返回；它不是产品完整 synchronize 的最终异常。不能把第二次 call 的 sentinel 当成真实完整操作失败率或证明其终止性质。原子 rename 还不同于前置 history/assets 副作用、持久化耐久性或全资源事务；本证书只描述项目状态文件 replacement 这一类，未把所有外部效果笼统视为一个 boolean。

## 4. 机检结果与自动候选假设筛查

python3 check.py 读取 manifest，冻结 source 六个文件完整 SHA 和精确行段 SHA、既有 evidence 与 harness SHA，核对已审阅的关键源码 patterns；当前 live 不同只报告（这是固定源查询）。它不是任意 AST-to-theorem 编译器；source hash 和 anchor 检验验证已审核抽取未漂移，不自动证明所有未扫描 writer、运行时/网络语义或所有真实 input。无需应用构建、solver、外部调用、全状态枚举。此前已独立实测的 12 个 TS case 与 switch case 被重新校验（本轮不重复构建/运行 App）；受控的 fixture identity 与 native symbolic identity 分开记录。

| query | 结论 |
|---|---|
| Q1 同代单调 genuine 环境内 success+mid winner 是否不可能 | PROVED_CONDITIONAL，P1–P5 显式；两个负环 −1；只有上界中 bad 排除 |
| Q2 不加上述保证的 native production 是否也成立 | UNKNOWN，未跨 scope 提升条件定理或 mock lower |
| Q3 同一受控 TS fixture 是否无 success+mid | REFUTED_FIXTURE，真实 archived success,mid、同 mid token 被回收但 accepted=false、第一次 return_submitted；native ID 空，刻意允许这类输入 |
| Q4 同一 fixture workspace error 是否无 write request | REFUTED_FIXTURE，上述真实 prefix+terminal error；native durable effect UNKNOWN |
| Q5 native production workspace error 是否无已持久 commit | UNKNOWN，上界可容许 commit→response→workspace error，未提供真正同源 effect receipt，不报真实故障 |
| Q6 sentinel 是否等同完整产品 failure | UNKNOWN，切片观测不满足 full-operation terminal cut |

验证两个负环；672 个小整数顺序案例 sanity（不是定理证据），完整矩阵 12 个归档 actual TS 结果及 switched trace。十个证书负控均拒绝：不同 generation、错误 event id、K=D、把符号 id 称真实 observed、错 attempt ack、漏一个顺序分支、任意加序缩域、删除 emitter-delivery 边、伪造负权边、错误 mid 右端。另三条作用域/前提负控：fixture→production UNKNOWN、first attempt→terminal UNKNOWN、少 P3 拒绝。两次 checker 输出逐字节相同。results.json 是独立可重放的验证输出，不是生产仿真日志。

这个阶段可自动识别不应通过的假设。比如 canonical 被原 TS alias 和 NaN 反例迫使附前提；revision=effect 并不成立，源守卫模型有不同 metadata 同一 revision 的反例；active/current workspace 只有字符串匹配不代表工作区 incarnation 相同，即使源码引用 guard 确实存在也不能替 event 补 generation；outcome/ack==all effects 受控前端请求反例和 native 事件先 save 后 emit 源序说明边界。对无法在当前证据中确定真假的全域 no-reset/owner-closure，不擅自提升为已证，也不把未发现反例当作验证。

复用时最小新证据：独立锁内记录 native resource generation、真实 per-commit occurrence ID 及 pre/post，同时将 exact event emission/delivery 与它绑定，write ACK 绑定到捕获 attempt/e/s 和对应 commit；验证所有相关 writer 与 reset/replace 入口封闭，记录 active 对象/slot 是否仍同一。必要时使用事件顺序/状态监视器生成映射，无需把这些 ID 当业务 UI 功能。不要求修改当前 app，未实际取得这些 receipt。即使拿到一次 trace，只是同 scope 的 lower，不足以证明全域 coverage；要真把 Q2 升级，仍需证明所声明 production 域中 P1–P4 的全称或在可证 scope 中重新限定它。这样的证书有价值在于阻断「mock 假反例」、「未知 effect 被当零」、「跨 scope 模型结论外推」，并把这次真实 source 的两分支排除写成可自动验证的小证明。

复验：在本目录运行 python3 check.py > replay.json，cmp replay.json results.json（需要同一 Storybook frozen Git commit 与已接受 SBS storybook-causal evidence/harness）。无网络、native/Codex/Lean、source mutation 或 repository publication。固定源/行段与 actual fixture hash 分别在 manifest.json；只对明确的 relation/query dialect 进行机检。
