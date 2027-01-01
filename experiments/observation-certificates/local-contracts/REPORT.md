# 因子化 assume-guarantee：共享与隐藏状态、可评估义务及局部证明依赖

第五阶段 SBS 数学实验，2027-01-01。承接 may/must、adaptive-observation、interval-policy 与 evidence-planner。最重要的目标是**软件可评估性**：并不是把更多测试结果堆成一个百分比，而是把所声明的行为性质、受约束的世界、作用步骤、证据与未知边界做成可判断的对象。系统很复杂时不能穷举完整行为空间；需识别局部可判定结构、真实耦合、已证的组合范围和应当投入探针/结构精化的未决义务。以下为有限关系的条件安全定理、可复核证书及实际冻结 source slice 的声明组合，不是完整 App 正确性，也不由不变式推断活性、可用性、所有返回成功或公平调度。没有新 app/Lean 编译、Git、网络或 Codex。

## 1. 数学合同是物理语义位置，而不是模块名

给定有限语义存储位置 V，各位置 v 的明确类型域 X_v；声明积 X=∏_v X_v。逻辑字段名必须先通过可证明的 alias/owner 映射到实际位置；如果两个不同名字指向同一单元，就在同一 X_v 上，不能当作 frame 不相交。未知 getter、别名、调用或跨层写入不可擅自赋空写集。

不变式因素 F_i 是某个支持集合 V_i⊆V 上的谓词，全局声明

    P(x) = AND_i F_i(x restricted to V_i).

每个动作 e 的局部读取集 R_e（含必要 guard、身份、effect 选择条件）及效果关系，通过有限输入表记录所有已声明读值下的允许返回 outcome。每个 outcome 指出实际写入的语义位置和值，其余位置保持 identity；上界还允许某些位置任意变化（havoc）。记 L_e(x) 是可靠下效果，U_e(x) 是上覆盖。来源适配器须证实：

    L_e(x) ⊆ actual_e(x) ⊆ U_e(x).

这里是对所有相关完整世界的效果包含，而非对独立字段边际的包含。共享同一读值的世界均需被 upper 覆盖；若把一个 lower effect 直接挂到读值上，则要求它在该声明范围每个相关完整世界中均可实现（否则需要额外带实际状态来源的具体下界见证）。unknown 调用不能因不知道写入而被赋予空写集；保守许可可能相关位置 havoc 或返回待证。完整表中的已证空后续和缺失输入行不同，缺失行被拒绝。

程序真实来源、类型、alias、外部调用、读写/frame 的语言边界仍需要上游 compiler/人工可查的语义证书。语义表内部通过不代表源头自动可信。若只覆盖返回关系、没有内部步/不返回语义，则本件只保证所声明的转移边界，不扩展为任意时刻的真实产品安全。来源资格中必须说明 capture、commit、读取及事件的有效切面。

## 2. 同时归纳与局部依赖闭包

**Frame 条件。** 令 W_e 为 U_e 中所有可能修改的语义位置的并。若 W_e∩V_i=∅，所有 upper outcome 都保持 F_i 的支持位置，故 (e,i) 无需遍历 F_i 的世界。构建“写位置→依赖因素”的反向索引；只有相交者需实质证明。评估覆盖的最小账目至少包括架构声明覆盖的作用×性质对、物理 frame 证据、非frame 蕴含、来源边界及待证事项，不能只说测试多少次。

**局部 assume-guarantee 定理。** 对每个相交对 (e,i)，任选一些其它因素作为 rely S_ei，记

    K_ei = R_e ∪ V_i ∪ ⋃_{j∈S_ei} V_j.

验证该局部积的所有赋值，凡 F_i 和选取的 F_j 都为真，则每个 U_e effect 投影到 V_i 后仍满足 F_i。不相关位置不需遍历。若全部 action×factor 通过 frame 条件或局部证明，且具体初态满足全部因素，则 P 在任意真实声明转移序列上保持。

证明：从 P 下的真实前状态限制到 K，自然满足目标因素和所选全局 relies。真实后继在 U_e 内；所以各 F_i 逐项在下一状态成立，其交也成立。用轨迹长度归纳即可。两个局部证明可互相取对方的**前状态**不变式：这是有明确归纳基的同时归纳，不是逻辑循环。如果 A 在 B 前提下成立，但未证明所有干扰动作保持 B，就没有闭合整体保证。若需要安全与其他可评估维度同时成立，另加上一件的强进展 rank、非空/返回保证或其他相应性质的独立义务。

**两向边界。** upper 证明给全称安全；若发现同一满足 P 的完整前状态、有可靠 lower 后继使某 F_i 假，已严格证明 P 不是归纳不变式。该状态若又是已声明真实初态或可由真实 lower 路径到达，可据此证范围内不安全。仅 upper 中坏结果不能宣称真实错误，任意满足不变式的完整状态也未必产品可达。参考工具分别输出 PROVED_INDUCTIVE、REFUTED_INDUCTIVENESS_LOWER、UNKNOWN，绝不将未完成某局部证明当真实产品故障。条件证明的未覆盖假设也不算已完成评估。

**局部假冲突和定向精化。** 从空 rely 开始。若局部遇到坏赋值 x|_K，不急着全部展开，而问是否存在同一个完整状态 z 延伸此元组且满足所有因素。只要求受已固定位置触及的因子连通分量；其它不相交分量由显式满足 P 的初始向量保证非空，可独立补齐。若无延伸，找一小组因素 C，其关系连接已足以证明当前 tuple 不可满足，再将未用的因素导入 rely。它们可能引入以前没看到的隐藏位置，故能沿数学约束找到间接耦合，而不是机械扩大 AST read set。若局部坏例可以延伸，则保留这**同一个**具体世界，检查是否有 lower 坏后续；只有实证下界才报不归纳。代码在先遇到 upper-only 不确定例时还会进行有界 lower 搜寻，避免过早遗漏已存在反证。

每次精化至少增加一个新因子。有限域与充足资源下，若全局 upper 保持 P，就不会永远遇到可延伸坏 tuple，最终能得到局部证书（最坏要使用所有相关因子）。密集耦合时局部积也可能爆炸；参考 engine 有每局部100000赋值/后检查及有限连接搜索上限，耗尽为 UNKNOWN，不许诺一般多项式复杂度。冲突核通过删除筛选并独立核验关系空连接；不声称最小探针数或全局最优 core。更强符号蕴含可代替枚举，但不能省略共同见证。

### 已证明子空间的精确证书，不因单点失败全盘失效

上层需要的不只是“整体 PROVED/UNKNOWN/REFUTED”，还应知道独立于失败部分的哪些性质仍有保证。令 K0 为每个非frame义务都具正向局部证书的因素集；不断删除其某个局部证书引用 K 外因素的那些因素，得到不动点 K⋆。因 K⋆ 内的每个局部证明只依赖 K⋆ 中全体前状态因素，可直接应用同时归纳定理：初态满足这一子集时，AND_{i∈K⋆}F_i 保持，**不需要任何已撤销因素**。其最大性也相对于现有证书可验证：任何一个在这些证书下自闭合的因素集合都包含在 K0，在每轮删减中都不能删除其成员，故包含于 K⋆。这不是说 K⋆ 外因素绝对不可证明（可更换证明、做精化、强化来源或用真实可达域）。

输出按因素显示四类：在共同证明子集内；局部已证但 rely 未闭合；有实际下证不归纳（并另外标明是否已提供初态可达见证）；其余 upper/资格/资源不确定。对每类都列出涉及动作/relies/upper 坏候选和下一步需要何种证据，这就是可评估性而非给整个系统一个“正确率”。例如 24 记录的共享 gate 若先不原子地关闭，24个本记录 valid 因素仍属于独立共同归纳子集，24个 gated 因素有声明反证；虚拟改坏某一个记录的 false transform 时其余23记录的独立不变式继续有证书。Storybook 虚拟清 guard 时其余局部命题虽然各自依赖条件成立时已证，但公共 rely 已破坏，不能保留为独立多步保证。用这一图区分值得优先测试的共享边界与已获证明的独立部分，不必重测所有绿灯区域。

### Checker / probe evaluation 接口

1. 按已资格化物理写集重建全部非frame 义务；frame 是一种明确可复核的条件性全域保证。
2. 每个相交对保留局部读域、target、relies、后续 upper 含义与证明；checker 独立使用关系逐步连接重放不可相容 core，不依赖 producer 的最小因素深搜。
3. 局部反证必须交付完整延伸世界与真实 lower 效果；只有 upper 坏后续时交付其条件和可能效果，作为定向 probe/来源证明的候选任务。
4. 上覆盖缺失、alias 资格缺失、陈旧切面或某 rely 尚未闭合，独立列为证据缺口。可据此向前一件 evidence-planner 提出假设区分、实际点构造和授权效果观测需求；不能将一次通过样本升级为该块的上界安全保证。
5. 最后一层的整体评估针对明确性质与范围：哪些因素全部保持，哪些具体 lower 路径反证，哪些是未闭合依赖，以及改变哪项来源会使哪条证书失效。不是一个全产品标量分数，不能从这里推断未抽取领域的覆盖/真实通过率。

## 3. 尺度、真实冻结关系和共享控制

### Rust 隔离 owned record 与共享 gate

经前件已验收的纯 owned-record MIR 原件，RawFoundationDenoise.with_present（历史固定 cbc18af56eeef1a584e92fabc4081fe6d8af2423）。再核验两个真实返回路径：present 设为请求；false 清除 enabled、bypassed；true 保留二者；amount(u8) 与 model(固定enum) identity frame。声明每记录的因素是 present 或两个标志均 false。单次运行无论初值如何，false 清标志、true 时谓词自然成立，所有未写位置均 frame。

独立 records 只是由实际这一纯 source component 构成的**明示积模型、假设各自不同 owned 语义位置且无其它 writer**。不声称实际 App 就有24份，也没有外推完整真实调用分布。

| 声明模型 | 结构域 | 潜在作用×因素对 | 非frame / frame | 局部赋值 / 上后检查 |
|---|---:|---:|---:|---:|
| 24独立记录 | (2³·256)^24=2^264 | 1152 | 48 / 1104 | 384 / 240 |
| 24记录、带共享 master gate、原子关闭 | 2^265 | 2400 | 168 / 2232 | 1152 / 624 |
| 同共享 gate、先关闭再等待逐记录清理 | 2^265 | 2400 | 144 / 2256 | 960 / 504（发现真实声明反证） |

共享 gate 是**受控 wrapper**，不是源产品能力。每个 record.present ⇒ master.enabled 因素与各 record valid 因子都成立；设置 present=true 的 wrapper 在读 master=true 时才可执行，master-on 只设真；如果 master-off 在一个原子动作中同时执行这些独立记录的纯 false transforms，则每个因素只需查看少数物理位置。虽然全局 gate 操作实质耦合24块，仍然每项只需局部证明；不展开整个积。这个结论依赖真实跨记录原子性/隔离资格。如果先发布 gate=false 再逐记录清理，任何仍 present 的记录提供可构造下证反例；最终修好不能倒过来证明中间从未违反边界。第三行义务更少、却失败，不存在“证明算了多少就是质量多少”。

**Alias 对照。** 控制性地令两个逻辑记录的 present 实际指向同一物理 shared.present（伪想的错误 lowering；并非实际 owned Rust 有此别名）。A 的 false transform 仍只写其物理位置，B.enabled=true 时却变成 B.present=false。完整满足不变式的前状态 + 已声明 lower effect 反证 B.valid；旧四个跨记录 frame 对现在四个实际干扰义务。若按字段名判断不相交会漏。保守未知调用能 havoc 整个声明存储位置，则所有相关因素需重查，upper 坏露出未知而不是真实 bug。

这些数量是结构规模/局部证明工作量，不是模拟跑了 2^264 状态，更不是实际运行毫秒数。编译器/别名资格/来源及 primitive effects 的生成和验证成本另计。共享约束可能稀疏也可能密集，后者使局部产品扩张，不承诺一般加速。

### Storybook publishing：保护前提本身也必须保护

使用 obligation-closure 固定 revision 9e3353d39418f1577248dfe74d986099ebd4e16f 的 archive 再查。只读核对实际 nativeSync.ts 完整字节 SHA 与冻结绑定一致，辨认匹配 workspace 的 publishing branch 及 Date.parse 比较、deferred update（有限 d3/d4 按原顺序）。该 branch 对固定对象 nativeState 的引用及 publishing guard 都 frame；虚拟在该 branch 插入 publishing=undefined 的先前对照有已封存受控证据，不是实际产品源码改动。active、expectedRef、floor 是独立合同监视器，不是 callback 可修改的存储字段。三个因素：active⇒publishing；active⇒nativeRef=expectedRef；active⇒deferred≥floor。publishing=false 时相关业务效果上覆盖用 havoc（不赋空 write），且不假设整个异步期间只有此已知回调。

原件限定 epoch 内，每个 delivery 的另外两个目标最初有局部坏世界 active=true,publishing=false。它与 guard-held 因素不相容，自动导入该 rely，四个局部蕴含 closure。已知 d3,d4 的同域声明模型重放与既有实际记录相符：native=E，guard真，deferred更新到d4。完整关系的来源资格只限该 guarded branch，不扩展到全部生产 async interleavings（旧 archive 此项 UNKNOWN）。另加未覆盖 active writer 的 upper havoc，global UNKNOWN。

虚拟清 publishing 时另四个目标投影局部证明仍成立，但 guard-held 两义务已失败，不能继续用该公共前提证明全局不变式。该受控第一步的 native ref 仍保持、publishing变假；旧 archive 另有虚拟第二回调改变 nativeRef 的受控记录，本件对 off-guard 未资格化行为不伪造完整 lower。这个结构实质揭露了：声明了单步 frame，却未保护 frame 的每次调用前提，不能知道多个动作组成后是否仍成立。

### Paint stale capture / listener reentry

原件已验收实际受控轨迹：pre freshness check 通过，published ids 先 ab，listener 重入后合法加入 c 得 abc，旧捕获结果 ba 使 c 消失。新有限组合模型在这个 witness 上给三种动作：capture-guard、listener-foreign-edit、apply-captured；用 phase=captured且permit⇒word=ab，foreignC⇒c∈word 两因素。其它输入组合是明示的受限模型，不说原件中已执行过；permitFresh 是尝试保护旧计划的候选 rely，并未预设其生产真。

apply-captured 若可依赖 permitFresh，能局部证明 c 保持。但来自相邻模块的真实 callback 先破坏 permitFresh，实际已存轨迹的同模型投影第二步破坏前者、第三步破坏 c 保持。其它局部 proof 通过不代表全局 closure；这就是评估不能仅凭每个业务模块看似自洽。另有受控模型替代项，在 foreign edit 的同一个原子 effect 撤销 permit，旧 apply 被禁用，五个非frame义务及一个frame 对闭合归纳安全。该替代是声明模型，尚未修改 Paint；更不保证请求能继续服务（必须另证重算/恢复/拒绝的进展合同）。如果 permit 在两独立可观测写间才清，仍需检查那个界面切面而不能合并。

### 隐藏关系链

独立供应三 bool 控制例：left=false、right=bridge、bridge=false，唯一动作 left:=right；只看 left,right 局部 tuple(F,T) 给坏转移，但它无法延伸到全局不变式。自动提取 [right=bridge,bridge=false] 两个不可兼容因子，将原未观察的 bridge 引入该局部查询并证明安全。其它两个因素由物理 frame 保持。若弱化 bridge=false，局部动作本身完全不变，却取得了合法下述前提与坏后缀，不能保留旧证明。仅查语法读写不能替代这种数学依赖发现。

## 4. 依赖维护：旧证明什么时候还能用

局部 receipt 绑定已资格化语义的实际域、目标 factor、引用 relies、动作完整读取表和**投影到目标支持字段的上下 effect**。两个动作在其它字段上写入不同，只要目标投影/读域/相关前提相同，数学上的该目标保存证明可复用。这不是 full relation equivalence，也不隐藏其它块写入。全局 frame/干扰索引必须使用新版完整可能写集。改变 source 的语义资格后重新核验对应 frame/useful proof bridge，不能仅凭表看似没改转移认证。

维护时从新版已资格关系重新生成干扰索引，复用上面依赖身份完全一致的正向数学证书，其余局部重新求解。若某个仍合法的局部证明依赖其它 factor，其保持义务失效，整体阻断。对旧 lower 反证，不自动跨语义转移：必须重验其实际初值/可达、坏效果、身份与全部中间见证。控制实例如下：

| 变动 | 复用 | 重查 | 状态 |
|---|---:|---:|---|
| 24记录中一条虚拟 false transform 漏清标志 | 47 | 1 | 不归纳，下证 |
| 双记录 remap 成共享 present | 0 | 8（其中4新增干扰） | 不归纳，下证 |
| Storybook 虚拟清 publishing 的两个动作 | 4 | 2 | 不归纳，下证 |
| 撤回 Storybook 公共 guard-held rely | 0 | 4 | UNKNOWN |
| 弱化隐藏 bridge 因子 | 0 | 1 | 不归纳，下证 |
| 24记录共享 gate，撤回组合原子关闭合同 | 120 | 24（另24义务因不再写目标变为frame） | 不归纳，下证 |
| 无新版来源资格 | 不可复用 | 等待 requalify | SOURCE_QUALIFICATION_REQUIRED |

维护实验独立重验新关系剩余全量义务，与局部复用状态相同；表里是复用的证明单元与重做的求证数量，不是经过真实性能实验的节省。未来整系统持续评估的核心是已证明义务的精确依赖、条件与范围可追溯，而非“改了一个代码文件就全部通跑”或“因为以前测试通过就继续相信”。

## 5. 验收、统计及限制

    python3 -B run.py --verify .

保存 certificates.json 与 results.json；重新从同机已验收 interval-policy 与冻结 Rust/Storybook/Paint source archive（固定 SHA）构建模型，独立 checker 重放保存的局部证书和全局 closure；Storybook bounded chronology 额外要求本机 nativeSync.ts 字节与固定 archive SHA 一致，漂移报码，不静默换新版。全部只读源文件；重新生成私有输出使用 --emit EXISTING_DIR。

11项范围验证（真正的源切片与明示组合/反例控制），13组小规模的**完整积独立 oracle**（单/双/三记录缩小 u8、alias/master gate、Storybook/Paint 等），100组随机小有限关系的完整实际声明积核验，每个前状态和 upper/lower 完整写效果独立检查。随机10可证归纳、72真实 lower 不归纳、18未知，与因子引擎一致。14项防错控：漏干扰对、错 alias、遗漏输入、无证初域、下效果不在上覆盖、伪完整世界、伪不可兼容核、上 havoc 冒充下证、借已经失败的 rely 冒充整体等；另证不会因为遇到首个 upper-only 坏例放弃已有真实下证。7项维护实验；多次回放一致。

这一阶段实证的是**可评估的范围如何组织**：对于给定独立性质和明确来源语义，哪些局部块通过 frame 或蕴含得到全称保证，哪些有具体证据否定归纳结构，哪些只存在上界坏例/未闭合实际效果而必须继续 probe 或重建语义。对于没有降低到此语义结构的动态代码、堆别名、外部交互、未穷尽的真实环境、未声明属性及活性，不可给自动评估百分比或无依据的保证。它们应保留显式未知，交下游定向取证/上游细化，而非埋在总评分中。源码只读，私有成果由统一负责人独立验收和归档。
