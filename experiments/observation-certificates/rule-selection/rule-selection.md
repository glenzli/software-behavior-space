# SBS 数学备忘：如何选择可用的降维规则并保留证明极性

2027-01-01。结合既有 Wave、Storybook、Paint、Shadow 归档及前轮证明。目标不是加一套通用 AST 框架，而是给已有的不同降维算法一个共享、独立可查的逻辑接口：什么时候用、能证明什么、需要什么额外取证、何时保留 UNKNOWN。这里只读归档，做有限集合 sanity check，不重做源码转换/产品运行。关系代数、抽象解释的区间和极性、模型检查与条件证明为既有基础，SBS 的新增有用组织是规则适用条件及证书可组合性。

## 1. 统一的最小对象：有作用域和见证的行为区间

固定语义索引 θ：source revision / compiler配置/真实参数域和初态 / 允许动作与环境及控制权 / 观察与需求监视器 / 公共状态边界（尤其同一 intent,attempt,epoch） / 正常、失败、非返回与 effect 顺序。令 Ω 为该作用域允许讨论的**有类型**执行域（可为具体 trace、步骤或明确关系的赋值），R⊆Ω 为实际可能的执行。一个证书的数学结论是
L⊆R⊆U，
L 是经过具体源证据或已证 lifting 的下界，U 是经过覆盖证书的上界。可有 L=∅ 或 U=Ω；若 Ω 的外部效应甚至无可信有界域，保留符号 top/未知，不能杜撰有限空集合。对确定纯片段精确时 L=U。Source hash 只是身份绑定，不能代替语义覆盖；已观测样本是下界而非覆盖；模型自身正确与实现到模型的覆盖是两项义务。

下界见证须声明：
- concrete completion 是同作用域下真实轨迹，还是相对固定模型的轨迹，可调用哪个已冻结 replay/构造；
- 若只保留投影，需要 lift 至同一具体中间状态/因果 token 的能力；单独端点存在不能拼成完整轨迹。
- lower 仅有真实前缀时，不能充作已完成 trace。若独立监视器是不可撤销的 prefix-safety（例如已经出现重复持久 effect），真实坏前缀足以反驳对应安全性质，未结束不损该结论；终态/最终回执要求仍需完成或不可能完成的独立义务。

信息累积：同 θ、同 Ω、同接口的两个有效区间可合成 (L1∪L2, U1∩U2)，显然仍包含 R。若发现 L 不包含于 U，说明两份证据有冲突、作用域/源码映射或证书至少一项错误，停止提升证明并核查，不可任选一方发布。更窄的有效区间信息更多；这个合并不是跨作用域自动成立。若新查询前提蕴含旧范围，旧上界可以限制使用，旧下界 witness 须重新核对仍允许。放宽环境/新增动作不得默认旧覆盖仍有效。

## 2. 给“证明/反证/未知”精确定义，而不是同一个 pass

先在 Ω 中定义独立需求的坏集合 B。投影 α:Ω→A 可能只保留观测，令
B^may=α(B)，B^must={a∈α(Ω): α^-1(a)⊆B}。
则
α(R)∩B^must ⊆ α(R∩B) ⊆ α(R)∩B^may。
证明：左侧 a 有实际见证且整个非空纤维坏，右侧坏真实执行有同一 a 的真实/坏两个性质。右包含未必等号（同一 fiber 里两个不同具体 witness）。若 B 饱和于 α，即需求真假在同观测上恒定，两式相等；否则 α 对程序输出精确也未必对需求精确。

若获得抽象区间 Lα⊆α(R)⊆Uα：
- Uα∩B^may=∅：排除了全部真实坏执行。可证明安全，但若另外要求有输入/动作必可用/必须进展，这些要独立证明；不能从 R 空而宣称产品完成。
- Lα∩B^must≠∅：证有真实坏执行（或模型内坏执行，依 θ 的证据强度）；若要求可复现反例，需要 lower witness transport。也可直接构造具体坏见证 h∈R∩B，不必等整个 fiber 都坏。
- Uα∩B^may 非空而无已验证坏见证：只能报告候选。lift 搜索失败（资源/工具/关系未知）不证明候选是假，需证明其共同具体见证不存在或找到真实见证才能决定。
- 若 U=∅ 且覆盖成立，说明在指定域无合法行为，报告不可达/空前提；不是成功完成。
- 与需求的非空性、must-enable、终止/公平模型分开：已知 L 非空可给真实存在证书，也可用单独的存在证明。对 U 中找不到异常不表示外调一定返回。

**完全信息边界（相对于给定上下界、不是所有可能程序）。** 若唯一已知约束是 L⊆R⊆U，且全部中间集合被视为相容，则“R非空且全部满足 P”在所有相容 R 上为真 iff L 非空且 U⊆P；“存在违反 P”在所有相容 R 上为真 iff L 中已含坏元素。证明分别令 R=L 和 R=U 取必要条件，再由包含得充分。若另有 R 非空证明，则所有相容非空 R 都安全 iff U⊆P；必有违背 iff L 已含坏或 U∩P为空。后一种能给逻辑反证但未必已定位具体轨迹。若语义约束排除了这些任意集合，加入新的前提重算，不能把极端集合伪装成实际程序。信息不足不是“没有找到反例”的委婉说法：它有清楚的两种相容可能性（或更强结构约束）的边界。

## 3. 一侧证据如何通过规则传播

对同一真实变量/共同界面的关系，上下界的组合直接来自集合包含。下列是独立检查器可复用的逻辑规则，不是读取 AST 就自动满足的前提。

| 运算与语义 | 结论界限 | 必要的接口/证明条件 |
|---|---|---|
| UNION（合法分支或环境选择并） | ∪L_i ⊆∪R_i⊆∪U_i | 上界分支覆盖真实所有选择；下界分支有真实 guard/可达证据。不声称未覆盖分支不存在。 |
| AND（同一具体赋值上的因素交） | ∩L_i ⊆∩R_i⊆∩U_i | 必须同一具体变量、环境和量词，不是先选择每个边际有解。下界行要能见证同一实际赋值。 |
| EXISTS / HIDE | ∃_Y L ⊆∃_Y R⊆∃_Y U | 存在消元保持极性，lower 保存具体被消变量 witness。普通裁剪不能删总性/启用/因果限制。 |
| SEQ（同一中间点的顺序） | L1;L2 ⊆ R1;R2 ⊆ U1;U2 | 同一完整 intermediate 状态、attempt/pending/effect/context；仅 normal 走普通后续，其余 exit 走真实异常/finally 语义。 |
| NOT（固定已知全集 Ω） | Ω\U ⊆ Ω\R ⊆ Ω\L | 补集反转极性；unknown 不能当作 false/空关系。全集改变须重绑定。 |
| RESIDUAL（前后缀安全许可） | Res(Lpre^+,Lsuf^+,G^-) ⊆ C ⊆ Res(Lpre^-,Lsuf^-,G^+) | Res(i,j):∀a,b,(pre(a,i)∧suf(j,b))⇒G(a,b)。前后反单调、目标单调；公共真实见证/环境必须绑定。 |

RESIDUAL 证明：前缀/后缀增大只增加蕴含前件实例，使 Res 缩小；G 增大则 Res 放大，按包含代入。要验证局部新 X 安全，X^+⊆C^- 足够。若找到 X^- 的真实边不属于 C^+，需在实际相同上下文下重构 pre^-/suf^- 见证并根据 G^+ 排除允许端点。只用更粗的 C^- 拒绝候选编辑不是产品反例：可能只是前后上界过保守。安全复用、启用与进展的相反极性保持上一轮条件。

共享中间 witness 的严格区别：
若具体关系 R1,R2 先投影到 q，中间类合成总有 α(R1;R2)⊆α(R1);α(R2)，反向未必。即使抽象边各有真实 lower witness，lower 的抽象合成也不保证仍为 lower（两原件 witness 中间状态可能不同）。足够的 lower lifting 条件：第一条 abstract lower edge 有具体见证；第二条 abstract lower edge 可从第一条可到达的**任何**具体中间代表提升成真实后续（或实际重构出的那一代表单独有后续见证）。将第二次的见证函数作用于第一次真实中间 state 得到完整轨迹。若只要求上界，漏掉反向 lifting 不阻止安全排除；若要求精确关系或真反例，必须额外核查。也可以证明特定界面无损 join 或直接重放同一中间状态，见前轮 J1；不强求所有场景都证明全状态 bisimulation。

共享变量的另一陷阱：即便每步区间传播完全安全，混合极性重复使用同一不确定关系会失去相关性。例 R∩¬R 恒空；若只持有 ∅⊆R⊆Ω，独立区间传播得到上界 Ω，仍安全但很松。应保留同一符号 R（或等价共享 witness/代数消去），不是扩大搜索就一定消掉相关性。不能将松弛上界里的任意结果认作可实现者。

**全局传播定理。** 若叶子是同作用域的有效上下界，且每个内部推导节点的关系操作有上述对应包含证明，所有投影 lower 有 witness transport、各 guard/effect 符合声明，则对有限证书 DAG 按拓扑顺序归纳，根部区间必包含真实查询关系。生成器可以贪心选规则、用 SMT、启发式扩张或枚举；选择顺序改变精度和成本，不改变已检查结论的可靠性。循环不可以用此有限归纳冒充全时域正确性，需独立归纳不变量、有限 horizon 或其他覆盖规则。

量词扩展：同一 z 下坏重试为
r∈Retry 且不存在 b∈Baseline: Match(z,r,b)。
以“存在 b 且匹配”的投影后补集再交 Retry，自动得到
bad^- = Retry^- \ π_r(Baseline^+∩Match^+)，
bad^+ = Retry^+ \ π_r(Baseline^-∩Match^-)
（各项提升到同一 z,r,b 关系，保持上下文变量）。一次固定 reference 脚本只是受限特例。此处 ∀r∃b 的方向不能用两个任意存在历史比较来替代。Verify nonempty/progress separately。

处置存在也遵守相同极性：真实可能世界 W、每个世界允许处置 D(w)。若 W^-⊆W⊆W^+ 且 D^-(w)⊆D(w)⊆D^+(w)，对固定观测纤维，求 ∩_{W^+}D^- 非空足够证明共同策略；实际见证世界 W^- 上 ∩D^+ 为空足够反驳所给策略能力。反向结论都不能靠采样下界或粗状态假对应。不可行核要以最宽仍允许能力反证、赢策略要以最窄已证能力保证。

## 4. 规则库的共同窄接口：pattern 仅挑候选，premise 检查决定结论强度

一个应用记录只需：
- query/θ 的同一身份引用、关系输入输出的类型/接口及观察/目标；
- rule_tag 与被证关系的具体结论极性（upper、lower、exact），使用了哪些已经核验的 premises（各自具体 θ、源码跨度、假设及覆盖方向）；
- 对 lower 的同上下文 witness map/构造或 replay 引用；
- 未满足的前提及该规则能退化成的弱结论；依赖的源/环境/合同发生变化时重新验证。
不需要让每个算法使用完全相同的内部表示，也不需要把业务结构硬写进核心。以下规则表对应已经有证据的窄范围。

### (A) Projection / SSA support

前提：已验证有类型源到 IR 语义对应，顺序写入按实际读取点转 SSA，guard/exit/控制依赖、观测和每条 guarantee truth 都进入支持根；要求任意有限后续时，保留坐标在后态依赖下闭合。纯记录/值语义、别名/指针/异常/外部副作用/求值失败都已证明无影响或明确纳入关系。真实输入域若非自由积，需可行 fiber 覆盖与真实 completion，不能每个投影随意填0。若只证明单步，可不做未来闭包；若只查一个特定 monitor，可比全输出更粗。DAG 对同一保留赋值有同一根值的归纳是 proof；未直接读某字段不是 proof。结论：满足前提给 exact 监视器/后继关系 quotient；若仅有遗忘投影（无 fiber lifting），仍可取具体路径投影的上界以排除坏路径，不给 lower 拼接保证。类型注解不能排除任意 JS getter/Proxy，未覆盖则在该 runtime 域 UNKNOWN。

### (B) Independent factors / separator

前提：因素真值的共同变量绑定/类型/上下界与完整合取语义正确，所有必要相关约束和监视器都在因素中；组件私有变量独立只在相同保留 g 上成立，或有经检查的树分解、running intersection；量词消元顺序符合要求。若有相关性，必须增加关系因素或条件化，不能从各边际有解推出整体。结论：相关结构证明给精确乘积/DP 和共同 witness 回溯；仅有边际可能集可放松为 upper（无真实 lower 组合）。Factor 图小/每模块变量少并不是源覆盖或低全局 width 的证明。

### (C) rightmost-max stream

前提：源真实状态只保留符合需求的最新完整消息，折叠期间无其他观察效果/读取，事件顺序/tie 语义和时间比较是合适有限全序，待判基线/attempt/工作区合法。单串可证 rightmost-max；要对候选位置积使用线性 winner 判据，还要求相同上下文下候选选择独立。若存在跨位置因果约束，留下共享上下文或只给上界。非法时间戳可能破坏结合性，不能分段聚合；可回到顺序关系，未知 runtime 则保留 top。若观察完整到达事件史/源身份，不得只保留 max timestamp。

### (D) relational residual / envelope

前提：确定前后关系的具体或上下界覆盖、同一接口 witness、共同 envelope 及目标 G 的范围/观察/允许环境均绑定。用第3节极性公式发出允许局部编辑的上界/下界；历史旧邻居证明不等于当前共同约定。源码修改只在 revalidated source mapping/Γ 覆盖旧 envelope 时复用；新边的 safety 蕴含和 must-enable/总步/进展是不同证书。拒绝缩小允许域的一个具体编辑不是发现产品反例，仍需共同真实反例路径。

### (E) actual ordered effect prefix

前提：source order、正常/异常/finally/catch 语义、每个外部调用的 normal/fail/未知关系，真实 effect id/目标及可见事件投影明确。普通顺序只续正常出口；失败截断后续不撤销已有写入/事件。单个现场的隔离原件只给具体 lower trace/坏前缀；若 external 调用未知，upper 必包含其所有合法前后态/已可能发生的持久效果（必要时 top），不能当无副作用空步。若需求忽略某效果可用保守投影，但“失败段可消去”还需后态/义务稳定、投影事件为单位元且无遗漏进展条件；补偿事件不是删除历史。此规则可以在没有任何全局状态商/精确外部模型时，仍证明已发生的 prefix-safety 违背，但不外推全部后续。

实践选择策略：先读需求量词并明确 scope。pattern 匹配只生成候选；运行独立 checker 或已有源证书、语义蕴含去证 premises。每条可能是已证明、已反驳（带反例）或尚无证据；超预算/无法解析不是反证。只把已建立的条件对应结论入证明 DAG，缺 exact 前提但有 sound upper/lower 就先用；从最便宜的对当前量词正确的极性出发。对 universal safety，先试粗 upper+may bad，若 UNSAT 并另有非空/进展依据即可结束，别为对称美观强求精确商；若 SAT 则集中 lift 真实 candidate。只有得到“共同 concretization 无解”/局部插值证明才可移除伪候选；找不到 witness 不可移除。若无足够源语义、合法性或进展证据，UNKNOWN 要有具体阻塞：例如缺动作覆写语义、canonical timestamp、匹配尝试 ID、公共基线或代表完整覆盖。将它作为下一项取证或 refinements 的输入，不是自动在源上改需求。

## 5. 四个已归档案例：正例、假候选与信息确实不足

### Paint（粗观测可以直接证安全，而不追求全状态等价）

paint-support/REPORT.md；固定 geometry.ts 的 withLayerScales 和两个读值 helper。普通 own enumerable data record、无 getter/Proxy、无别名作用、有限数值域；spread 保持各未更新字段的 presence/value/reference，两个 scale 明确覆写。scale-only 的独立合同要求正确 effective scales、canonical undefined marker、九个其它属性保持**真假**。SSA 同节点 frame equality 可以证明为真，而不是先删掉这些约束。support={arg.sx,arg.sy}，2,304旧状态×9动作，只需9个代表，已证同一动作代表完整旧状态 fiber；另一次独立 native对照的20,736点只是佐证，不是降维证明的必要穷举。追加观察 x,y,turn 时 support 必须恢复，变144代表；若只从输出 selected 等布尔取商而无独立 monitor，甚至可能隐藏违约。该证明只适用于声明的普通 record 域，不推出任意对象/整个 Paint。此例说明严格 property factorization 可让 coarse/sufficient 即停，不必追求完整几何 state。

同项目 Phase15 工具分类的另一个范围反例：common.json 只给14个共同工具，expanded.json 给19个。新版 wand/range 同 select 一样返回 true，但有意施加 legacy.json 时二者违反旧分类；coarse selected 不保留旧需求真假。扩域时旧证书不能直接复用，两个真实约束版本应独立比较。这里是有意变更/不匹配的诊断例，不声明产品缺陷。

### Wave（规则 A/B 为精确，不能无限外推）

wave-guard-factors/evidence.json 冻结 primitive 三轴 pure conjunction。源 bound 与独立规范同时只读各自同一变量，真实类型积、共享 truth pair 支持 factor formula。在完整2^48 域 27格可由三个轴的交集和 paired mask 直接判0差异。虚拟 attack+1 为11,887,981差异和完整 witness；拒绝将其称历史 bug/新 native 运行。若新增 cross-axis a≤r，原每轴格的真值不足，必须加入关系因素或改 solver；单纯重新组合边际仍可能是上界，但没有 exact。此例对应规则 pattern 已证的因素独立，而非仅因 Rust 函数小就应用优化。

### Storybook（抽象的坏候选需要共同因果见证精化）

storybook-causal/stateful-deferred-calculus.md。同步尝试 capture e/s，publishing 期间延迟回调以右偏 max 留下 winner，成功 finally 以 s 为基线，冲突以 e 为基线。独立把 CAS outcome 与 deferred band 作积，会包含 success 且 e<d≤s（mid/at_s）。在固定 source 的共同 workspace、canonical 单调真实 native 写、严格外部 event 推进、无回退/新代等明确条件下，这两对不可达：若真实 event 在 CAS 之前创建且 d>e，CAS 比较时基线已大于 e，不能成功；若之后创建，则 d>s。故这一粗坏候选是该**已证明限定环境**下的伪拼接（非产品 bug）。精化只需增加共同因果蕴含 success⇒(d≤e 或 d>s)，或保留 commit 顺序 witness，而非全物化历史。归档确实有控制 fixture 运行 success+mid/at_s 以验证开放上界的前端语义，但这些不是 production lower 证据，不能用来反驳真实环境的该条约束。若新源码/未同 workspace/NaN/非canonical/回退使相关前提未证，则这个排除也不能传播；保留 UNKNOWN。此例有真正失败的 lifting 原因，而非仅因缺少回放工具。

### Shadow（见证相撞，信息不足有数学反证）

shadow-return/report.md 及 Phase16 cross probes。已接收目标有效回执才可宣称保存；实际 producer 返回 false 同时覆盖拒绝 mismatch 与 accepted_clean 不需续存，true 为 accepted_dirty 需续存（第三分支在所声明条件域上由源码证明）。隔离实际记录 std-empty/wrong-photo/wrong-path 和 exact 使 false fiber 至少有两个真实不同 required 动作 reject vs saved；只依赖返回布尔的任何确定处置无法同时满足。两个单例许可 D(w1)={reject},D(w2)={saved} 交空，即便使用最宽一致处置集仍无解。这是相对于**只允许观察这一布尔值及明确的隔离/要求域**的不可行证明，不是所有实际调用者都只能看到 bool，也非生产调度可达性证明。补真正 accepted 证据，与续存区分成三态接口，或允许不同处置能力，是改变问题而非更聪明的求解器。实际 continuation 可对这个 bool 完全 lossless，而独立高层目标依然失败；这尤其说明“精确实现抽象”与“需求正确”不能混作一个 pass。

另一个 prefix-safety 类型：Phase16 Storybook 发布已记录后抛的 controlled slice 有真实下界前缀，若需求是失败前不得发布，则已可反证相应安全目标，不需要假定后续完全无效果。若需求只在完整 retry 后的业务状态，可必须比较后续及真实 event monitor；不能从退出类别单独决定。

## 6. 极小独立检查、验收边界与交接

同目录 check_rules.py 枚举/采样有限集合的 sound interval 运算与证据决策条件，不导入 SBS 的验证器。8192 条 monotone布尔运算、64补集及64投影极性、65,536真共享界面关系合成、512同真实R证据合并、512需求fiber投影、432一般存在性界和416额外已知非空界、2048残余极性、2048非确定匹配极性，以及两个反例组（错误 coarse lower join 和共享变量混合极性丢精度），全部通过。检查只证明这些有限例的 sanity，不代替上述集合归纳证明或源语义验证。另读取 Paint、Wave、Storybook、Shadow 的已验收归档并锁定SHA，核对上述案例关键结果；没有重新运行应用或归档生成器。

建议实际 orchestration 不以语言来选择唯一算法，而根据 query 需要的证明极性、已证关系形状、可用的 source/环境 premises 选已有证书器。其共享路径仅是有类型证据节点、同界面关系和本节规则；IR 来源、数学推理算法和真实 witness 核验继续分职责。若 premise 失败，精确说缺哪个局部义务、还能保证哪一侧，不要把它整个升级成程序错误，也不要因有上界就宣布可安全重试。
