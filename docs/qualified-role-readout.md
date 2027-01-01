# 分相位的有资格角色与联合需求读出

**数学研究札记。** 本文提炼固定已资格化行为上的需求读出规则，不提供新的源前端、运行语义或当前源码资格。源关系、需求、相对商与证书的基本对象见[核心规范](sbs-core-spec.md)。下面的归档例子分别是原条件关系、独立声明的证据反事实或合成语义；对真实运行的覆盖、完整调用、共同世界、控制权与并发保证不得从这些模型直接推出。

## 1. 角色不是无条件可读的字段

固定已核验作用域 $\sigma$ 和证据视图 $I$。作用域包含源码及语义版本、独立声明载体、输入/行动身份、环境和权限、时钟/退出边界；有状态时还包含 owner、代次、位置及共同世界。令 $X$ 为保留身份的合格细行为记录集，函数式完整条件案例可用一个记录对应一个声明点；非确定响应必须区分同一点的不同共同细响应/迹，不能声称每个响应或重复出现就是一个新独立输入。尚未关闭的尝试及前缀另列，不因缺少终端记录而从声明名册删除。

对已进入的相位 $\phi$ 与角色 $r$，可将合格值端口写为

$$
  (D_{\phi,r},t_{\phi,r},\Gamma_{\phi,r}),\qquad
  D_{\phi,r}\subseteq X,\quad
  t_{\phi,r}:D_{\phi,r}\longrightarrow V_r .
$$

$V_r$ 是明确的类型；$D_{\phi,r}$ 是在该相位**已证有定义、可观察**的域，$t$ 是其精确表达（可为守卫参数项，不要求枚举）；$\Gamma$ 绑定源/相位/类型/观察及值规则的当前证明。三者须随同一细身份关联保存。已证明字段不存在的区域另有缺失原因及资格；单凭不属于 $D_{\phi,r}$ 不得断言字段不存在。故至少区分：

- VALUE：合格值；
- ABSENT：已进入相位且已证该字段不存在；按获准监视器规则产生缺读诊断；
- UNQUALIFIED / REFINEMENT_REQUIRED：缺语义或观察资格，与证明实际字段不存在不同；
- PHASE_NOT_ENTERED：未进入此读（包括短路、未完成目标），既不是有值也不是一次 U 读。

独立名册中的 selector、offer、target complete/first OPEN、已证 prefix clock 及 target clock 是门控信息，不由 $t$ 是否可化简成常量倒推。Python 合格 RETURN、RAISE 均是声明的完整退出：RAISE 并非 OPEN；未声明的 handler 不随之获证。TS 的 helper 退出不是外层调用完成。Wave reset 完成不等于 collect 完成。[合成 C++ typed AST](clang-statement-fixture.md) 仅具方法体语法与独立合成 primitive 合同；其 TU 没有 reset/caller，任何 reset、下一调用 offer 或额外完成钟均需另一合同。

**值支撑不等于证明支撑。** $t$ 的自由变量决定可怎样算值；$\Gamma$ 包括守卫、响应/异常、完整 footprint、receiver/lifetime、环境和时钟等前提。若某证有明确的多个独立支撑集合 $A_1,\ldots,A_s$，只在至少一个 $A_j\subseteq I$ 仍为有效证据且作用域不变时保留该证。撤销证据之后，需要重新判定 $(D,t,\Gamma)$ 的可用性与完整目标；旧常量项至多仍是“若该目标完整则值如何”的条件表达。没有被独立证明的支撑分解时，不能根据未读取某字段猜测旧整体源证与失效前提无关。源码或真实语义、环境改动时需要另证关系/迹 transport，不能以值恰相等作为权限。

## 2. 有序三值前像及增量接续

固定同一独立需求中允许进入终端监视器的域 $C\subseteq X$。未选择、缺必需 offer、OPEN、未进入后续目标等行为在门控名册中单列；它们绝不被当成终端 F。对一个已获准谓词 $P$，记其在 $C$ 上的精确分区为 $T_P,F_P,U_P$，其中 $U_P$ 带有原 native 第一缺读诊断。拒绝未支持语法和源资格缺口仍须分别显式保留，而非统统转成 native U。

**命题1（有序合取的前像）。** 定义 $P\mathbin{\land_{\mathrm{ord}}}Q$ 为左到右、遇已知假或未知便停止的合取。整个需求须先通过其语法准入；随后只需在 $T_P$ 上校验 $Q$ 被进入的读及资格，并求其相对分区 $T_{Q|T_P},F_{Q|T_P},U_{Q|T_P}$。则

$$
\begin{aligned}
T&=T_{Q|T_P},\\
F&=F_P\sqcup F_{Q|T_P},\\
U&=U_P\sqcup U_{Q|T_P}.
\end{aligned}
$$

若 $Q$ 已有整个 $C$ 上可合法求值、读/诊断时序不变的精确前像，也可写 $T=T_P\cap T_Q$、$F=F_P\sqcup(T_P\cap F_Q)$、$U=U_P\sqcup(T_P\cap U_Q)$。这只是限制已合格的独立前像，不授权实际读取未进入的区域。证明：原 $F_P,U_P$ 上立即停止，只有原 $T_P$ 进入右谓词；三个集合两两不交且全覆盖，第一缺读及实际读/跳过顺序逐点保留。特别地，F 后的 U 不被读到，但 U 后的 F 也不会修复 U。

对有限序列 $P_1,\ldots,P_m$，设 $C_0=C$，并令 $C_i=T_{P_i|C_{i-1}}$。归纳得

$$
T=C_m,\quad F=\bigsqcup_{i=1}^m F_{P_i|C_{i-1}},
\quad U=\bigsqcup_{i=1}^m U_{P_i|C_{i-1}}.
$$

**增量推论。** 保持 $\sigma,I$、原 carrier/权重、相位门控、原需求前缀及其独立核验证据不变；只在末尾追加下一合取项时，原 F/U 的精确标签、第一诊断及读出前缀可保留，原 T 域继续上述一步即可。证明就是命题1的归纳。一个充分的可核验接续证记录：原 request/scope/evidence 与前缀证引用；原互斥且全覆盖的点身份/权重；仍活跃的 $C_m$ 及其已获证角色；新项语法/资格和仅在活跃域上的分区；附加 read/skip 与首缺读；前后两个不变名册和计时合同。若只保留一个 T 的计数、丢失未来需求所需的相关角色或证据，就不能据此计算新项交集。若换前项顺序、修改原条件、补撤旧证据或改变源/目标相位，则不是此增量推论；依赖失效需重算相应旧域。整个新需求仍须满足原语法准入，不能因活跃域为空就接收未经支持的表达式。

该规则与[有限/余有限三值前像](symbolic-preimages.md)相容：每次可在实际可证的符号格上做集合运算，不必扫描整个大补集。已知旧活跃域格数为 $k$ 时，只须在这 $k$ 个格继续求新项（若其中需拆格或获取新读另计），不再求先前停下格的新项。没有从这一工作量关系推断程序端耗时，也不假设源资格构建免费。

读出语法仍决定能如何化简。NOT 交换 T/F，保留 U；eager array/contains/eq/ne 必须先符合有序操作数读取和类型规则，不能因为空 allowed array 或先匹配元素便跳过未定义操作数。比如在两个已获准 bool operands 上、且右项只在左项已定义的区域读取时，NE 的真前像为
$(T_L\cap F_R)\sqcup(F_L\cap T_R)$，假前像为
$(T_L\cap T_R)\sqcup(F_L\cap F_R)$，未知为 $U_L\sqcup U_R$，保留原第一诊断。它是共同的数学规则，不自动扩大 Stage69 的已实现语法；原 native 三值监视器仍可作精确读出。

## 3. 延续需求所需的最小联合信息

先限于同一固定资格域上的精确单值读出。设 $w(x)>0$ 是固定权重（逐声明点计数时为1），$\rho(x)$ 为在当前残余域 $A=C_m$ 上获准用于未来需求的**联合**角色签名，包含定义状态及所需原诊断、相关类型/值和固定相位；不得把同世界的角色拆成独立候选值。角色可以是已资格化符号格的函数。记有限签名载体 $Z$（有限声明域自动满足），联合权重

$$
 h(z)=\sum_{x\in A:\rho(x)=z} w(x).
$$

若允许的延续需求族 $\mathcal Q$ 中每个 $Q$ 的进入规则、分类/诊断函数在该残余域都经 $\rho$ 因子化，即 $f_Q=\widehat f_Q\circ\rho$，那么每种输出 $b$ 的残余权重为

$$
  N_Q(b)=\sum_{z:\widehat f_Q(z)=b}h(z).
$$

**命题2（联合分布的相对充分性与必要性）。** 上式表明 $h$ 对固定的聚合延续输出族充分；原停下的 F/U 权重从命题1原样加回。若 $\mathcal Q$ 可隔离每个 $z$（存在合法需求及输出事件，使其精确前像为 $\{z\}$），则 $h(z)$ 正是该事件的返回权重，任何能给出整族精确聚合结果的摘要均必须能够恢复 $h$。因此在此**相对可分辨的精确计数问题**中，联合分布是最小充分信息，意义是所有充分摘要都决定它，不声称某字节编码最短。证明：充分性按原纤维不交求和；必要性逐隔离事件读取。

隔离需要**实际合格的语法和读资格**。仅有若干原子的边缘计数、仅能逐对区分签名的原子族，不代表能求每个联合格；若允许完整布尔组合且所有区分原子均总定义，可由有限合取/NOT 形成隔离式，否则不应假设。一般有限需求族的聚合线性信息恰由各需求输出事件的指标矩阵 $M$ 给出，即 $Mh$；两个可行分布仅当 $Mh=Mh'$ 时对该族不可区分。若矩阵在可行分布集合上不单射，就不能从该族宣称恢复唯一联合分布。

若目标是逐点标签而非聚合数，则分组 $\pi$ 精确成立当且仅当
$\ker\pi\subseteq\bigcap_{Q\in\mathcal Q}\ker f_Q$，并保留成员身份及权重：组内同标签为充分，两个不同标签同组立即反证必要性。保存 $h$ 不能恢复具体 witness、事件顺序、证据身份或任意未来角色；这些需要相应成员/细迹/资格。添加一个获准角色可只按已进入格的精确 typed preimage 细化旧组，之后按新权重再汇总；若旧组内没有能支持此交集的联合信息，则必须恢复合格细关系或保留未决。此为固定读出问题，不推出行为转移同余或统一观察策略。

### 为什么不能先投影再合取

一个声明输入 $x$ 有两种完整的共同细响应。考虑两个不同闭合条件关系（每个响应权重1）：

| 关系 | 两个响应的 $(P,Q)$ | $P$ 真数 | $Q$ 真数 | 有序 $P\land Q$ 真数 |
|---|---|---:|---:|---:|
| A | $TT,FF$ | 1 | 1 | 1 |
| B | $TF,FT$ | 1 | 1 | 0 |

全部读取合格且总定义；表中的 $Q$ 是其独立可定义值，不表示短路后也实际读取。单项乃至边缘计数完全相同。把响应集投影到输入 $\pi$ 后，两关系均有 $\pi(T_P)=\pi(T_Q)=\{x\}$，但 B 中

$$
 \pi(T_P\cap T_Q)=\varnothing\ne
 \pi(T_P)\cap\pi(T_Q).
$$

对同一细响应先求联合交集，再投影才正确。若 forbidden 为该合取，A 有条件反例（需要同身份合格 lower 见证），B 在完整非空响应覆盖上才可证此条件安全；缺响应闭合时仍可能有未获证坏响应。联合分布的精确计数不是物理概率，也不是跨世界共用策略。

更一般地，固定声明输入全集 $J$，若有同身份、同观测及时钟的上下响应关系 $R^-\subseteq R\subseteq R^+$，完整有限上关系须覆盖全部相关响应及坏前缀，不能忽略 OPEN 兄弟响应。对每个必需输入 $x\in J$，完整且非空的安全声明充分条件为 $R^-(x)\ne\varnothing$、独立完整退出覆盖以及 $R^+(x)$ 所有可能响应均满足所需约束。不可判定观察或可能未完成的上响应不算已知好。合格坏下界足以反驳，但仅有坏上界只是待辨候选，空下界不证明无行为。要求所有声明尝试完成时，还需独立 offer、响应/时钟及全部相关实际尝试覆盖；已知一条完整响应不关闭其它响应。（见[核心规范](sbs-core-spec.md)的上下界与多世界规则。）

## 4. 归档中的三种不同区分

**Shadow Python：同一个谓词集合，顺序不同。** 旧 orientation 八点域中4个 typed RETURN、4个 typed RAISE，均在声明外层 clock1。原需求 $K$ 表示 kind==RAISE，$B$ 表示 exception.message 等于参数7的固定错误消息。先 $K\land_{\rm ord} B$ 得 7 PASS/1 BAD；先 $B\land_{\rm ord} K$ 则 3 PASS/1 BAD/4 UNKNOWN_OBSERVATION（正常返回缺读 message）。两者主判定均 UNSAT，却不能复用完整标签/诊断/读历程。第一式的附加 $B$ 只需要在四个异常响应上求；第二式在正常返回也进入缺读。不能把缺 message 填成空字符串，不能把 RAISE 当 OPEN。精确原例见[Stage60 独立需求](../experiments/symbolic-roster/monitor-request.json)及[证明](../experiments/symbolic-roster/receipts/proof.json)；[阶段86](archived-generated-call-readout.md)已复用旧 typed-call native consumer，支持完整 typed pair 的独立需求。

**Paint TS：同一个值，不同的支撑。** 旧 Tool19 资格是19个完整 bool RETURN 和244个有序源事件；三点沿前段短路不进入 helper、另外16点进入 helper。select 与 wand 同为 true，但不能互换完整事件、helper response 依赖；固定布尔结果读出可以合并，不代表撤除 helper 资格仍可合并。精确分支与 member 见[Stage60 归档](../experiments/symbolic-roster/receipts/proof.json)。假设未来有独立可分解前提，仅撤 helper normal response/footprint、保留其余外层完成证，则3点可保持 complete 而16点目标 OPEN；这是条件推论，**尚非 TS 已获得新的源资格或实测撤回结果**。旧 mixed 名册仍1完整、2 OPEN，即使 forbidden 恒假不能签发完整全称。所有五个固定 TS/Python 名册的独立总载体共32点（24 RETURN、4 RAISE、4 OPEN），[Stage86 报告](../experiments/assessment-generated-calls/REPORT.md)保留其独立作用域、原 refs 及有序事件，不从旧 qualifier 扩域或重新读取物理状态。

**Wave：值和证明仍须分开。** [Stage83 条件前提账册](../experiments/wave-evidence-dependency/REPORT.md)中，撤回 ClearOrdered 的 normal response 与完整 footprint 后，248个非 clear 条件完整点、104个 clear 首 OPEN（已证 reset prefix clock1、target clock null）、152个原未 offer/底层 OPEN。G2 的 state1 和 state6 slot0 旧目标同为 false 且已选（入口 retired 空、该槽供给），但一个执行 clear、另一个不执行；G2 从原88 PASS/52 outside 变成56 PASS/32 OPEN/52 outside。旧值分组不足以支撑新证据视图。这里是真正已校准的**条件数学撤回**，不是当前外部库响应失效或实际 bug。[Stage84 合成读出](ssa-statement-goal-readout.md)中，缓存 empty 的合成变体使 G1 原72 PASS 变72 BAD；同一变体撤 clear 资格后是72 OPEN，而不是“缓存 bool 已知所以仍 BAD”。G3 的未完成 parent 与完整 parent 后未获证的 repeat seam 也不同，不能把 prefix2 当请求的下一目标完成。原 Stage83 前提是独立声明的 conditional ledger；旧 whole-source proof 不会重新授权被撤的 primitive，也未证明实际应用并发、调用进度或最后所有权释放。

## 5. 放入现有工具链的位置

目前可以复用的工作是 [symbolic_roster](symbolic-roster.md) 已有的 guarded tape/relation 生成、[Stage69](symbolic-preimages.md) 受限 typed 前像代数、现有 [native monitor](../src/feedback/monitor.py) 和 [roster.assess](../src/assessment/roster.py)；[Stage86 固定归档接缝](archived-generated-call-readout.md)重建完整条件关系后已共用原 Python/TS typed-call ingest 和 native consumer。Wave 现有 [生成角色读出](assessment-wave-generated.md) 仍有独立 offer、coherent owner/epoch 与多相位钟的合同。不能把它们统一成未经证明的语言 primitive。本文的增量联合分布证及精确诊断/读略账册是**拟复用的数学接口**，不是已接入的通用缓存、任意谓词求解器、proof-support 自动分解器或跨语言源解析器。

下一次独立验收若接入该接口，应比较完整逐点标签/诊断/进入与跳过/相位 clock 和 membership，而非只比主判定；联合 TT/FF–TF/FT 控制必须区分；被撤证的常量目标仍在首 OPEN 停止；有序追加项不改变任何原停下点，但改变原证据/需求时必须拒绝旧证直接续用。不得据成功的固定归档验收提升当前源身份、编译器/库语义、实际控制/观测权或新增实际行。本文未运行任何源码、编译器、工具测试或实际探针；未声称新的现时源证明、速度或任意并发安全。
