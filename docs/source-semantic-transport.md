# 源语义变化的有方向输运：旧好域覆盖与新剩余义务

这是 source/semantic 变化（不是证据 view 撤回）的 typed 证明规则设计。连接现有核心规范的 upper/lower trace adequacy、有资格切面、局部证书 DAG 与共同 invocation continuation。所有定理只关于明确声明且独立给出资格证明的关系；实际当前源码、runtime、真实物理对象跨版本身份并未获得资格。本札记静态完成，不实现新 solver，不执行源/测试/native/当前 checker，也不做共享编辑。

## 1. 输运不是旧收据重新命名

记旧新语义 $\sigma_o,\sigma_n$，各自有具体全装饰合法历史全集 $H_i$、独立声明输入/动作/环境、目标 phase/clock、观察与控制权限、身份/occurrence、以及在本需求范围内的行为关系 $R_i$。应包含所需的 entry/exit、观察 cut、可能异常、早退或未完成历史；OPEN 是未证明覆盖的外部义务，不是人为加入的具体响应。据适当当前证据有 $L_i\subseteq R_i\subseteq U_i$，完整上覆盖与独立非空/offer/attempt 资格另证。

令 $G_i$ 为需求中已解释清楚的好历史属性（如在声明时域内 target complete 且原 invocation release、或无坏前缀），$B_i$ 为明确允许作反证的坏历史集合。未获证、无法观察、尚未完成的事实不自动进入 $B_i$；如果该需求明确规定 deadline/missing required offer 为坏，需要它们的独立证据或真正达到该判定边界。对固定历史的好/坏陈述区分 exact 语义与当前证据资格。

旧证 $C_o$ 实际给出其合格应用域 $D_o\subseteq H_o$ 上的好命题：

$$
 \Gamma_o\vdash_{\sigma_o}\forall h_o\in D_o:G_o(h_o).
$$

这里 $D_o$ 要么是旧**已证 good upper 区**（通常包含所有旧实际行为）；要么是其它独立受证局部域。若旧证只对实际旧 $R_o$ 成立，则映射到一个未经证实会属于 $R_o$ 的旧 upper 候选不足，必须证真实域成员资格，不能把旧 $R_o$ 的性质随意外推给旧 $U_o$。旧覆盖、旧实际存在以及声明证明使用的 world/clock 都是限定条件。

定义有类型的输运关系 $T_{n\to o}\subseteq H_n\times H_o$。每个获证配对 $(h_n,h_o)$ 按需求给出：
1. 新旧 scope/同一抽象外部请求的合法语义对应；真实 owner/epoch/invocation/occurrence 若不同，必须提供独立 typed 对应关系（不是声明两个运行共用实际地址）。
2. 完整 entry/控制、环境响应、相关 prefix/exit、side effects、target phase、观察定义性与权限对应；同数值并不证明同历史。可隐藏与本需求无关的步骤，但必须证效果/安全前缀与终点的解释方向。
3. 钟的同一单位或独立 qualifying 换算，使旧证明的 horizon 真能覆盖所映射的新行为。
4. 需求方向：对这个配对有 $G_o(h_o)\Rightarrow G_n(h_n)$ 的局部证明；要求 preserved target completion 时须明示 old completed→new completed，不能只比末字段。

每个 $T_{n\to o}$ 中的获证配对还须在旧 scope 独立满足旧证明前提 $\Gamma_o$，并在对应的跨 scope 语义中满足局部输运证明前提 $\Gamma_T$；这两组前提的 world、角色、身份及钟的解释必须分别在其合格范围内绑定，不能因名称或观察值相同而视为已满足。

T 是跨语义的数学证明对应，不是把旧一次执行和新一次执行拼成真实共同 history。它本身由**新范围独立资格/证明**给出，依赖 source/relation/authority/clock identities。旧统一 proof 只能作为其中一个输入，不给 T 自动授权。

## 2. 新上界的可输运覆盖与必须重核的剩余

**命题1（上方向）。** 将已核验配对（含上节第4项）定义的旧好域像记为

$$
 C_n=\{h_n:\exists h_o\in D_o,\ (h_n,h_o)\in T_{n\to o}\}.
$$

则 $C_n\subseteq G_n$（在这些证据及共同前提下）。若真实新行为完全被合格上关系 $U_n$ 覆盖，且 $U_n\subseteq C_n$，则原目标的全称 goodness 成立；若需求还要求非空/所有必要尝试完整执行，独立证明新 nonempty/offer/attempt/target coverage，且 $G_n$ 正确包含相应完成条件。

证明：取任一 $h_n\in C_n$，有共同 old witness-in-proof-domain $h_o$，用旧好证和局部蕴含得 $G_n(h_n)$；再逐真实新历史应用包含。此步骤是归结到旧证明域，不要求产生 actual old observed trace（如果旧证的证明域为 old upper）。old nonempty 或旧的实际成功 witness 不是 new nonempty 的证明，除非另有新下界 lift。也不推实际运行或统一控制策略的资格；对 strategy 的输运仍需保留合法观察树和环境分支。

这个规则给出精确的**待重新证明区域**：
$$
 D_{\rm residual}=U_n\setminus C_n .
$$
若 residual 中每个新响应独立证好（或部分经新不可行证从 upper 删除，剩余证好），可同输运域合并证明全集。若新 upper 尚 OPEN，应将开放覆盖义务列在 residual 的附加项，不能计算有限集合差后默认为空。以旧证明及 T 为当前唯一关于 G 的证据时，任何被允许且未排除、未证好的 unmatched history 都会阻止签发全称证明；具体真假未决。若已知真实 R_n 或新数学规律排除/证明此项，则用那份新证，故 $U_n\subseteq C_n$ 是这种纯输运的覆盖充分条件，不声称所有可能新证明都须满足。

反例（相对旧证据的不可消去性）：旧好域只含 g，已验 T 仅把新 g' 对应 g；新 closed upper 为 $\{g',q\}$，且 q 允许是新实际行为、无好属性证明。在没有额外限制的相容模型中，$\{g',q\}$ 可以含一个 bad q；旧 g 的结论在同一匹配 T 下仍成立。故 metadata、旧成员证明和匹配 g' 全都不变，也不能据其判新全集好。若独立证明 q∉R_n 则 residual 消失；若取得 coherent lower q∈B_n 则给新反证。新的 declared branch 是否覆盖不是某个旧 leaf 的值变动，而是当前完整 coverage 证的前提：更新 roster/量词，不得仍引用旧 cover token。必要 entry/exit/no-cut 路径、异常/未完成等均同理。

## 3. 逐步模拟怎样给出这个上方向（有限安全，而非自动完成）

使用旧固定证明覆盖的 upper transition model（包括真实旧行为及证明采用的独立上近似）。给定新已资格上模型，建立 typed boundary relation $Z(n,o)$。以下是可生成 T 的有限 prefix-safety 充分条件：

- 初始化映射：每个新上初态（包括新 entry/owner/epoch/环境选择）有合法旧上初态对应；新实际非空另验。所有实际新初始化及 cut 前轨迹被覆盖。
- 逐 prefix forward matching：对当前**已相关联**的 $(n,o)$ 与每一个获证覆盖的新上 edge/response $n\xrightarrow{\ell_n}n'$，存在从此同一 o 出发的有限旧 admissible matching path 到 $o'$，使 $Z(n',o')$ 且所需有序 observation/effect/authority 对应。旧路径可能为零步，但新被隐藏的坏前缀/必须事件须另证保持；每个合法的新环境分支必须匹配（不能选择有利响应）。如果已有相位/持续义务状态，相关 Z 需要含这些 monitor residual 或共同知情状态。
- 目标解释与时域：匹配必须保持本次旧已证好性质到新好性质。若性质为完全定义的二值，等价地要求新坏反射为旧坏；有 U/OPEN 时未证好不等于坏，须独立保持该目标定义性；对声明的新 prefix 时钟 $\kappa_n\le H_n$，其匹配旧历史有 $\kappa_o\le H_o$，旧证明正覆盖此域。可由一合格代价变换核对，例如在已证 f 单调非减时，$\kappa_o\le f(\kappa_n)$ 且 $f(H_n)\le H_o$，不默认两个不同单位的钟相等。
- 已资格上 trace adequacy、相关 terminal/read/offer phase 标签保持；隐藏的 micro-prefix 不跳过独立 monitor 坏状态。

证明：从初始化 witness 起，沿同一 concrete/abstract fine 新前缀归纳匹配旧前缀，维护 Z 与有序标签/monitor residual 和 horizon。旧对应 prefix 在 H_o 内的已证好域，用匹配性质得新好；因此与新已证坏不相容。如采用二值坏反射，也可用旧排坏直接反证。所有 matched prefixes 形成命题1在此 finite safety 的输运域。若只给出每条新边在某个不相关旧源点有一个相同 label，而未维护先前 o 到下一节点的一致性，这个归纳失败；同世界的中间角色和 clock 不是事后可填的占位符。

**不能由此取新的完成证。** 一个新未终态可以无限 stutter 而每次匹配旧零步，所有其 finite prefixes 都能匹配原初态；旧 finite safety 无坏，不意味着新 target 已到达。甚至旧已 certified all terminal，若仅有 prefix simulation，把新未完成态映成旧 terminal 也可能满足弱匹配却丢失真实 completion。要输运 all-attempts-complete/release，需要全体新 maximal/截止 histories 的 coverage，目标相位/终点解释（禁止未完成新历史充作已完成旧 target）、合法必要动作/环境进度，或可独立验证的 new termination/rank/等待条件。完整调用时钟与观察/微步时钟不得互换。时域证明可量化声明的有限 accounted steps，不从中推物理等待上界。

### 异步切面/新路径的特别检查

若旧证明仅从 selected cut P 的 reached histories 派生 continuation 属性，新源码可能有其它入口、在观察前抛异常、跳过 cut 到 direct no-cut terminal，或一个新 pending 路径。须对所有 new required attempts 独立建立 cut/no-cut/OPEN-before-cut 名册；每条 relevant history 要有 typed T 到旧已证域，或独立新 proof。不能把未到观察切面的路径简单当未选择输入；已有合格 N 的直接终态可具体证明，不是伪造 reached P 或 OPEN。未资格 before-cut 的路径则是 source coverage gap，不假装有 observation clock。若旧目标是 observation 结束、而新目标为原 Promise 整体 settle，old observation domain 即使值相等也不是新 terminal 证明域；需要同一 invocation 的 continuation certificate 与适用 clock/exit transport。

## 4. 反例只能由新下界 lift：方向与收据分离

**命题2（下方向）。** 假定旧证给出 coherent lower witness $h_o\in L_o\cap B_o$。若另有 typed lifting theorem/证书给出一个**新语义中的 coherent actual-or-declared-model lower history** $h_n\in L_n$，证明同一外部请求/合法环境 under new scope、全部共同路径/身份/clock/observation 资格，且 $B_o(h_o)\Rightarrow B_n(h_n)$，则 $h_n$ 是新范围内的反例。证明为 membership 加坏性质的直接推出。若只独立证明「存在某个新 coherent history 满足坏性质」但未产具体成员，那是存在证明端口，不是旧 concrete witness ref 的迁移。同理，旧可行策略需要新的合法统一观察/控制与全环境响应，不能由一个旧 lower witness lift 即得。

只有 new upper 中某个配对候选 $h_n$ 可能对应 old bad，不能证明它实际存在；相容关系可完全不含它。每个新局部 step 各有独立见证也不足以组成该新全路径：起点、世界、资源、环节必须共同可提升。需要 old→new lifting 相对于新真实 lower 关系的证据，不是命题1的 new→old upper simulation 反向使用。若旧 bad 轨迹被删去或相关观察/时钟/需求改变使局部坏蕴含失效，则 old UNSAT 仍是原 scope 历史结果，新结论重新判断；不能从 old bad 不可迁移直接判新安全。

**组合**：连续版本的上输运 $T_{2\to1},T_{1\to0}$ 在中间版本1覆盖/identity/目标/clock/monitor 接口相符时合成，并复合好蕴含；需要1层匹配真的落在后一证可处理的域，不把两个不同中间 witness 的相等末值当共同中间。下输运可依同一个已经合格的新层1完整 witness 再向层2 lift（每次 actual/conditional scope 与边界准确）；不能把第一段的一个 lower 与另一个 world 的局部 suffix 配对。相应 source proof/语义结果可由现有 typed DAG 保留或派生，但新 receipt 必绑定新 scope、T/cover/lift 证据及新 witness identity。旧 source SHA、旧 proof seal 仍指原来源；不是新 source qualification. 实际 source bytes 读到一致也仅 metadata 约束，语义新旧关系 proof 独立。

## 5. 两个小型完整符号控制与一个归档校准

下列是明确的数学关系，不是实际应用修改或执行。

**A：插入纯效果与新增异常分支。** 旧声明输入 x 有一个完整请求，old upper/lower 两条 terminal histories $g_R,g_E$（正常/异常出口），二者都在同一 invocation 的 release 后，method-completion clock1；旧独立证 nonempty、upper coverage、全 release。新程序在目标前插入额外日志动作 Log，另证它为 total/no-reentry、完整 frame、不会引入所要求观察(包括中间坏事件)或额外响应，旧观察可匹配新两条 complete histories $g'_R,g'_E$，只计 method completion 的钟仍1。若独立新完整上覆盖确为这两条，T 将各新完整 trace 投影到同出口旧 good，并保留 release，另证新 nonempty 后可派生新 SAT。规则不依赖 raw journal 相等（新多 Log）；若另一需求关心 Log、本地 microstep count≤1 或新中间安全，必须重新判断。以新微步计价而旧证明是旧方法钟，原证没有该时域结论。

再允许 Log 产生一个异常前退 $q$，未经过原 release，或新入口在还未到 cut 时 OPEN。旧两条 matching histories 的 local 结论继续可用，但新 $U_n$ 含 q 或开放 cover，global old SAT 不能输运；q 是 residual。仅有旧证和新上 q 不能判真实 BAD；若独立下界给出 q 且目标要求 release，则新 UNSAT。在这个符号模型中独立证明 q 不可达也可恢复全称。旧两条 scope proof 不因新增 branch 数/新代码 hash 自动覆盖。

**B：旧反例的两种新版本。** 旧已合格 bad lower b 是同一声明请求中，在目标时点返回不一致 owner 投影的完整 history。新版本 #1 独立证对应新 history b' 在新 scope 有 coherent lower lift 且同一约束仍坏（可换源 occurrence 或 resource identity，但须证语义映射与完整路径/钟），产生新 witness ref，旧 bad idea可沿用。新版本 #2 删除能产生 b 的分支或改变返回以满足新约束；没有符合旧坏蕴含的新 lower，旧 witness 不可输运。仅知道新同名分支、同值 upper、或历史 b 原证尚保留都不够；若新 upper 完全验证安全并独立 nonempty 才得新 SAT。旧 UNSAT→新 SAT/UNKNOWN 与固定证据单调性不冲突，因为源行为宇宙变了。

**归档校准（明确合成域）。** Stage84 的 inline/cached statement fixtures 与 Stage85 的独立 synthetic Clang typed captures，不是实际新 Wave source。在 Stage82/84 的已声明合成 reset+method pair 范围中（Stage85 裸方法 AST 本身没有 caller/reset 资格），352个 offered 完整 pair 的最终 state 和 clear occurrence counts 相同，104个 clear；先缓存 empty/后 clear 的源时序使72个返回值不同。Stage89 的目标 forbidden「return=false 且 clear-expression count 非零」在 inline 的352个完整 pair 全 PASS，在 cached 为72 BAD/280 PASS；两者152 unoffered outside。只按相同最终 state/clear 数建立旧→新同值关系，不满足此目标的 good implication，因而无法输运旧 SAT。观察仅限定为同一 final-state invariant 时，可在有独立 term equality/相同输入投影与 frame/clock premise 的**合成模型**范围内证明相应弱属性的 transport，但这不是整个源语义等价、ordered journal 或 caller proof。源/goal/role/clock 包含变动必须各自核验。Stage83 ClearOrdered proof 资格撤回而源码未改则是另一 evidence maintenance 问题，并非这里语义版本变化的例子。

## 6. 维护时需要保存的最小证明对象（不新开工具链）

沿现有 certificate_dag typed ports：保留旧 claim/proof-domain/authority，新的独立 source/entry/branch roster/loop/cut coverage，具体有方向的 T 及其 proof（初始化/局部匹配/target-monitor/clock/cut relation 与 scope），其已覆盖子域、剩余未覆盖成员及独立不可达/好坏证。用新 scope 的 exact proposition type 签收结果；若是下界反例另保存真正新 coherent witness、完整 occurrence/inputs 和其 qualification。可以在相同 proof 规则/独立 transport 已成立时复用旧数学推导，但不复用旧 source authority、旧具体 receipt 或未经授权的实际观察。缺证保留 UNKNOWN；不给未覆盖入口/退出、观察/完成错位或新 branch 以已证标签。

这是有限 proof-maintenance 的规则和待核验义务，不是自动跨任意 source 证明 relation inclusion 的算法。原 Stage83/84/85/89 各自的归档 bytes 和 authority 保持独立，无新 source check、native actual row、物理时间或真实并发保证。
