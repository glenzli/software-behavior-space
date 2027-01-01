# 从一次异步观察到同一 invocation 的终态：精确切面与继续义务

固定归档 Storybook Stage27 的条件源入口、支撑和历史夹具观察。推导与[分相位角色/上下界]相容的数学组合规则，仅对声明条件模型；不执行实际源码、测试、parser、current checker、native 或测时，不提升真实 invocation 的可达/时钟/liveness。

## 1. 具体对象：观察完成不等于源 Promise settle

原 book2 closure receipt e23c99d0…，真实历史源码切面 outer promote lines916–927，key helper271–273，captured key、add919、await921–923、finally delete925；绑定同 store/key 的声明条件。固定直接 site1171 的 lexical ABSENT current callback、automatic=true，附加分析入口 busy=false（不是已证真实调用始终可达或免费），hasCurrent=false。其它声明域 mounted/enabled/invalidated 三 bit、current yes/no/throw（不用仍保留）、translate两值、delivery三值，共144个赋值。controlled contract 还依赖一次回调的控制 stub、标准 Set 和无外部同键写入/host fault 等条件。

精确旧 source rows 及独立 oracle 的算术（零基，site1171 scope）：

| row | weight | observation/result | held | delete | 源 Promise terminal 已在观察时出现 |
|---:|---:|---|---|---|---|
| 0 |36|veto|false|yes|yes|
|11|18|veto|false|yes|yes|
|12|3|pending|true|no|no|
|13|3|success|false|yes|yes|
|14|3|delivery-error|false|yes|yes|
|15|9|veto|false|yes|yes|
|22|72|translation-error|false|yes|yes|

权重来自独立声明赋值：translate throw →72；其余72中未 mounted36、mounted且未 enabled18、前两位合格但 invalidated9；最后9组三种 delivery 各3，unread current 轴保留。七 slot、五 distinct visibility classes；144是条件输入赋值数，不是 actual invocations 或概率。所有144个有完整一次观察（gap=null），settled141/pending3。原 observe action 的 pending 被编码 kind=return，仅表示外层**观察命令**结束，源 Promise 仍 suspended。只可记 observed ordinal1；settled141 的 terminalObservationOrdinal=1 表示该次观察内已经见到 terminal，不是源 Promise completion clock1 或真实耗时。pending3 的 source target terminal ordinal null，已知前缀本身不是 observation-U 或 SOURCE_OPEN。它缺的是以后同一 invocation 的完整续接证。

## 2. 通用切面定理：精确 continuation relation，终态目标独立

固定 source/version/world contract、初始化载体 $X$、需求和目标 clock。对一个声明输入 $x$，令 $R_x$ 是该语义下的完整尝试历史集合；若需求讨论 eventual completion，历史应为合法 maximal 执行（包括真正永久悬挂/非终止），若采用有限 deadline，则是该时域的合法 maximal/截止历史。不能将任意中止分析的短前缀默认判失败，也不能删真正未完成行为。OPEN 只是关于这集合的未闭合证明义务，不是凭空造的执行元素。

固定第一次观察 cut，令 $P_x$ 为 $R_x$ 中实际能够到达这个 cut 的完整身份前缀。前缀 $p$ 的实际继续集合

$$
 E_x(p)=\{\,v: p\star v\in R_x,\ {\rm firstCut}(p\star v)=p\,\}.
$$

$\star$ 是**真实合格的有序拼接**，不是可交换的事件并。它要求同 source/scope、world、invocation occurrence、owner/epoch/location/key、gate 角色、时序、可用环境续接及前缀到 suffix 的共同细历史；含后续环境效果的全装饰端口。$v$ 含剩余 maximal 轨迹，包括可能未 settle 的延续（根据需求 clock），而非仅枚举已见成功返回；若 cut 已见本目标 terminal，则截断后的目标历史用空 suffix。原待验证历史中从未至观察 cut 的所有路径另记 $N_x$。依完整历史的定义有

$$
 R_x=N_x\;\sqcup\!\!\!\bigsqcup_{p\in P_x}
              \{p\star v:v\in E_x(p)\}.
$$

不交性来自 first cut 及完整身份；$p$ 真已属于 $R_x$ 的可达 cut 时其实际 $E_x(p)$ 非空，但**独立观察行不能证明特定 terminal suffix 非空**。

**定理1（目标及条件强度）。** 令 $C(h)$ 表示原所请求 invocation 在声明时域内真正达到语义目标完成（不是证据旗；未证明 C 不等于证明非 C）；令 $G(h)$ 表示在目标时点、原义务身份下的 release 条件（文字/类型/ordered effect 及 holder 约束均固定）。记 $A(h)=C(h)\land G(h)$，$S(h)=C(h)\Rightarrow G(h)$。这些式子论明确的好目标集合（要求合格的 G 真）；若终态观察为 U，则未证 G 真也不等于有 BAD 见证，须保留未决，已证非 terminal 的具体历史上 S 的条件部分可以不进入，OPEN 不等于已证非 terminal。若上述分解精确，则对所有必需 x 的非空、全部尝试完成且 release 保证当且仅当

$$
 \forall x:\quad R_x\ne\varnothing,\quad
 N_x\subseteq A^{-1}(1),\quad
 \forall p\in P_x,\forall v\in E_x(p): A(p\star v).
$$

若只要求「所有真的终态均 release」，将 A 换 S；这种 safety 可在某个非空的合法悬挂执行集上成立，却不能推出存在任何 terminal，更不能推出 liveness。若需求还要求每个 reached prefix 有可达终态，则必须另证 $\forall p\,\exists v\in E_x(p): C(p\star v)$；可能终态也不推出全部延续都会 terminal。若原需求只以 observation-ready 报错，pending 可成为合格 BAD，但这不是 eventual-completion 的反例，除非需求把此 observation 明确当 deadline。

证明：精确历史分解后分别对不交域取全称；任一坏合格历史落在 N 或唯一共同前缀的 E 内，反向亦成立。非空证明独立，不从 \forall 的空域偷得。对存在反例同理用析取和同一共同前缀下的存在 suffix。若 N 未被覆盖，条件结论只属于已覆盖切域；不能把从未观察到的实际历史删掉。对全部执行的保证不以「一定发生此特定观察」为逻辑必要条件（N也可独立证明安全），但从此 cut 的证明 alone 推全体需要处理 N。

**可校验上下界版本。** 构造 $P_x^-,P_x^+$、逐细前缀的完整 suffix 上关系 $E_x^+(p)$ 及 independent complete-attempt/terminal/时钟 cover，以及 N 的独立上覆盖。若对所有上候选前缀、其可允许的 suffix（含非完成可能）、N 的覆盖均可证 A，并有每个声明输入非空证，则得到原固定目标的条件 SAT。upper 中 spurious prefix 可经独立不可达证排除；否则不能隐藏或假定其完整。若只证明某些 suffix 存在或只覆盖 terminal 响应，则最多给相应存在或 terminal-conditional safety，不给全部完成。下界 BAD 须是同一 p 的真实合格 suffix、源身份/时钟/effect 与世界联合 lift，即便其他 upper OPEN 可仍给这一反例；两个分别有 lower 的局部元素不保证共同路径。若 new extension 只有 abstract upper bad，则是候选、不是见证。没有足够的 continuation cover 时保留原 p、已知观察/前缀时钟及 OPEN target。

在输入聚合层可保留 exact per-prefix 判定 $V(p)$（非空、coverage/terminal property、诊断/钟按目标的 output）。一个细化分区相对于固定需求无损的必要充分条件是这些已需精确输出在每个组内恒定（等价 $\ker\pi\subseteq\ker V$，再保存成员身份/权重）。若只欲安全证明，可合并所有 possible suffix 的**联合**上支持同时保留 prefix 义务绑定并取全称；它可能更保守，不能制造共同 lower。若要用一个代表 continuation 供每个实际组成员使用，另须逐纤维证明共同历史可提升及需求/计步/读权保持。单独的 pending/held 和终点 “free,delete” 边缘 readouts 不给出此条件。

## 3. 可复用的局部 release 规则（必要/充分的前提）

Storybook controlled isolated Set 中一次已进入 reservation 的义务可记 $\iota=(owner,epoch,K,invocationOccurrence,addOccurrence)$。只在同一资格域且无同键干扰/再入时定义 obligation debt $d_\iota\in\{0,1\}$：匹配本 invocation 的 add 产生1，之后匹配同 $\iota$ 的 finally delete 消耗1；其它 qualified effects 不变。不要把任意同 key 但不同 holder 的 delete 当本义务 discharge。

对可组合 prefix p 与 continuation v，debt 由装饰事件逐步更新，因此

$$
 d_\iota(p\star v)=d_\iota(p)+\Delta_\iota(v;p) .
$$

这里 $\Delta$ 是沿同一细绑定已证的净变更；若允许不匹配/重复 delete、同键重新获取或外部 writer，必须重新定义并核对 actual transition，不能继续用这个二值简化。对本次单次注册、无再入/no-other-writer 模型，initial free，然后匹配 add，故对于已有 gate 的 pending cut，$d_\iota=1$ 且 held=true。已见 settled 的 qualified prefix 已含后续匹配 delete，$d_\iota=0$、held=false。对原 release 需求（同一义务 discharge、该目标边界处 holder free、对应 ordered delete event）：

- settled p：若原证已完整到目标且保持 observation/holder/effect 资格，直接证明，无须再执行 continuation。
- pending p：若有合格 terminal suffix，则 release 当且仅当 suffix 将此债务清为0，即 $\Delta_\iota=-1$；在单次注册、唯一匹配 delete、无干扰的限制下这与终态 held=false 且含本 invocation 的后序 delete 等价。若对所有可能 terminal 延续都证该条件，则有 terminal-conditional release；若再证所有声明尝试必有对应 terminal，则导出全完成 release。非终态无义务释放证明，不能用 prefix1 替代 terminal clock。

一个**充分的实际待证明续接合同**：自同一 p 已进入 gate/held 的前提，独立证同一 captured Set/key、gate Promise 与 waiting invocation 身份；合法后续 delivery fulfill 或 reject、callback/await 语义和后续调度/异常 resumption、finally 正常 delete 的完整标准响应、无 host fault/其它写入/重入和目标 terminal 可达；且这些条件覆盖所声明的全体 suffix，而非只存在某一顺利运行。由 try/finally 的已资格化有序 phase 规则，匹配 delete 在终态前耗尽唯一 debt，并保持 free，终态 release 成立。如果 delivery 永远 pending 是合法实际延续，则上述 terminal 条件仍可能成立但不能给全完成 guarantees。若允许后续观察间隔内他人再次获取同键，则「本义务已释放」与「观察时全局 key free」是两个不同需求，须独立 frame/obs timing。

已归档 row12 的 prefix 含 has/add/t.stale/invoke/callback/callback.yes/gate，无 delete。rows13/14 的独立 declared 初始 delivery 分支已证在其**自身**世界完成、出现 delete；并未证明从 row12 的当前 Promise 改为后来 fulfill/reject 合法且同一细历史延续。上节充分条件的独立续接证尚不足，不把 delivery=初始输入的静态选择篡成已获证未来事件。对未来真正需要 eventual guarantee，关键补证是该 joint seam 和非终止覆盖，不是再读取已知 held。

## 4. 无 joint continuity 的最小反例

两个 separately reset fixture worlds 均让相同字符串 K 注册，观察均为 pending/held=true；各自有不同 invocation/epoch 义务 $\iota_a,\iota_b$。另一批独立 fresh runs 收录两条 settled/free、event delete K 的 suffix-shaped history。观察与终态两侧的可见字面数据及权重完全一致。两种相容叙述：
- 情形 I：有独立 same-world continuation 证，分别为 $p_a\star v_a$、$p_b\star v_b$，每个 v 消耗自己 $\iota$，真实相容执行全 terminal；
- 情形 II：实际 $p_a$ 永远 pending 或 continuation 尚无资格，$p_b$ 可以 terminal；另一次 fresh reset invocation 的 terminal observation 有同样 visible free/delete K，不能作为 $p_a$ 的续接。观察和 terminal sample 的公共边缘不变，但「$p_a$ 原调用完成释放」不能证明，甚至可为假。

即使前半/后半各自有完整记录，共同关联仍缺。若交换两个 terminal-local histories 的 owner/epoch/gate 绑定，两个读数仍相同，却不再是允许的真实 $\star$。最小裸例是一次 pending+一次 separately reset settled：同 key/held/deletion 并不能证同 invocation。已证同一 p 的下界坏续接必须避免这种错误，upper 为保守评价可包含 spurious continuations，只不能当实际见证。此例是数学相容性反事实，不是指控 Storybook 实际遗留 key 或永远挂起。

具体归档历史：同 public guard 有 records11,12,13,14,15,25（15/25 同输入不同 archive records，五个 distinct input）。record12 pending、13 fulfill、14 reject 分别 reset，并无跨记录的真实 invocation/Promise/gate occurrence continuity。原 native fixture 在 pending 分支复制 prefix、gate.resolve()、await done、检查 held=false，随后返回原 prefix。成功旧 harness 断言可作为其受控 drain 的有限 coarse 证据，**并非完全没有历史信息**；但 archived returned record12 不携带该后段同一世界的具体 terminal result、ordered delete journal/identity 和独立 terminal clock，也不证明任意真实环境会如此 delivery。不能从13/14 拼出12的精确终端 receipt，不能取 fixture drain 当现时真实执行证。

## 5. 独立 oracle 的保证等级与精确缺口

原7 slots/144赋值上：
- observation-hold-protocol：144 PASS/SAT，只证当次观察的 phase/holder/events。pending 是正确的已完成 observation，不是违反本协议。
- must-be-settled-at-observation：141 PASS/3 BAD/UNSAT，明确要求此次观察已见 settle。该三反例只属于 H=1 observation clock，不能推实际 Promise 永不完成或超任何未声明 deadline。
- all-terminal-release-targets：141 PASS（已见 terminal+delete/free），3 OPEN_CONTINUATION（观察 ordinal1、target unknown）、UNKNOWN。就条件输入的已知目标覆盖而言141已证，另3尚待独立续接；可能完全合格的输入数不超过144，不虚构各未知结果或宣称上下极端在共同世界可同时取遍。不能排除 pending 以得到全域 SAT。新 proof 若只证 eventual terminal release 的 safety（非空可能性/进度未证），也不是此强完成目标。
- opaque-invoke 改变外部响应资格：同 public guard 72处 translate-ok 止于 events has/add/t.stale/invoke，gap=invoke，仍无完整观察，72处 translate-error 完整 release。缺的是 observation/source closure 而非已到 gate 的 continuation；不得借 controlled row 或将其升成 pending ordinal1。旧 project 应拒绝 OPEN_RESPONSE_SET。opaque-current 在独立 ABSENT current callback 的 guard 内144个相同 observed outputs，仍不同 contract/scope，只有独立语义 transport 后才可复用证，不以相同结果直接回填。

如未来取得同一 pending invocation 的完整有序续接与相位终态资格，才可逐点复用原 p、evidence/clock 及 obligation identity 并计算 Terminal goal。新增相位/clock 是独立目标；若新时钟有两段共同计价合同方可相加，否则只保存事件次序与已知 observation 前缀。没有任何物理耗时、调度公平/等待 deadline、生产用户可达或跨实际 source 并发保障。

原 artifact：固定独立计划/EXPECTED/SUMMARY manifest66d28d220dd0e868e54c0ac6c6b1f22cf767c3f86799718d3a190165965154bd；原 receipt/evidence/native 及分相位规则 live pins另列。以上公式和例子不运行任何 checker 或实际源码。
