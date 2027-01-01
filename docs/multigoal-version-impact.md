# 同时多需求的版本影响：共同资格、独立输运与剩余证

固定源变更时，某个值域需求被破坏，并不意味着异常、相位或不变量需求也需全量重算；共享源资格也不授权合并多个独立目标。本文从现有定向 source semantic transport、逐响应证据、qualified-role monitor 和 typed DAG 构造精确 proof-relative 的多目标影响条件。所用例均为明确的有限符号模型；不执行源、工具、测试或新资格，无实际运行时/并发/性能/共享编辑主张。

## 1. 每个需求的有效支撑域

旧、新语义 $\sigma_o,\sigma_n$ 分别有全装饰历史（包括入口、动作/环境、目标相位、响应身份、排序效果、合格钟及定义性），以及各自可证上下界与独立覆盖。对于有限独立需求名册 i∈I，旧、新解释分别记 $Q_i^o,Q_i^n$。即使需求文本相同，源、作用域或可读性变化也可能使其解释不同；若需求文本变化，则新证明绑定新 requirement ID。

记新需求 i 的相关上域 $U_i^n$，实际相关历史 $R_i^n$ 由独立完整上迹/入口/响应名册证覆盖于其内；尚 OPEN 的覆盖义务另外保留，不能由有限 U 的成员替代。旧证给出已获资格的好域 $D_i^o$，即满足其旧作用域、目标、独立前提 $\Gamma_i^o$ 的历史均满足旧 Q_i 的 goodness $G_i^o$。它可能是已验收全上域，也可能仅是有合格好子域；若旧好证只对真实 R_o 成立，不能把不属于该证明域的旧上候选当作好证。新 $G_i^n$ 与明确坏集合 $B_i^n$ 不相交，未定义观察、OPEN、尚未获证完成不自动变成 bad。若涉及必需服务、非空或完成，独立证不能省略。

共享 typed 新→旧匹配关系 $T_0$ 只负责真实可用的作用域、对应入口/输入与合法环境、所需共同历史/响应身份（非相同物理地址）、角色、相位/钟和源语义接口。不同版本的两个实际调用不会因共享 T_0 成为同一个运行事件。每个目标的合格输运 $T_i\subseteq T_0$ 还需满足对应旧证明域和独立局部前提 $\Gamma_{T,i}$，并证

$$
 (h_n,h_o)\in T_i,\quad h_o\in D_i^o
 \quad\Longrightarrow\quad G_i^o(h_o)\Rightarrow G_i^n(h_n).
$$

旧前提和跨源前提在各自合法 scope 下绑定，不能令相同名称/值替代来源证明。若当前目标需要全相位或时域，T_i 要保持完整终点解释及合法钟换算；新必需路径不能用无匹配来排除。固定允许的已验输运目录，定义目标 i 可输运的好域

$$
 C_i=\{h_n\in U_i^n:\exists h_o\in D_i^o,\ (h_n,h_o)\in T_i\}.
$$

另有独立本版本好证明域 $N_i\subseteq G_i^n$；若有独立已验不可行证明，先合法缩小仍覆盖真实行为的 U_i^n，不能凭局部拒绝过滤环境。令 $D_i=U_i^n\setminus(C_i\cup N_i)$。D_i 是本需求 proof residual，不是坏历史或实际可能性证明。

**定理1（固定证书目录内的精确复用条件）。** 在新需求 i 的相关 upper 完整、目标/非空/必要服务义务独立确证时，以「选择合格旧好域与 T_i 证明新成员，或选择独立新好证」这一证明规则能够签发全称好证，当且仅当 $D_i=\varnothing$。证明：逐实际新历史应用上覆盖；在 C_i 内使用旧好证及局部好蕴含，在 N_i 内使用新直接好证，故全部好。反向只是本**证明规则**的完备性判定：若某个上候选不在二者，按规则没有好支撑给这个成员，不能按该规则签发全体通过。若另外有独立新定理可以同时证明一批甚至全部未匹配历史，则引入该证明的合格域 N_i；因此不宣称这个集合差是实际属性可证性的必要条件。若相应上覆盖 OPEN，也不能因 D_i 为空就发 SAT。

唯一的范围是已给出的资格及允许的证明支撑；复用语义推导不等于复用旧具体证书 ID。新 claim 绑定 new scope、覆盖、T_i 及完整需求。对于旧 UNSAT，只有某个旧 coherent bad lower 见证 $w_o$ 和独立新 lower lift $w_n\in L_i^n$（合法、同一新请求与合格完整新历史）、旧坏到新坏蕴含三者合格时，才能以旧坏思路证明新的 UNSAT。可用旧见证集合与允许的 lift 目录寻找此种支撑；找不到不意味着新 SAT。新独立直接 lower bad 也可反证。有可能已知「存在某个坏」，但没有具体 lower witness ref，此时只能使用实际已建立的存在型证明，不冒充当前见证格式。一份新历史行可共同支持多个目标反证，但每个目标的 bad 推导/monitor 与 witness 端口各自绑定目标、相位和 scope；历史 rowRef 允许共用，不能据此复用另一目标/来源的证书或伪造实际历史。

## 2. 多个独立断言与共同对应的量词不同

将所需检查的目标—新历史关联集定义为

$$
 \mathcal U=\{(i,h):i\in I,\ h\in U_i^n\}.
$$

在各自独立 coverage/nonempty/target 条件齐全时，同时签发所有独立好断言，等价于上述固定规则的每个目标—历史关联被相应好域覆盖：

$$
 \mathcal U\ \subseteq\ \bigcup_{i\in I}(\{i\}\times(C_i\cup N_i)).
$$

这只是将定理1按需求合取；对同一 h 不要求所有 i 的旧好推导来自同一旧历史。不同目标可具有不同 selector 或 phase；不可将 $\mathcal U$ 擅自替换为全笛卡儿积，以免扩大或缩小原需求域。

特别地，如果每个目标使用同一新上域 U、暂不采用直接新证明，且只考察有效旧好匹配 $E_i=T_i\cap(U\times D_i^o)$，则要求 $\forall h\in U\;\forall i\;\exists h_o:(h,h_o)\in E_i$。若另要求**单一**旧对应覆盖该新历史的所有 i（如完整联合观察、统一旧执行/证书历史或同一个世界/策略痕迹），则需要

$$
 U\subseteq\pi_n(\bigcap_i E_i),
 \qquad
 \pi_n(\bigcap_i E_i)\subseteq\bigcap_i\pi_n(E_i).
$$

第二包含可严格。独立的普遍 goodness 允许不同旧证明来源，不把它们组合为同一旧状态/历史——所有断言最后仍关于同一个已资格新 h，故其合取在新语义可成立。若需要联合旧行为等价、在同一旧历史中同步计数/事件对应或统一策略，不能用逐需求的旧匹配冒充公共见证；须另证共同对应与作用域/控制/观察资格。

**最小控制。** 同一抽象请求的旧完整模型有两种允许响应，观察对 (a,b) 分别为 (0,0)、(1,1)，新完整模型有一行 (0,1)。钟/目标/类型/独立响应资格均保留，各版本真实或声明模型成员的身份独立。旧 Q1 为 a≠2，Q2 为 b≠2，均有旧完整上非空好证。给定 E1 仅匹配 a 相同，E2 仅匹配 b 相同，各能将新行匹配到旧好域、证明独立目标；不存在保留两个观察值的共同旧行。此二匹配无权证明新的 a=b：旧两行都满足相等，但新行不满足。即使所有独立 status 都没变化，也不是完整源语义/联合 observation preservation。一项新需求如果需要联合信息，就必须重建其独立 readout/proof 或证明更强共同对应。

## 3. 目标签名、语法变化与实际受影响范围

已获资格的当前历史在需求 i 下至少有三层不能混淆的签名：
1. 源与证明端口：当前来源/身份/独立覆盖/合法动作/目标相位及 clock/作用域/前提/证书支撑；输入值和旧名称相同不代表其语义证仍有效。
2. 需要解释的目标角色和可用性：selector/phase/exit kind/type、已授权 read roles 的值或未定义/未获证/未进入状态（区分）。目标纯监视适用于此已资格角色；只想证明 goodness 时可建立局部语义蕴含而无需同值。
3. 精确 monitor readout 及诊断：若复用的是整个预测/诊断，要保留有序 read/skip/first gap 和定义性而非仅布尔。即使 PASS 相同，旧读集/顺序/原因改变可能使原证明策略、后续 refinement 或 witness 失效。跨 scope 的证书收据仍重新绑定。

在有限完全确定的已匹配 typed carrier 上，若目标共享完整独立源资格，但每个目标用各自已资格精确数学签名 $s_i$（其内容依复用的主张强度，如保留局部观察值、只保留已证 goodness、或完整有序 monitor trace），一个表示 $\rho$ 能支撑全部签名的精确读出当且仅当

$$
 \ker\rho\subseteq\bigcap_i\ker s_i .
$$

证明：精确读出要求 $\rho(x)=\rho(y)$ 时每个目标签名相同；反之定义该表示纤维上每个目标签名的唯一值即得。联合签名 $(s_i)_i$ 给此准确读出问题的最粗通用纤维，不声称最粗未来 transition quotient。若各目标独立求证，不必强制构造所有目标联合的笛卡儿级展开；可维护各自分组，保留共同的 input/member/response identity 以在需要联合条件时还原相关。对于 nondeterministic 响应/未知 role，可用每个同世界历史作为 carrier，不能把每个目标的边际签名分布拼成真实联合签名。

若新源与旧源的独立匹配产生确定的新旧签名对（稳定 input alignment 而非任意历史拼接），记

$$
 J_i=\{x:s_i^o(x)\ne s_i^n(x)\}.
$$

所有签名均不变的入口为 $X\setminus\bigcup_i J_i$；但对单个目标仍可分别使用其 $X\setminus J_i$。这里 J_i 是**已选择签名**的差异范围，不是程序实际风险面积；若 $s_i$ 缺少完整目标定义性/资格，不计算精确 J_i。即使某个 J_i 为空，也只支持该签名下的精确局部读出；全称复用须检查定理1的完整 upper/非空及真实源映射。若 goal truth 的蕴含更弱，可以有签名变化而无需重新证明整目标；若精确诊断/后续读授权是主张的一部分，就不能把局部目标 truth 相同当诊断相同。变化传播的对象是消耗的 proof-support 与当前签名资格，不是简单 AST 未用字段或旧 status。一处看似与输出无关的源码修改可能改变 branch/offer/source coverage、alias/interference、异常、时钟或 source proof 前提，所以没有独立 frame/transport 时不能从 data-read disjointness 推 proof unaffected。

**需求文本改变的方向。** 在相同完整覆盖/合法 scope 或有已证跨 scope 对应时，若新要求是旧已证 goodness 的弱化（逐相关历史 $G_i^o\Rightarrow G_i^n$），则旧好证可成为新目标的支撑；若新要求更强，不得反推通过。对于下界反证要求相反用途：旧坏必须推出新坏，不能仅凭旧 UNSAT 保持。允许利用独立语义等价 proof 重用推理，不是认为 canonical req hash 在语义上相等：新 requirement 仍有新 scope/receipt。若旧/新 selector 改变，分别覆盖适用域，新纳入入口及原 required 服务义务不能无声过滤。

三值及顺序必须保留。设 P 读取 outcome.kind 是否 RETURN，Q 读取 outcome.value 是否不满足某约束。在 typed RAISE 行，value 未定义，而 kind=RAISE 被证实；forbidden P∧Q（按序）在 P 假时安全跳过 Q，forbidden Q∧P 却先进入一个不合法读，当前 monitor 语义若返回 UNKNOWN 则无旧 PASS 复用。即使两个语法对所有完全定义布尔赋值等价，也不能跳过当前定义性/first-gap 对应。若目标仅关于完全定义的二值集合，在相应闭合域可用逻辑等价；未资格的 target/OPEN 不以优化读序填为完成。

## 4. 小型版本编辑：值目标与异常目标的不同影响

以下只假定一个显式有限 synthetic 单调用完成模型、固定 caller x∈{0,1,2}、独立完整上覆盖及每 x 的 coherent lower=upper singleton，整个 typed completion clock1。两个源版本的 sourceRef/qualificationRef/point/row/journal 各自有独立身份与已资格 source contract；仅输入对齐。

|输入 x|旧完成|新完成|
|---:|---|---|
|0|RETURN int 7|RETURN int 8|
|1|RAISE E("a")|RAISE E("a")|
|2|RETURN int 9|RETURN int 9|

Q_value：若 RETURN，则值要满足 x=0 为7、x=2 为9（RAISE 不进入该值检查）；目标完整完成，异常分类由独立目标约束。旧3 PASS/SAT，新输入0 的精确 readout role 变化，输入1的 RAISE 分支 guard/read skip 保持，输入2 return value 保持。在已验新→旧 typed 对应与相同目标观察前提下，C_value={1,2}，残余{0}。仅复用旧好证的预览 UNKNOWN，不因角色变化直接 BAD。独立新完成 row 0 已取得，新的 native/逻辑值监视证明其 BAD，才签新 UNSAT。若没有 coherent lower，仅发现 upper 上这种值仍不能签当前 lower witness。

Q_exit：x=1 目标为 typed E raise，x=0,2 目标为 typed int RETURN，不读取具体返回值。各版本角色/类型/相位/覆盖 independently qualified、该目标所用签名完全保持，C_exit 为全部3完备上域；独立 nonempty 成立时，新 SAT 可不重新运行具体值监视。并非新的源码未变，而是这个**目标**所需新旧证明接口已获资格。

Q_no_raise：所有 declared 完成都应满足非 RAISE。旧 UNSAT 见证为 x=1。新源独立建立其完整 RAISE lower 和类型、坏 monitor，旧坏蕴含成立；因此可传递数学反证，得到新 UNSAT 及**新** witness ref，原旧行与新行即使等值也不能共用源证书。没有新 lower 即不能使用旧 witness 冒充当前反例。

新版本的共享 source/coverage 证只需独立核验一次（在一个明确定义可共享的事务中），三个目标可分别消费 target角色、覆盖、T_i 与下界；不要让 Q_value 的 residual 强迫重新证明 Q_exit 或清除 Q_no_raise 已获资格的新反证。相反若新 scope 出现一个额外不可知响应（x=0 可能提前异常或调用未完成），两个旧值匹配不再关闭全称，Q_exit 缺独立覆盖也不能保持 SAT。原旧 no-raise witness 若仍有新 coherent lift 可保持 UNSAT；新增 OPEN 不抹去已经确定的反证。源变化后的 metadata 与 proof readiness 分开：旧 receipt 历史有效，但不是新的 current proof。

## 5. 面向现有 staged provider 的最小消费

共享资格 owner 只对当前明确源码/源假设、精确 caller/branch/response roster 和 source/semantic/checker refs 负责；验证完成后在同一真实事务可共享 verified handle，不把一份 wire selfseal 当资格。每个独立需求绑定其原/新 selector、目标 phase/clock、观测定义性与语义 signature 的允许精度、完整 upper/非空证和各自行/证据支撑。维护一个按共同稳定 input/member 对齐的多目标 incidence ledger：成员对应与旧好域、精确角色/局部蕴含、未获匹配或 source OPEN、lower lift 或新 direct witness 分别归属，必要时跟随同一 joint response identity。对新增/重新分域需求仍保持完整原来量词及成员名单，新增/移除/未匹配分别列出；不可因当前共同已证区域缩小而改写原需求。使用现有 dependency DAG 的 scope-qualified 支撑传播，在**同一**新语义内增证；若跨新 source/goal，先做独立新 proof/transport scope 并绑定新 receipts。不得跨事务拿旧 checked wire 称无须 current source check。

对每个目标：覆盖、所有好和 nonempty 已足就停止 SAT；有该目标实际或声明模型中 coherent lower bad 就停止 UNSAT；其它继续定位其 own residual/OPEN/读缺口。若全体要求都需成立，已有一个要求反证可否定全体合取，但其它单独报告和诊断仍保持各自资格，不能由合取 UNSAT 推所有单项 UNSAT。不同角色相同 marginal/共同 source check 不建立联合目标。多个目标选择的后续采证可共享真实已授权支撑，输出仍为各目标独立的 proof/witness ports；最优联合选择需要验证支撑集合和实际采证规则，非本文的无条件结论。

该规则的用途是新版本后定向检查、尽可能留住已有数学推导，而不扩大源资格或牺牲需求评估精度。未实现新 owner、planner、语义等价求解器或任何一般实际运行/效率结论。
