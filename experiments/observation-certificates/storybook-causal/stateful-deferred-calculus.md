# SBS × Storybook：真实异步 CAS、延迟事件与相关接口

2027-01-01。固定源码 9e3353d39418f1577248dfe74d986099ebd4e16f。目标：把前三轮的共同见证、观测索引、局部证明和稀疏因素真正应用到跨 TypeScript/Rust 的有状态动作，不再只做纯标量例子。本文区分纸笔定理、固定源码的有条件结论、隔离 TS 原件切片实测、未覆盖的生产可达性。不是声称新数学理论、运行整个 App 或观察到数据丢失。没有仓库写入、应用/原生构建、Lean、Codex 或联网。

## 1. 真实动作和状态所有权（固定版本）

Phase16 已核验 ProjectHistory 的游标更新先于 clone、发布调用前后的失败现场。那一轮没有建模 syncTail 及异步转移。本轮选相邻的 nativeSync.ts synchronizeProject 和 reconcileNativeSnapshot，因其真正跨 Tauri、持久存储及迟到回调，且源本身恰好给出可压缩的延迟事件结构。

源锚（均相对于固定 Git）：
- app/src/ProjectContext.tsx:94–98 的 active、history、syncTail、transferringArtwork；:121–136 安装新 ActiveProject 对象；:143–168 用户更新 state，不直接改 nativeState；:170–175 versionMetadataRevision；:177–191 acceptNativeUpdate 先核对 active 对象，调用 reconcileNativeSnapshot，只有非 null 结果才 push history、更新 UI/dirty、refresh、dispatch 携带同一 update 的事件；:192–201 synchronize 经 syncTail 排队，捕获项目后用 active.current===project；:203–243 transferArtwork 共用 syncTail；:275–279 Tauri external-project-update 先按 workspace 和 active 筛选。
- app/src/project/nativeSync.ts:8–18 明确 state（本地草稿）与 nativeState（已知原生基线）分离，publishing 保存正在尝试的 state，deferredNativeUpdate 保存待回收事件；:21 isEarlierRevision 用 Date.parse；:31–41 匹配 workspace、publishing 时只保留最新 deferred 并返回 null；:42–55 非 publishing 时迁移、判定是否旧、再合并状态。
- 同文件 :63–80 readNative 在读前捕获 previous=nativeState，await 后核对 active/workspace、previous 对象引用及较旧 revision；:81 published 要求无迁移且实际 state 值与 nativeState 相等；:83–124 最多三次循环，:90–94 捕获提交对象 s、预期对象 e、versionKind 并设置 publishing，:96–105 await 原生 CAS 并只在 expected 引用仍一致时更新 nativeState，versionKind 只在 local state 仍是同一 s 对象时清除；:107–109 只吞掉 STALE_PROJECT_STATE 或 PROJECT_CONFLICT；:110–115 finally 清 publishing、取出并清空 deferred，若仍 active 就回收；:116–121 written 时只有 nativeState===s 才直接返回 s，否则继续，未写尝试则重新 readNative。
- app/src-tauri/src/project_manager.rs:249–271 update_project_state 把请求交给 spawn_blocking/save_frontend_state，:274–296 原生读用同一 operation_lock；app/src-tauri/src/project_operations.rs:71–113 CAS 在 operation_lock 内验证 workspace、expected 字符串等于真实当前 revision、incoming 解析时间不比当前早，再调用 save_revision。:154–193 native 内容修改锁内验证 workspace/revision、修改、next_revision、持久保存，再发 external event；:196–210 event 带 workspace_id、base_last_modified、真实保存 state 和 source。:235–303 style profile 按同样严格推进再保存/发事件。
- app/src-tauri/src/project_storage.rs:34–69 存储先 validate、normalize projection，可能记录历史，随后写临时文件并 rename 到 project.json；失败可清临时及回滚历史条目，不推所有外部副作用已原子撤销。app/src-tauri/src/project_composition.rs:1055 后 synchronize_composition_sources 更新图片/基线/trash，并非新 timestamp/名称。不同 save 调用是否成为新 version-history 项由历史组件另判，不能把项目 JSON 写入次数等同历史条目数。

11 个固定文件 SHA/Git blob 与 live 对比在 evidence.json。重要：nativeSync.ts、history.ts、nativeSync.test.ts、migrate.ts、reconcile.ts 等 live 与固定源相同；ProjectContext.tsx、project_operations.rs、project_manager.rs、project_storage.rs 有未提交改动，本研究仅承诺固定版本的证明域，不能自动传播为当前整个 live 版本结论。Phase16 的 history/provider 锚亦由原封存 plan 核对。

## 2. Deferred 的真实无损接口：右偏最大值代数

限定整个 publishing 区间的观察：
- 同一 ActiveProject，目标 workspace 不变；只考虑这条 syncTail 路径，其他可以改变 nativeState/deferred 的 owner 无重入且已隔离；每个 incoming 是真正送往该对象的消息。
- 消息 value 本身不可变，Date.parse 给有限时间；在需要用时间大小替代字符串相等的证明里进一步限制 canonical UTC 毫秒 ISO 字符串（同一时间 iff 同一字符串）。
- 回收前只要求该函数的以后 state/receipt/dispatch 观察，不数每次 incoming 被传进 reconcileNativeSnapshot 的内部调用、日志或外部通道到达记录。乱序送达允许。

当 publishing 非空，源码对错误 workspace 立即返回 null；匹配 workspace 只读 deferred、比较时间并在 incoming 不早时将整个 update 覆盖，返回 null。此分支不执行 migrate、merge、history push、dirty 或 dispatch。故一个期间的任意有限送达串 h，在上述需求中可以压成：
D(h)=⊥ 若没有匹配的 update；否则是 timestamp 最大者中的**最后一个完整 update**。
定义 x⊙y 为 x 或 y 中较新者，时间相同取右者，⊥ 为单位元。对有限合法时间，由同一个右偏 max 的定义可直接证明 D(uv)=D(u)⊙D(v)，⊙ 结合：两种加括号最终均为全序列中最右的最大时间者。依据源赋值逐步归纳，与真实 deferral 行为严格一致。它允许任意长事件流用一个 winner 精确接续；计算线性于流长度，额外状态 O(1) 个 update（不声称 payload 字节数恒定）。若需按事件段复用/单点编辑，用相同结合运算做平衡树，只改路径上的 log n 个摘要；实际是否比直接顺序 scan 快需测量。

此处 “完整 update” 不可用最大 timestamp 自己替代：同时间不同 payload/source 或 base_last_modified/captured intent 可能需要不同后续，代码最后 dispatch {...update,state}。若两个并列最大候选不同，原顺序决定接受哪个；只有证明严格不同时间的子流相对独立，或并列 payload 都确实相同，才可无损交换。更宽的需求（例如查所有过去事件）当然不允许压成 winner。

边界反例（实际控制切片复核）：Date.parse 无效字符串为 NaN，isEarlier(rev(x),rev(y)) 返回 false。因此以时间 2、NaN、1 三事件，(2⊙NaN)⊙1=1，但 2⊙(NaN⊙1)=2。结合性失效，不能使用并行/分段折叠。证据中的实际 deferral 函数产生这个差异。对 canonical 时间假设外的情况保留顺序和完整关系/unknown。

## 3. 不枚举事件选择积：所有可能的 winner 的线性判据

固定一个 publishing 尝试的共同上下文 z（可包括 e,s、CAS outcome、资源代、允许的 native history）。设 n 个送达位置各有有限非空候选集 E_j，**给定 z 后**这些选择独立、可同时实现。错误 workspace 或无事件视为 ⊥，rank(⊥)=−∞；其余 canonical 时间为 t(e)。每个选择是标记了位置和 payload 的具体候选，不能仅靠 event 字符串把两个同名 payload 合并。若没有条件独立证明，使用边际集合可提供上界，但不能声称其组合均真实。

**定理：** 一个具体候选 occurrence (j,u∈E_j) 非空且时间为 t，恰能成为最后 winner iff
max_{i<j} min_{v∈E_i} rank(v) ≤ t
并且
max_{i>j} min_{v∈E_i} rank(v) < t。
空集合最大值约定为 −∞。无事件 winner 可达 iff 每个位置集均允许 ⊥（含错误 workspace）。

证明：若 u 是右偏最大，早期处处≤t、晚期处处<t，所以候选最小值必满足。反向对其它每一位置独立选择达到其最小 rank 的某个真实候选，符号选择可同时实现是前提；则前后各值满足相应的弱/严格不等式，u 成为最右最大。由此可以重构确切的一条产品模型见证。严格号方向不能对换，否则等时间后到者也被算成“早到赢”。选择集合需非空，否则没有任何完整事件流，应单列空域。

计算各位置的 min 后，一次 prefix-max、一次 suffix-max，再逐候选判断，上界 O(n+Σ|E_j|) 次比较，不需要枚举 ∏|E_j| 条事件流。输出若需所有 winner 列表，本来就可能有 Σ|E_j| 个不同候选，复杂度与这项输出规模相符。若只问是否接受 deferred，在阈值 B 固定时可再取 max/min band，不需要保留所有 payload。此是这段真实 source 的符号多轨迹求解精确节省，不是把少数示例或未见回调都当作独立。

限制：真实 CAS 结果、native commit 和其延迟事件通常相关，下面给具体条件。若只能证明“∀真实序列都在各边际 E_j 产品内”，公式只证可能 winner 的上界。不能从这个候选被判可达就报告真正可重放。若有共享上下文 z 使之条件独立，则逐 z 计算并保持同一 z 的见证；复杂度乘上下文求解成本，而非无条件忽略耦合。

## 4. CAS 成败决定回收基线：最小充分观测是条件性的

记 e=本次捕获 expected.nativeState、s=本次捕获 submitted.state，rev(e)=r_e，rev(s)=r_s。在本节先明确：
(1) active 对象持续相同，syncTail 这一写尝试不中途重入修改 nativeState；publishing 期间的 matching native event 只走 deferral 路径，尚不直接改 nativeState；本地 state 可以重新绑定。
(2) r_e<r_s，canonical 有效 ISO-ms，相关值不可变。迁移保持 last_modified、产生正常合法对象，回收/merge/dispatch 不抛、无同步回流。只关心回收是否被 reconcile 接受及 written 后返回同一 submitted 还是继续。无需预测复杂 merged payload 时，把合并内部作为满足接口的关系。
(3) 讨论 resolved成功（await及verifyWorkspace 均成功）或源码只捕获的 stale/conflict 拒绝两类；不将 transport 结果擅自等同所有持久副作用（见第6节）。
(4) 不要求准确统计“是否调用 receiveNativeUpdate 本身”，而要求其是否接受新 native state。若观察内部调用，空 D 与某些过旧 D 仍要拆开。

当 CAS 成功且 nativeState===e（在假设1下），源码把 nativeState 更新成捕获的同一 s 引用。冲突时该更新不发生，仍是 e。finally 才清 publishing、取出 winner D 并交给实际 reconcileNativeSnapshot；后者有 canonical 情形下 iff rev(D)>当前基线 的接受门槛。从此源顺序给出三轨：

| deferred winner D | 成功后以 s 为基准 | 冲突后以 e 为基准 |
|---|---|---|
| ⊥ 或 d≤r_e | 忽略 | 忽略 |
| r_e<d≤r_s | 忽略 | 接受 |
| d>r_s | 接受 | 接受 |

在独立开放的 CAS outcome×事件流上界模型中，如果同一个摘要需要准确支持任意两种结果的回收接受布尔，则上述三个 band 既充分又最小：三个分别有不同 acceptance profile (0,0),(0,1),(1,1)，每对都能被一种结果区分。r_e=r_s 时中间带空，只需二带。若 r_s<r_e，真正 native 严格解析 CAS 不能成功，这一点不能默默套第一行模型。
关键反例：D1 在 r_e、D2 位于 r_e<d<r_s。两者都有 deferred，且都不比 submitted 新；若此时 CAS conflict，D1 忽略、D2 接受。这是实际 TS 受控执行所区分的分支。“hasDeferred”或“newerThanSubmitted”都不是开放模型的充分摘要。它揭示旧先算 payload 的误区：在这里应先知道 CAS outcome，才知道用哪一个 baseline 判定。同一 D 在成功与冲突的基准不同，不能分别从两个世界拿独立边际做拼接。

若 written 为真，且 D 忽略，则 post nativeState===s，源码 :117 立即 return s；若 D 接受且 revision 真严格更新，则 nativeState 是新的 incoming 对象而非 s，继续下一次循环。这里 proof 只及第一尝试的分支，不宣称随后 read/retry 必成功。若 callback 内 merge/dispatch 抛或 workspace 失效，应用完整关系要有额外出口，不能充作已证明。实际测试的第二次调用故意抛 STOP_AFTER_FIRST_ATTEMPT，只作为观察第一轮边界，不是产品异常。

**Canonical 的必要性。** 源码忽略条件是字符串完全相同 OR 数值早于；若使用 "2026-12-15T00:00:00.000Z" 和 "2026-12-15T00:00:00.000+00:00"，Date.parse 相等而字符串不同，代码仍可能接受。受控原函数实测接受该 alias；所以使用 d>baseline 的严格时间公式必须先证明 canonical 编码或保留字符串比较谓词。不能从时间相等随意推状态身份相等。

## 5. 加入真正原生因果相关后，为什么有的摘要还能更粗（但不能误报可达）

Rust 固定源码 save_frontend_state 在同一 operation_lock 内检查 expected_last_modified 与实际当前 revision 字符串相等，且解析成功时拒绝 incoming 比 stored 更早。update_active_project（及 apply_style_profile 调用 persist_applied_style）在同一工作区和锁下，以 next_revision(expected) 严格推进 canonical 正常有限毫秒值，然后成功保存才 emit_external_project_update。由源码顺序可知：这类真正事件的创建在其对应持久写之后，送达可延迟。

以下是跨语言的**额外环境前提**，不是从当前源码全局无条件证明的可达性：同一活动 workspace 与代、不重置/回退存储 revision、所有介入写都满足非下降时间、所有所考虑 deferred 都来自上述严格推进的真实 native external event（而非注入/旧工作区/任意消息）、canonical 有效时间、同一 operation_lock 序。成功 CAS 的实际原子前态 revision=e，落地 s>e。

**因果排除。** 若本次 CAS 成功，某个 genuine deferred event 在此 commit 之前创建，则其时间≤r_e，否则单调性使 CAS 比较时 native 基线已经>r_e，不可能通过；若在此 commit 之后创建，则严格 native 推进使 d>r_s。故成功与中间带 r_e<d≤r_s 的组合无法来自该明确环境。事件何时送达不影响这个判断（因果关系由创建 commit 的先后而非 JS 到达顺序）。多个 deferred winner 若仍在中间带，也同样排除。冲突分支并未由这一必要条件完全刻画（事件可丢失/未送达/有其它失败点），不能反向宣称每个未排除的参数组合真实可达。

这揭示两种不同的“最少信息”：
- 只有接受布尔，而且 CAS 实际 outcome 已知、环境已证上述相关性：d>r_e 一 bit 就足够。冲突直接和 e 比；成功时若 d>e，genuine event 必 d>s，于是接受。中间带的无效 success 不必覆盖。
- 若还需保留可执行 outcome、来源见证和完整行为无损 lifting，就不能把中间与高带合并：该成功组合在中间被因果排除，而在高带至少没有被这一条件排除。需要完整环境可达性证明后才能确定最粗可执行商。

受控 TS fixture 刻意包含 success+mid/s 的开放输入以验证源码逻辑，而真实 native 环境证明排除它们。它们不是产品反例；正是为什么不能将“CAS outcome 可成功”和“某 deferred 位置可能”的两个边际独立拼接。共享接口需要 e/s、工作区/代、真实 event 对应的 commit 区间和 outcome coupling；或使用经证明在所选需求下足够的关系谓词。该定理可以作为 real source factorization 中拒绝伪 witness 的局部条件，不需要枚举一整套延迟排列。

## 6. 时间戳、JS 引用和真实 effect ID 是三件事

### 6.1 相同时间仍可能对应不同持久写：不能用 revision 字符串当 effect ID

原生 CAS 只拒绝 expected!=stored，及两个解析成功的时间比较 incoming<stored；相等不拒绝。save_revision 投影并序列化 state 到临时再 rename，不自行增加 revision。前端 updateProjectState :160 在 sameProjectContent 时保持当前 last_modified；history.ts:20–24 明确忽略 project_name、last_modified；saveCurrent :432–435 改 project_name 时也不显式 bump revision。

有条件反例：同一有效 workspace，初始合法 state=(project_name P, timestamp t)，两个都合法的不同 metadata 新状态 (P1,t)、(P2,t)，分别在 operation_lock 内以同一 expected=t 发起；假定 storage/校验成功、其它路径不干扰并保持这些字段。第一次 CAS 检查成立、equal-time 不拒绝，正常写入 (P1,t)；第二次仍看到 t，expected 检查成立，正常写入 (P2,t)。不同内容的两个项目 JSON replacement 有同一 timestamp，无需头回退。这反驳把此路径的 revision 比较当作严格推进、不重复 effect 或唯一 payload identity 的一般定理。它不意味着这两个状态一定由普通 UI 在相同尝试中可达，也不意味着多条版本历史记录或生产数据丢失。是否产生版本历史项由 record 的变化检测另判。这里证明明确限定了原子对象和效果，正适合上一轮 intent ledger/fence 的前提检查。

同一 timestamp 匹配也不能说明收到的是自己那一次写：源码 nativeSync.ts 注释已经明确这点；固定 nativeSync.test.ts 的 mocked cases 106–127、129–144 分别规定 CAS 冲突与成功后 native event 合并的预期。这些测试源码已读，本轮未运行原测试。生产是否真的出现 ack 丢失/重放需要独立证据。

### 6.2 真实 JS 对象引用的关系边界，比内容/时间等价更强

synchronizeProject 捕获 state 和 expected 后 await。成功时若 nativeState===expected 更新 nativeState=s；只有 project.state===s 才清 versionKind。若当前 state 被重新绑定到深相等的新对象，内容、revision 可以完全相同，却要保留 versionKind。受控实际 TS 切片中，两次 write 均返回，唯一改变为在 await 间使 project.state={...s}；结果分别 versionKind undefined 与 raw。另一处 readNative 捕获 previous，await 后 nativeState!==previous 会重试 even if scalar equality；未声称平常 UI 必定存在同revision深相等重绑，但源码条件可见。因而要验证这些控制语义，至少需要相关**引用同一性谓词**，不能仅保存 payload 或 revision；可用一致 nominal token 而无需整个对象副本。若需求完全不关心该元数据与未来效果，需先证明其变化真的不可被合法后续区分。

### 6.3 不同 workspace 代/退出路径

Provider synchronize/accept 使用 active 对象引用，原生比较 workspace 字符串；二者不可相互替代。受控 transport 刚 resolve 时把 isActive 改 false，真实 TS verifyWorkspace 抛 PROJECT_WORKSPACE_CHANGED，finally 清 publishing/deferred 且不回收旧事件。此证明仅涉及前端分支；transport resolve 前可能已发生真实 commit，不能把本地退出当作外部效果撤销。Rust 外部 native event 是 save_revision 成功后才调用 emit，返回错误也可能已写；完整端到端 effect/ack 模型必须分别列 commit 与事件送达/accepted，不能仅由 await 返回推断所有效果都或无。

## 7. 实际稀疏因素证书和下一步可执行处置

选定一次尝试监管的接口层，而非把整个应用建成巨状态积：
- pre factors: workspace + active identity、captured e/s reference 与 revision、versionKind 及本地引用比较；源与迁移等价性质独立证明。
- native factor: 受限 source CAS guard+事务写入 effect，真实 commit identity/workspace 的绑定、前后 revision（严格性不能假设）。
- callback factor: 同一 workspace/publishing 期间的 event winner 关系；单流用 right-max，独立候选域用第3节 prefix/suffix theorem，相关候选按共同真实上下文条件化；不明关系取上界。
- coupling factor: 实际 CAS outcome 与 genuine native event 的创建先后，共享 e,s；第5节的必要排除可精化上界，不能将必要条件偷换为完整 reachable。
- finish factor: 清 slot、回收 winner 与实际 post-CAS baseline 比较、引用判定/返回或继续。对只问接受布尔，证明相应的 3 类或因果限定后的1 bit；只问 immediate return 另需 active、written 与 post引用条件。若问 full project/事件 payload 或合并冲突，不能删 winner 对应内容/实际 merge relation。
- loop/read factor: 另一轮新捕获 e,s，不沿用旧 threshold band；最多3轮的停止/重试条件可与监视器独立串接。要把第一次 winner 证明传播到最终操作成功还需 readNative 真关系、迁移/merge provenance、环境/进展证据，本轮不做。 
- verification: 可独立检查期内 fold/线性 witness law、equal-time与非canonical反例、因果约束来源、局部接受 profile、实际不可辨识 witness。若欲证明一项全称安全，R^+ 覆盖和 shared-witness 界面不可少；若发现仅在上界内的反例，应 replay actual commit-before/after 约束或加入必要关系，不宜直接报告产品故障。对一般组合需要复核 provider 与所有 raw state owner，不默认固定源的证明能继承至 live 演化。

## 8. 当前独立验证的真实切片层次

audit_native_sync.mjs 用固定 SHA 的现有 TypeScript 6.0.3，对 frozen nativeSync.ts 和 history.ts 仅内存转译。实际执行原 reconcileNativeSnapshot / synchronizeProject / sameProjectValue；引入受控 transport invoke、migrate 浅拷贝、merge 返回 incoming 无冲突、next revision +1。这些替身是显式的：不验证复杂 payload merge、React 事件、Tauri 调用时序、Rust 持久事务或生产全域。真实 app 未构建，未运行原项目测试；历史 Phase16 源哈希比对独立保留。

复验：
- 128 个合法 canonical 送达串、1,124 个候选事件，实际 deferral 与独立 last-max winner 及左右分块结果相同；包含错误 workspace、等时间右偏、全 payload 对象 identity。
- 48 个独立候选产品模型，229 个候选 occurrence，以340条受控真实 deferral 串枚举检查线性 prefix/suffix winner theorem，全部相同。这里只为sanity check，理论一般结论由上节证明，原件发生概率未知。
- 12个 write首次尝试 outcome×band，真实前端控制分支与条件表一致；有意包含被严格因果环境排除的上界组合，明确标示必要约束是否通过。首次后续调用由 sentinel 停止，未声称完整 sync 成功。
- actual TS 核验 NaN 破坏结合、非canonical 同数字时间不同字符串接受、深相等 local rebound 保留 versionKind vs 相同引用清除、切换 active 后 resolve 的异常和回收丢弃。
- equal-timestamp native 守卫反例仅检查冻结源条件谓词（两个等时请求可满足同一 expected），未执行 Rust 或磁盘；因果成功排除的有限100组合仅数学 sanity check，不提升为生产环境的完整关系。

文件绑定 + 实测/模型来源在 evidence.json；audit.log 载关键结果。当前成果说明 SBS 何时真正能把跨进程有状态历史缩成小接口、何时应按相关关系加细，以及为何 timestamp 不能作 effect id；不是宣布实际生产存在错误或相对于 solver 有定量时钟优势。

后续若要实证该增强因果关系对生产可达性的准确程度，优先在经授权的隔离 native fixture 里控制 CAS 锁序、canonical revision、提交后 emit 及延迟 delivery，取得同一 workspace/intent 的持久记录与用户层回执/接收证明；分别复核 success、conflict、metadata equal-revision、late callback 并排除不可能组合。真实测试的 Scope 仍须限定与实际 source hash 对应，不能把 mock 行为当作全域。
