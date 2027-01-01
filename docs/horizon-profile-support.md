# 定量时域最小商与资格依赖：两个端点及其最小支撑前沿

承接已归档 [horizon-rank]、[invariant-horizon] 的固定图 C/A 时域和 upper barrier/lower witness 双界，以及 continuation-dependency-calculus 的正支撑 DAG；本札记结合固定有限时域查询和接口粒度证明，不重新搜索关系或设计新求解器。新增的是：固定三值时域检索的精确最小表示、共同目标/纤维聚合的端点律、以及在原证据语义不变时跨所有资格 view 的最小「数值＋支撑」对目录。以下例均为纯数学符号例，不增加任何实际源/程序、clock、入口/运行权限。

## 1. 固定时域上，两个端点恰是全部 verdict

固定一份声明源/模型、非空合法入口域、初始上覆盖、动作/控制、环境/响应、身份 world/phase/clock 和独立 prefix-safety 需求。可将入口 x 取为一个**完整资格的条件入口集合**或一个细入口，但须在所有查询保持同一真实/明指模型行为宇宙，不随 H 或证据改变。Hmax=L≥0 为固定最大查询整数，记 M=L+1 作截断 sentinel。对每个 x 和 H=0,…,L，定义当前 admitted 全称安全证存在记 S_H(x)，当前 admitted coherent 下坏证存在记 B_H(x)。二者互斥；其它为 UNKNOWN，且不知道、不具资格或未排除上坏不等于 B_H。SAT 在这里含独立要求的初始化、上迹 coverage、必要非空/offer/响应资格；从空域的数学全称不能替代这些事实。下坏证的世界、初态、需求和时钟也必须真实或明确属于相同条件模型。

关键前提并非只有「H 小时更容易」，而是**当前验收规则已闭合于时域的方向蕴含**：

- 若 H'≥H 有 admitted S_H'，其限制至 H 的相应前缀、coverage、计步和所需资格可以作为 S_H 消费。
- 若 H'≥H 有 admitted B_H，则同一条坏前缀仍是 H' 全前缀需求的反证（不靠虚构后续完成），相应证可被消费。

这是 prefix 目标、适当的 observed-bad/required-offer 事件和同 H clock 的独立证书 transport；不能用于「恰 H 个完成调用的最终返回属性」、动态改 selector、会变化的许可/需求等非前缀单调问题。仅存在逻辑蕴含但 owner 不接受相应证明，也不足以称其当前 admitted profile 满足前提。

定义

$$
 a(x)=\min\big(\{H\le L:\neg S_H(x)\}\cup\{M\}\big),\qquad
 b(x)=\min\big(\{H\le L:B_H(x)\}\cup\{M\}\big).
$$

则 $0\le a\le b\le M$（若 b<a，会在同 H 有 S 和 B，违反一致性）。二者的意义分别为首次**本规则不能保证**时域、首次本规则已证有坏时域，而非真实程序首次崩溃/坏时间或实际最优证明。未知有限间隙 $[a,b)$。若用上一 invariant-horizon 的完整保守上图，C 或 A 各自的 a 为已证首上 barrier 距离截断到 M，b 为独立 admitted 同钟 coherent lower 最短坏长度截断；距离下界和当前反例上界仍按原文资格方向。若原最短值无或>L，截断 M 不区分无穷与较远有限。

**定理1（当前粒度最小充分性）。** 对固定三值标签查询，完整 profile 正好是

$$
 V_x(H)=
 \begin{cases}
 \mathrm{SAT} & H<a(x),\\
 \mathrm{UNKNOWN} & a(x)\le H<b(x),\\
 \mathrm{UNSAT} & b(x)\le H.
 \end{cases}
$$

证明：S 向短时域闭合，故恰是包含首段的区间 [0,a)；B 向长时域闭合，故恰是 [b,L]，互斥使余集正为未知。反向，a 是第一非 SAT 时刻、b 是第一 UNSAT 时刻（无则均按各自 M）。因此任一映射 π 对所有 H∈[0,L] 的当前标签精确 iff $\ker\pi\subseteq\ker(a,b)$；(a,b) 本身为唯一最粗精确分区（至重命名）。若 a 不同，取较小 a 的 H（必≤L）立即区分 SAT 与非 SAT；若 a 相等而 b 不同，取较小 b 区分 UNSAT 与非 UNSAT。没有任何中间状态/路径 ID、时域每点表或实际数值 field 是这类 lookup 的必要输出。若只问部分 horizon 菜单，相应标签核可能更粗；若要原因/第一 OPEN/每条见证/策略/真实精确坏时间，则 (a,b) 不充分。

所有可能的相容截断数值对有 $(M+1)(M+2)/2$ 种（按 a 从0到M，各 M-a+1 个 b），固定细载体的精确类数是其**实际不同**端点对数；不能把组合可能数当作该项目实有状态数。a=b（无未知）也仍须保留切换点：例如 (0,0) 是全 UNSAT，(M,M) 是全 SAT，若只存未知区空集会错误合并。a=0 表示从 H0 即无安全保证；b=M 不表示无实际坏。需要实际最短坏 t* 时，原未截断情况才有同 scope $D^+\le t_*\le D^-$；截断只给相应 capped lookup或已限定的界，不把 M 改写成真实路径长度。

相同 profile 也不证明可执行商：细 p,q 当前均好，原动作菜单{α,β}；p 执行 α 到坏、β 到闭合安全态，q 执行 α 到闭合安全态、β 到坏。全部响应和单步端点均明指固定完整模型，安全/坏后继各自可自环。两入口都有精确 (a,b)=(1,1)（L≥1），但固定标签 α 的后继 profile 不同，故不能在该粒度上精确按动作更新，最短下坏见证分别是 α 与 β。若控制者只见这两个合并入口，且不能观察 hidden p/q，则不存在一个共同第一动作避免坏，虽每个细入口各有安全动作。这正是 lookup quotient、trace/witness、状态身份和策略信息分别需要证据的具体反例。

最小非单调反例：固定确定符号状态0↔1，每步翻转，初态0，需求仅「第 H 步最终值0」。H0 SAT、H1 UNSAT、H2 SAT，不能用 a,b 表。真正前缀需求「到 H 每步值均0」则 H≥1 全 UNSAT。另一种反例是换时域的 source qualifier 只获 H=2 证，但没有资格限制得 H=1：数学目标或许单调，当前 admitted verdict 不一定，须先补方向 proof，不能先压成两个数。

## 2. 独立目标和固定入口纤维的 min：公式的语义限定

设有限非空指标族 J，每个叶 j 是同一 fixed H clock/前缀型需求下的独立全称判断。可为独立目标 Q_j 的全入口（共同历史 universe），亦可为同一 Q 在一个**固定完整**入口纤维 F 各成员上的判断。把本次组合验收规则明确定义：

$$
 S^\land_H=\bigwedge_j S_{j,H},\qquad
 B^\land_H=\bigvee_j B_{j,H}.
$$

目标型组合要求各独立 upper/观察/定义性 proof 都覆盖同一真实合格历史及独立共同 initialization/nonempty/required offers；或每目标有明确 selector 条件、联合规则为这些条件断言。各 admitted lower 若要推联合全称失败，必须其真实/条件模型见证属于该联合命题范围，相应违约的投影和 clock 合格；不要求同一条历史同时违反各目标。此处组合的是独立数学全称命题，不是另一个 ordered 三值 DSL 的短路结果，也不把各自可控策略拼成统一策略。

入口纤维型组合要求 F 是所有允许/声称保留入口的固定完整 roster（含实际初始化范围、成员可用性、所有必要环境回应；已证不可达可显式排除，不是无证假设）。若合同需每成员存在合格可执行响应，须逐成员独立 nonempty/offer，而不能以其它成员的一条好 history 替代。任何下坏成员须真的属于 admitted 初态及原完整合同；仅 proof-side 上候选不构成它。F 若为空，min 的代数单位元 M 并非自动得到非空 service。合法入口观察仍需 actual authorization，proof-side 纤维可用于验证但不自动成为可执行准入条件。

**定理2（聚合）。** 在这两个组合 recipe 下

$$
 (a_\land,b_\land)=(\min_{j\in J}a_j,\min_{j\in J}b_j).
$$

证明：S^∧_H 当且仅当 H<a_j 对所有 j，等价 H<min a；B^∧_H 当且仅当某 j 已有 H≥b_j，等价 H≥min b。因为同一非空族逐个 a_j≤b_j，联合亦 a≤b。由此 min 在层级组合中结合、交换、幂等，得到多个 goals×入口纤维在同一资格条件下的共同 profile。注意幂等是逻辑重复同一断言/域，不是重复调用事件消失，也不保持见证次数。若加入联合专有推理可补足逐目标/成员某些缺证，这两个 min 只描述**指定组合规则**的精确输出，不是所有可能联合证明的理论上限。如已发布的 multi-goal 定理，各目标可用不同精确度 upper，不需要伪造共同联合观测表来证明此逻辑合取。

不适用例：

- 要找**同一**历史同时违反两个目标，则存在性需要真正 joint lower，不是任一 lower。两完整 histories h1,h2 分别仅坏 Q1、仅坏 Q2，各 b_i=1，联合全称在1已被反驳，但「存在同一条全坏」并无 witness。若目标是逐历史析取，也不能按两个独立断言合取的 min。
- 若输入纤维随着 H、source、实际控制权限或目标 phase 改变，J 不固定；删除一个被反证的成员可以使 b 变晚、a 变长，却是变更声明的 scope，不是证据单调性。不能称原全域 guarantee 改善。
- 若只要每世界各有可行策略，两个 goal 的 strategy 值各自 SAT 仍不意味着统一 action 满足它们；必须先有原固定统一策略与实际环境覆盖，才能将该策略下各全称结果聚合。

作为可表达的安全区，固定 authorized observation partition O 后至少需每一 fiber 满足上面的全称域资格。对已合格完整非空 fiber F，$a_F$ 正给 F 内统一可承诺 horizon（至 a_F−1），$b_F$ 给 F 内首有已证反证 horizon（不是每个成员都坏）。按 H 取 $\{F:a_F>H\}$ 并映回入口，得到原 proof-relative safe set 的最大 O-saturated 子域；若 guard 目录不能实现全部标签集合，另在被允许目录中取可表达子域，不能从 min 生成实际门控授权。

## 3. 两类 C/A 时域与 OPEN

分别定义 C_H「至 H 步安全且所需尝试资格」，A_H 另需 H 边界下一机会资格（不执行下一命令），沿 invariant-horizon 的独立 clock 语义。若两者原 action/response/目标前缀一致，且 admitted proof/坏前缀 transport 都保持

$$
 C_{H+1}\Rightarrow A_H\Rightarrow C_H
$$

（坏证方向用相应反证 transport），则可把两查询**序号**交错 $p(C_H)=2H,\ p(A_H)=2H+1$，p∈[0,2L+1]。由蕴含链和 admitted closure，SAT 前缀、UNSAT 尾部；用一个 p-profile $(\hat a,\hat b)$，sentinel $2M$ 即精确压缩两序列。它只是在同一声明协议下的查询序，不是一拍物理时间、也不是把 attempt clock 改成 completed method clock。对 e=a 或 b：

$$
 e_C=\min(M,\lceil\hat e/2\rceil),\qquad
 e_A=\min(M,\lfloor\hat e/2\rfloor),
$$

证明：第一偶数、第一奇数查询序达到阈值恰由上取整和下取整得到，超过各自 Hmax 截断为 M。所以 $e_A\le e_C\le\min(M,e_A+1)$。a 的跨 C/A 单调可来自完整固定上规则；b 的跨关系需独立 admitted 坏迹/offer 反证 transport，不能因逻辑名称相近便支持。若两 clock/目标不同（真实 method completion vs观察 prefix，异步 pending 的 return 未定），各自保 profile，禁止用此公式把一类未知变成另一类已完成。

例：p0 当前好，但第一步 offer/响应尚未证。单位**声明机会**钟下 C0 SAT、A0 UNKNOWN，下一步 C1 UNKNOWN；$\hat a=1,a_C=1,a_A=0$，若无下坏则 $\hat b=2M,b_C=b_A=M$。若独立确证此必需 offer 被拒/不存在并符合原需求的坏定义，才可有 A0 的 coherent violation 并据合同 transport 到 C1，届时 $\hat b=1$，这不是从 OPEN 得到。若实际 source OPEN 在方法内部，未知完成钟，仍须保首已证 prefix 和相位；不能将 C 的 L 或查询序 p 当完整方法实际钟，更不能生成伪 terminal 边。

## 4. 增证的双向单调，数值相同时身份并不保留

固定真实/明指模型语义、完整初始化/required/phase/clock 和目标不变。若当前有效证据目录 E⊆E'，每份原已获证的 safe-prefix 与 coherent bad witness 仍可合法消费（或者通过明确方向的重新资格保持其命题），允许新增支撑，则

$$
 a(E')\ge a(E),\qquad b(E')\le b(E).
$$

直接因为每个旧 S_H、B_H 仍成立。保持旧 upper 的规则若用更小但真实完整上图和更强 G/c qualification 也满足同条件（invariant-horizon refinement 定理）；新增 coherent lower 另保持旧证。单纯观测类数增加、删掉未知上边或取新角色读数不一定满足这个前提；尤其 source/owner/clock/完整门槛、目标增权或 selector 收缩则已改 scope，不能按此单调。若 E' 不是原事实票的补充，而撤回另一个原资格，也没有一般两端点方向。

纯撤回 E'⊆E（不另增加证明，固定正支撑演算）给反向 $a(E')\le a(E), b(E')\ge b(E)$；但可能只改变一个、两个都不变（替代支撑）或撤回旧具体 witness identity 而数值 b 不变。失去全称证不证明 BAD，失去下坏证不证明安全。若把 withdraw source branch qualification 误为删真实行为，可能造出看似上界变小、a 错误增大的假象；应该保真实上覆盖或明确 OPEN，使旧无法消费的保证撤回。若实际允许行为集变了则要 source/semantic transport，另比。

因此每个 x 上的 info-strengthening 顺序可写 $(a,b)\preceq_e(a',b')$ iff a≤a' 且 b≥b'（两对均合法）。它不是状态粒度序，也不能只用未知区包含（resolved 空区仍要区别已判好/坏的切点）。论 proof profile quotient 自身，增证后的分组也**不一定细化旧分组**：两个入口原均 (0,M)，只给 x 加证到(2,M)则拆组，再给 y 同证到(2,M)又合组。每成员证据单调，但 kernel 可先变细再变粗。故旧 quotient 不是不受维护影响的可执行关系。

## 5. 数值 lookup 与局部依赖的最小跨-view 表示

仅保存 (a,b) 无法做资格撤回。承接 continuation-dependency-calculus 的固定正支撑 DAG：令 E0 为有限的独立 typed qualification 票宇宙，每票已绑定语义/phase/identity/clock/原 owner 等；以下 E⊆E0 是允许的当前 view，每个规则的所有消费前提及 roster/coverage 都在其 support 或已明确固定不变的独立前提中。目录 soundness 已独立核验，禁止循环自授权。不要将同名票、旧 receipt 值或缺证当成当前票。固定有限 proof catalogue 可以直接给安全/反证 alternatives，也可由已有 DAG 展开；以下相对于该目录论完备，不声称判定一切真实程序语义。

对某同 scope/目标和时域，记安全 proof catalogue $\mathcal P$ 的成员为对 (S,v)（支撑 S⊆E0、已证最大到 v−1 步安全的阈值 v∈{1,…,M}）；反证 catalogue $\mathcal N$ 为 (S,t)（独立 coherent 下坏见证在 t∈{0,…,M-1} 时成立）。每项均对相应 S 有真实/明指模型的方向性 proof（非自报数值），目标较短/较长时域按 §1 的 admitted closure 派生。可把真正不同规则但完全相同 (S,v/t) 暂合并作**数值**选项，具体 receipt/witness identity 另存。

$$
 a(E)=\max\left(\{0\}\cup\{v:(S,v)\in\mathcal P,\ S\subseteq E\}\right),\qquad
 b(E)=\min\left(\{M\}\cup\{t:(S,t)\in\mathcal N,\ S\subseteq E\}\right).
$$

这是比较所有已 admitted alternatives 的数值端点，不要求目录之外的证明不存在。若安全阈值在某组合由多个 premise 联合产生，把已核验组合规则的 support union/新阈值作为目录项或现有 DAG 的等价推导；不得不计未记录的条件。非法或相冲突 view 不在可用域中（不能凭错票使 a>b），实际证据资格逻辑优先。

### 定理3（时域值与支持集的 Pareto 前沿）

安全项 $(S_2,v_2)$ 被 $(S_1,v_1)$ 支配，若 $S_1\subseteq S_2$ 且 $v_1\ge v_2$；反证项同样支持包含但 $t_1\le t_2$。去重、删除严格被支配项，得到两个带时域值的最小前沿 P*,N*。

1. 在**任意**同语义合法 view E（含撤回）中，前沿给出的 a(E),b(E) 与原目录完全一致。证明：若被支配项当前 usable，支撑更小的支配项同样 usable 且值更强；沿有限支配链有一个未支配项达到不弱值。另一方向前沿原是目录子集。
2. 若要求所有 E⊆E0 的数值查询（形式上把票开/关独立；且这些 view 均合格），此表示在上述「support-set＋数值阈值」型正目录中不仅不冗余，而且**唯一必要**（忽略同对的重复及默认无效值0/M）。对一个未支配安全项 (S,v)，取 E=S，此时 a(S)=v：若有另一项支撑⊆S、值≥v，除相同项外与未支配矛盾。任何同型目录精确替代必须在 S 启用一项 (T,v)，T⊆S；若 T 真子集，则原 a(T)<v（否则已有原目录支配），但替代 T 会给 a(T)≥v，矛盾。故 T=S，原项必要。对反证用反向 min 和原 b(T)>t 同证。由1和逐项必要得结论。对于只允许某些相容 view（例如两票必须共同出现），1仍成立，2的必要性/唯一性可能不成立，因为证明用的 E=S 或 T 可能不合法；应明确相对于允许 view 的语义同值判据，不能因此认为整个原宇宙的独立撤回试验已可实际进行。
3. 这是跨 view 的**数值**最小正目录，不是所有编码的最小字节或算法复杂度。若多份独立证明有相同 (S,v/t) 但不同 witness/authority/receipt identity，不能以本定理删其物理证据或省略消费者的 actual receipt binding；可只在数值投影中去冗余。支撑的真实依赖必须完整；不能把缺 source/覆盖票的旧 proof 拆成多个假独立项。

与旧单固定命题 antichain 相比，带一个阈值的 (S,v/t) 可同时精确回答全部 H 和允许的 evidence views，无需各 H 重存一份支撑目录。也可用现有 DAG 不展开这个前沿（前沿可能很大）；不做任何运行/复杂度实测主张。

### 组合与局部失效

如果 §2 的共同目标/纤维条件已资格，组合的安全 alternatives 可取每个被要求成员的一项（其完整 support，加上共同 coverage/非空等联合守卫），各支持须能在同一联合 scope 中同时 admitted（含共同守卫/各成员 embedding 的独立资格），组合支撑是并集，阈值是各 v 与所有共同 coverage/nonempty/offer/embedding 等守卫可独立保证的阈值的 min；或逐项独立证全部守卫在所取到的 min v−1 时域内有效。仅成员 leaf v=4 而共同守卫只到 H=1（阈值2），不得签发 v=4。反证 alternatives 是各成员可在该联合命题中消费的坏证明并（各自额外的独立同 scope/目标 embedding support 不可漏，且须在该具体 coherent witness 的确切坏时域 t、同一声明钟及角色边界有效，不可只凭 token）。证明：所有成员各有同一 H 的安全保证 iff 有一组合法 alternatives 的全部支撑启用且所有成员与共同守卫的相应阈值均>H；坏则任一在其具体坏时域和同一钟上具有正确联合 embedding 的合格反证即可。对组合目录取定理3的支配前沿仍精确。这只描述指定独立组合 recipe，如有新联合推导需另加真的 support 和阈值，不可自造非空 support。若某成员没有正阈值 proof，其组合安全前沿为空（a=0），不能删除这个成员来维持原全称结论。

当共同守卫已独立覆盖整个所论时域且下证 embedding 合格，或已将其有效阈值与绑定纳入各相应叶端点后，数值 aggregation 已给每叶 (a_j,b_j)，上层用 min。精确聚合端点的独立局部验收：对任一 k，$\min_j a_j\ge k$ 要每个叶 a_j≥k，$\min_j a_j\le k$ 只需某叶 a_j≤k；b 的数值比较同。故仅保存达到最小的那个叶不够支持原 universal safe threshold，要全部覆盖的 threshold proofs；相反发 UNSAT 只需一个当前 coherent witness，但要声称当前 admitted 最短 b 还需完整 admitted 下证目录的**无更早值**核对，而非一条随手选的坏迹。变动叶若仍在旧 min 或以上，且有某未变化的旧极小叶/新的极小端点可独立核对，可保持该数值；若仅更换达到 min 的实际叶/证书，消费 numeric port 可不重算其数值，但 witness 和 receipt 依赖必须重绑。新增/删 roster member 要更新整个 aggregate 的完整名册资格，不能从旧 min 值未变跳过；未闭合成员留在原声明范围内 UNKNOWN（其原因分列）。

对一个固定前沿中的纯叶资格变化，只有支撑与 $\Delta=E\triangle E'$ 相交的项可能改变是否可用。撤回时若至少一个达到原 a 的 support 仍有效，则 a 保持；若原 a>0 且无任何达到该值的有效替代，a 必下降（新 E'⊆E 无更强可凭空进入）。b<M 的增大有同样判据，默认0/M不变。增加时只有新启用、更强阈值项能改变数值；其余不变。这是精确 numerical dependency locality，而非完整 proof issuance：具体 receipt selection、未受影响的上游真实消耗端口、固定规则 DAG 及独立 source/currentness/membership 仍由已有依赖 owner 核对。即便数值 unchanged，也可能有人依赖刚失效的特定 witness。

## 6. 小符号反例与验收量

作一个声明 horizon L=5、M=6 的同语义条件模型。票集合{p,q,r,s}，全称备选 (support,threshold) 为 ({p},2),({p,q},4),({r},3),({p,r},1)；最后一项被首项支配。坏备选({s},5),({r,s},4),({p,s},5)；末项被首个坏备选支配。假定各规则真实合格，且语义确有到3步为止的普遍安全及4步的一个坏前缀（再在5步的另一坏前缀也合格）；声称5的 witness 不需最短，前面所有 safe proof 均不与真实坏冲突。这里仅作 support 演算的相容声明，不是实际源行为。

| 当前 E | a | b | 结果（H=0…5） |
|---|---:|---:|---|
| p,q,r,s |4|4| S,S,S,S,B,B |
| p,r,s（撤 q） |3|4| S,S,S,U,B,B |
| p,q,s（撤 r） |4|5| S,S,S,S,U,B |
| p,s（均撤 q,r） |2|5| S,S,U,U,U,B |
| p,q,r（撤 s） |4|6| S,S,S,S,U,U |
| ∅ |0|6| U,U,U,U,U,U |

S/B/U 为 SAT/UNSAT/UNKNOWN。各数由 max/min 原目录与定理3的未支配项独立手算吻合。撤 q 只损失全称阈值，撤 r 只失更早下证；撤 s 虽真实存在坏但当前没有 admitted bad witness，B 改 U，不得改称安全。若再增加一份独立 ({r},4) safe proof，则在 q 被撤时仍可保持 a=4；数值替代还须新的 receipt，不能强称 q 原证明依然有效。

再有两个同语义目录 E0={p,q}，在全 view 安全阈值均4且无下坏：目录一仅 ({p},4)，目录二仅 ({q},4)。二者 (a,b) 同为 (4,M)，任一 H 当前 verdict 无差；撤 p 后一者 a=0，另一者 a=4。对固定 horizon 的最小商是数值对，但对未来证据操作的回答必须保留 pivot support（或等价的函数信息），这是定理3独立动机。类似地，若删除坏见证 w1 仍有同长度 w2，b 不变但原 witness identity 消失。

**最终接口层次**：当前固定 H−scope 的三值查询只需 (a,b)；已资格且共同 clock 的独立全称合取/入口纤维以 min 精确组合；允许跨 evidence-view 查询，保留两个带阈值的支撑前沿或等价现有 DAG 端口；要连续行动、具体 witness 或未来不同需求，则另用 interface granularity 的强/弱关系条件、coherent lift 和 source/clock/owner transport。不要将 quantitative profile 的最小商当可执行的 Markov quotient、实际对象标识或证明票的授权门槛。

原模型 source/actualRuntime/真实并发资格均未改变；此为静态数学证明和小符号手算，不运行代码、源、工具链或新实验，不创建新公共 owner。
