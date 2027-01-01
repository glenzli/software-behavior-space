# SBS：从有限效果关系自动求允许动作、反例核和最小观察

本轮把先前的 stale-capture / prefix residual 定理推进为真实可重放的窄计算管线。Paint 固定 6f740969ae0c6188e6845a9d62995f7890981669；Storybook 固定 9e3353d39418f1577248dfe74d986099ebd4e16f。读取 7 个已验收归档的确切 SHA、源函数 AST slice identities 和实际受控 witness，独立复核关系 lowering 与对齐。没有重跑 Git、源码提取、App、native、Codex 或任何 full build，没有共享仓库写入。不是完整行为空间编译器或全域预言器；模型满足的条件、候选投影和成本均显式给定。

## 1. 管线输入不是 verdict

manifest.json 声明 2 个有限 source-bound cut relation adapter、域、类型、所有者/回调条件、表达式、action suffix、候选观察权重与 7 个查询。checker 的纯 typed DSL 有 get/lit、严格相等、布尔组合、if、word 的长度/成员/稳定移动、eventset union；不识别任意外部调用，类型或 arity 不符即失败。输出可针对同一状态/action 有多个 guarded suffix case。独立 requirement 给出对当前 cut 与 outcome 的谓词 G，不将目标允许动作或期望判定硬编码成 relation 数据。

对每个有限声明域 row z 和 action a，生成其 suffix relation R(z,a)。计算

    A(z) = {a | R(z,a)非空且对所有 o∈R(z,a)，G(z,o) 为真}。

非空要求是该窄模型中的可用性约束，不是一般 fair termination 证明。若存在一个违反 G 的真实模型 outcome，就记录具体 action+outcome 作为不允许该动作的证据；如果无 outcome 则记录 unavailable。不能因有一个好 suffix 就把整个非确定分支判保证成立。真实 production coverage 未得时，对 R 只可按既有 upper/lower rules 外推；本轮精确解的是明确的有限声明关系及其条件合同，实际 source fixture 仅作为同 scope 的下界对齐。

有一层独立 source lowering 校验，而非信任 manifest 中任何表达式：Paint verifier 按已验收有序 ID 栈稳定移动语义独立计算 fresh word，并按 captured overwrite / hypothetical abort 定义核对每个 suffix；Storybook verifier为 E/S/N 的一致相等类选择具体 canonical representative，直接执行真实 guard assignment 的参考 semantics，再核对 returned/clearGuard 和预测动作映射。检查所有派生投影字段，不仅核对最终 verdict。两个 adapter 共核对832个 suffix outcomes（Paint672、Storybook160）。错误改 hasA 为常量 true 或改 N' 对应 formula，即使 JSON 合法也被 source adapter 复核拒绝。由此得到的是已有 reviewed source-summary 的机械复用，不声称已实现通用 TypeScript AST/effect lowering。

## 2. 反例核驱动的最小充分观察：充分必要的 hitting 条件

固定有限状态集 X、有限动作集 D、由上式得到的 A(x)⊆D，候选特征族 F（每个特征 f:X→O_f）。投影 S⊆F 产生联合观察 q_S。上轮的交集 theorem：安全 deterministic policy 存在 iff 每个 q_S fiber 的所有 A(x) 有共同元素。

定义不相容核 K⊆X 为非空且交_{x∈K} A(x)=∅；可从失败 fiber 删除不必要的 row，取得 inclusion-minimal core，不要求唯一或最小基数。定义 D(K)={f∈F | f 在 K 上不恒定}。

**定理（有限精确模型的最低观察 hitting characterization）：** 对任意投影字段集合 S，有安全 policy 当且仅当对每个 inclusion-minimal 不相容核 K，S∩D(K)≠∅。

证明：若某核的所有选定字段在 K 上恒定，则同一个 observation 仍包含整核，其动作交集为空，故不安全。反向，若某 observation fiber 不安全，因其有限，删除 row 可取得其中一个 inclusion-minimal 交空核 K；该 fiber 中所有选定字段都恒定，违反 hitting 条件。证毕。这不是仅凭状态间距离来选特征；共同需要某个安全 action 的关系本身生成 constraint。一般的 A(x) 可能非单元素，所以只比较成对冲突不够：例如安全集合 {a,b},{b,c},{a,c}，任意两者有交，三个一起无交。

**算法及最低成本证书：**

1. 先用用户指定的 coarse observation 测试所有 fiber。若某一具体声明 row A(x)=∅，输出该 row 每个 disallowed action 的 suffix/条件冲突：该 action 字典无解，与观察精细程度无关。
2. 否则找失败 fiber，再找 deletion-minimal core。为免把偶然同时变化的字段误当核心，当前小模型对≤400 row 的 fiber 尝试选 D(K) 较小的冲突 pair（仅在确有 pair conflict 时），一般情况仍做删除式多元核。单个真真实核导出的 constraint S∩D(K)≠∅ 是所有可行投影的必要条件，不是新业务假设。
3. 若 D(K)=∅ 且此核非 singleton，说明**当前候选字段集**不足，而不等同于所有可能新观察都不够。若 D 非空，将它加入已采集 constraints，选满足这些 hitting constraints 的最低加权成本字段子集；允许替换而非只增加初始字段。
4. 对候选重新测试真实 A-fibers，直到通过，或取得不可区别核。最终成本全局最小（在此次 F / 权重 / 精确有限模型中）：每个学到的 constraint 均是所有充分投影必须满足的，所以已求的 minimum hitting cost 是下界；验证通过的候选达到它。无需先枚举全部潜在不相容核。每次失败得到一个当前候选未命中的新约束，因此它不再被选作失败候选；有限候选集保证停止。若起始已通过，也可能尝试更便宜的候选，重新证明最优。

验证器独立重取每个核的 rows、交集、同 fiber 和 deletion-minimal 性，检查 D(K) 的真实非恒定字段集、终局 policy 覆盖和动作安全、与必要 constraints 的最小 hitting 成本一致；还用全部小候选子集的独立枚举比较最低成本及列出同成本 ties。在更大模型上不主张枚举所有字段组合或 pairs 的性能；hitting 求解亦可能很难，目前显式 2^m 枚举只是 小 m 正确性实现。该算法的结构意义是不必建立全部冲突核，而非普遍线性或胜过 SMT。

对于未闭合的 production relation，上一轮的一侧规则适用：可达上界 U_T 及安全动作下界可证充分性；可达下界 L_T 及安全动作上界的真实交空核可证无策略。上界上的假坏核不足以证明实际观测必要性；如果没有合适 lower/upper 覆盖，本算法的 exact-minimum 仅属声明模型，不能宣传是生产最小观察。

## 3. Paint source-bound word 实验与前缀 infeasible

固定捕获普通、未锁、唯一 ID roots [a,b]，真实稳定移动 a 至 b 上方的旧 plan word=[b,a]（已验收 source theorem 与原件 fixture）。当前层树在真正 apply cut 变成另一普通 root word，alphabet {a,b,c,d}，长度0..3、ID 不重复；包括 a 或 b 缺失、同一 count 不同成员、顺序变化及额外层的 context。当前 word 共41种，只有[a,b] 可具有同 capture 的 root reference，另允许该 word 用不同 reference。42种 × preview/foreign 发生与否 × 一个无关 metadata bit，共336 rows。prefix 为已发生集合而不是终末布尔。固定初始 identity guard 已通过（earlyRefSame=true）。这是明确受限的有限 domain/product，**并不证明所有组合是可达 UI 调度**。保留层 payload 不另变，无隐式 accessor/reentry 到 requested commit；不验证完整层树、原生渲染或外部 persistence。

source-derived suffix：
- apply-old：将预先捕获的 [b,a] 写入当前 doc.layers，其余 doc 字段从当前展开；在声明的正常 suffix 下产生 requested_commit。
- abort：保持当前 word，终端拒绝、不增加 requested_commit。是为分析安全 policy 明示的另一动作合同，不宣称实际源码已实装这个修复。
- independent freshWord：在当前普通 unique-ID word 上稳定移 a 到 b 后；若任一缺失则不存在。用于规格而非复制旧结果。兼容性定义为 oldPlan=freshWord；需求是 compatible 时应服务、到达正确 freshWord 并正常；不 compatible 时应拒绝，不丢当前其他层且无 requested_commit。若观测还关心不必要 version bump、完整 payload identity、锁状态变化等，需扩充规格/domain，不能复用此简化。

通用关系解释器算出普通 query：336 rows ×2 suffix =672，24 rows 只能 apply-old，312 rows 只能 abort。不是手写 allowed table。特别地当前 [b,a] 或同内容但不同 root reference 在此 word-only requirement 下可能仍兼容；所以纯 identity freshness 比该需求强。反过来 same layer count 不能推出 a,b 都仍存在。

从 coarse earlyRefSame 开始，raw-only refine 的第一核产生 layerCount，第二核产生 hasB，第三核产生 hasA，最终三个字段是该候选集的**必要**条件：不同 membership 的两个同 count rows 可形成更精确的冲突核。允许较丰富的 memberMask 后最小权重有两个并列解：

| 候选域 | 最小观察（声明权重成本） | policy fibers | 所有 admitted fields fibers / 权重 |
|---|---|---:|---:|
| 含 membership+word | memberMask，或 hasA+hasB+layerCount，均成本4 | 15，或11 | 336 / 19 |
| raw-only | hasA+hasB+layerCount，成本4 | 11 | 96 / 9 |

这里 memberMask 是排序的 ID 成员词，4-bit mask 的观测权重；count 的权重2，两存在性 bit 各1；currentWord 权重6；其他布尔权重1。后者是声明的读出成本，不是字节内存/信息熵；全字段权重还同时计算冗余字段。4-cost tie 规则优先较少字段，所以 rich query 选 memberMask；若关心更少 policy cells，则 三个 raw 字段更好（11 vs15）。初始 guard 无法分区，refinement track 在同一个 fiber 内找必要的最窄差异而非利用 incidental metadata correlation。

**强失败原子性 variant** 增加终端拒绝不得先有 preview_commit；重新对关系算得24 apply-old、156 abort、156 empty safe set。checker 优先给有已有真实 lower 对齐标签的 row paint-150：当前 [a,b,c]，prefix 有 preview_commit 与 foreign_commit，captured [b,a]。其两个 action 的实际/条件结果各失败：apply-old 产生 [b,a]、丢合法新增 c，已验收受控原件的 v2[a,b] → v3[a,b,c] → v4[b,a] 对齐；abort 按声明 suffix 保留 [a,b,c] 且不做本次 requested commit，但既有 preview_commit 仍在，违反强规格。故这不是投影不足，完整 row 也无可用 action。第二分支是 hypothetical abort 契约，不冒充执行过；改变动作字典（如重算）、允许既有 preview 或改变事务边界可消除矛盾，需要再算，不是原 action set 有解。

## 4. Storybook：raw 等式与已证判据作为不同观察域

冻结 source-certificate 的 normal await/verify、written true、finally local deferred falsy、普通同步 data 且无未建模重入路径。声明引用相等关系 E,S,N 的一致类型：
- E=S: (N=E,N=S) 必同；
- E≠S: 不能同时相等。
共5类，×local state=S 两类 ×initialKindRaw与无关 metadata bit，共40 rows。由真实语义 N'=S if N=E else N，再判 N'=S；只有 N=E 且 local state=S 才执行 versionKind clear assignment。这里 observe 是否执行 clear，而非一定改变此前 versionKind 值。orientation 的预测 actions 只是分类字典，不冒充操作修改源码；产生真实谓词的 reference transformer 与预测 label 独立核对。

generic requirement 对预测 label 与实际 source-derived outcome 的相等性做检查。return-only 有16 continue、24 return；joint 有16 continue-keep、16 return-keep、8 return-clear。已有三条受控运行 N=E/S/other（local state=S、raw）逐一对齐，原先真实版本清理 cleared/raw/raw。没有把任一生成 row 外推为实际生产可达。

| 查询 | 最小 observation | 权重 / policy fibers | 全 admitted 权重 / fibers |
|---|---|---:|---:|
| return，raw | eqNE + eqNS | 2 / 4 | 6 / 40 |
| return，允许 derived | eitherIdentity | 1 / 2 | 8 / 40 |
| return + clear，raw | eqNE + eqNS + localEqS | 3 / 8 | 6 / 40 |
| return + clear，允许 derived | eitherIdentity + clearGuard | 2 / 3 | 8 / 40 |

raw query 初始 eqNE 失败，真实模型的 N=S 与 other 在该字段同为 false 且所需 label 不同，学习必要 eqNS；两个 raw 等式都需要。联合查询增加 localEqS 的必要 constraint。derived query 中 eitherIdentity 对 return-only 精确；增加清理语义后学习 clearGuard，重新算2 bit。derived bit 指携带/判定策略所需输出特征，不意味着免费求值：eitherIdentity 使用两次相等比较，clearGuard 亦来自真实 AST 的条件。此 bit 可以降低 observation/共享 interface 成本，而不宣称本地算式执行变成零成本。

prefix/check cut 仍必须绑定：归档 changed-cut success+above 说明 no-deferred 规则不能直接外推；checker 拒绝将该 relation 重新标成完成 deferred recovery。另同一 Storybook actual switched fixture 的 write_request 在 PROJECT_WORKSPACE_CHANGED 之前，typed prefix requirement（该 error 时 no write_request）计算为 false；native durable effect 的同一 owner/attempt receipt 未取得，仍 UNKNOWN，未把 mock lower 迁移到 production。Paint 与 Storybook 都保留了 prefix scopes。

## 5. 验证与界限

    python3 check.py > replay.json
    cmp replay.json results.json

两次逐字节一致。完整 relation rows/outcomes 的 canonical SHA、源归档 SHA、模型+query+cut+requirements descriptor、allowed histogram、每轮 core 的具体 row 与 disallowed action witness、需要命中的字段集合、final policy、最小成本证书和独立子集验证全部在 results.json。7 个 query 共计算 2,496 suffix outcomes（含重复 query 建模成本），另外独立 source lowering 完成832次。可行6 query 的候选子集上界/独立枚举规模分别 2^10、2^8、2^6、2^8、2^6、2^8；atomic-error 找到 singleton infeasible 不需要任何字段组合搜索。核心选择只在小域 bounded pair search；一般多元交空核以 deletion-minimal 方式生成。没有声称此 prototype 在提取 relation 阶段不枚举 rows：它确实构造全部336/40 rows。上表的收益是已证 policy/Observation interface cells 缩减（例如336→15/11，40→2/3），不是已测通用端到端时钟加速。

15 个负控均通过：伪造 distinguishing fields、错最低成本、删 guard、使用未获准观察、换 requirement 仍沿用旧 proof、改 effect cut、删除最终 frame/no-reentry、typed 非布尔 guard、未知外部 op、三元交空（所有 pair 都兼容）、伪造 projection binding、伪造 projection semantics、伪造 source suffix、初始已经 adequate 的全局再优化、一个好一个坏 suffix 必须排除该 action。源 program 或真实 effect contract 变化须重做 lowering/关系覆盖，不靠 hash 过关。

这轮突破是把「观测不足」拆成可求解的必要约束：不是只报某 coarse model 失败，而是给出哪些字段至少需要区分哪一组真实声明关系中的 action 冲突；若精确域中的某 row 已无可行动作，立刻切换到规格/事务/动作问题。现有 source-bound adapters 仍局部、callback/closedness 未闭合、实际 production 的 reachability 不在这些有限表内；可在后续 driver 支持同语义 relation IR 时复用最小核/验证器，而不是再造业务专门的 policy verdict。
