# 响应证据的细化、存在证明与分组保持

本文在[核心规范](sbs-core-spec.md)与[分相位角色及有序读出](qualified-role-readout.md)之上给出有限响应关系的局部证明规则。所有关于实际源/运行的结论仍须独立资格化；文中的 synthetic 固定模型不代表实际并发、控制权或当前源事实。

## 1. 固定语义下的证据细化

固定 source/scope、环境和权限、独立声明输入 $J$、必要动作/响应、需求、观察及目标时钟。对每个必需输入 $x$，令 $\mathcal H_x$ 为同一语义中具体可表述的全装饰尝试历史，实际关系为 $R_x\subseteq\mathcal H_x$。相关中止、未完成和坏前缀等须按目标纳入覆盖，而非从响应名册删除。合格证据给出

$$
 L_x\subseteq R_x\subseteq U_x\subseteq\mathcal H_x .
$$

$L_x$ 的完整响应必须有共同细身份/世界的见证，不是各局部片段的笛卡尔积。OPEN 是尚未解决的覆盖义务，不是人为加入 $\mathcal H_x$ 的具体响应或有限上集的一个可计数元素；缺完整上覆盖时不能把已枚举行当作全部可能响应。

令 $C_x\subseteq\mathcal H_x$ 为在声明时钟/退出合同下完整的目标响应；$G_x\subseteq C_x$ 为完整且合格 forbidden=F 的好响应；$B_x\subseteq\mathcal H_x$ 为需求明确认定的坏响应（例如完整且 forbidden=T；只有需求明确规定时，才另纳入已证缺必需 offer 或时钟违约）。$G_x\cap B_x=\varnothing$。观察缺口、未证完成与未经资格的读取不自动属于 G 或 B。当前证据给出 $G^-_x\subseteq G_x,B^-_x\subseteq B_x$。

设 $e_x$ 是独立获得的「存在一个**目标完整**的响应」证，$c_x$ 是独立完整上覆盖/尝试/退出合同证（必要动作、坏观察与计步均正确表示）。$L_x\cap C_x\ne\varnothing$ 足以给出 $e_x$；其他获证存在命题也可给出它。声明输入存在或 upper 非空并不证明完整响应存在。

当前保守的 witness-producing 分类：

- SAT：所有必需 $x$ 均有 $c_x,e_x$，且 $U_x\subseteq G^-_x$；独立初态、非空选择和必要动作资格另核。
- UNSAT：存在 $x$ 和 coherent lower witness $h\in L_x\cap B^-_x$，或独立需求明确允许的已证缺必需动作等反证。
- 其他 UNKNOWN；source OPEN 与终点已进入但 observation gap 分列。

**命题1（证据细化保持已确定判断）。** 在同一实际语义、$R_x,C_x,G_x,B_x,J$ 和需求下，若新证据可独立证明

$$
 L_x\subseteq L'_x\subseteq R_x\subseteq U'_x\subseteq U_x,\qquad
 G^-_x\subseteq {G'}^-_x\subseteq G_x,\qquad
 B^-_x\subseteq {B'}^-_x\subseteq B_x ,
$$

且已证 $c_x,e_x$ 及反证的同身份、观察、时钟与其他依赖保持有效，则旧 SAT/UNSAT 均保持；旧 UNKNOWN 可以仍 UNKNOWN 或变成任一确定判断。

证明：旧 SAT 时 $U'_x\subseteq U_x\subseteq G^-_x\subseteq{G'}^-_x$，覆盖与非空仍有效。旧 UNSAT 的同一 $h$ 保持在 $L'_x\cap{B'}^-_x$；独立缺必要动作的证也是如此。两确定判断相斥，因为同一合格坏下界被 upper 覆盖，不可能同时位于好区；缺必要动作亦与完整必要动作合同相斥。若旧 upper 含未获证尾部，排除或关闭该尾部须另证覆盖/精化（不能只删 OPEN）；已获证的无关坏 lower 则无需等待其它 OPEN 关闭。

因此复用旧 SAT 证只需核验包含/完整覆盖以及原证明依赖；复用旧 UNSAT 则可直接保持同一个合格反例身份。删掉真正 lower、把已证 T 改标 F、换需求时钟或实际语义，不是此种证据细化。若证据被撤回或假设变动，须重新核对源/环境和依赖，不默认旧结果有效。

## 2. 有限集合问题的锐边界

固定一个输入，考虑独立已证有限闭合 upper 的子问题。$L\subseteq U\subseteq\mathcal H$，$C,G,B\subseteq\mathcal H$ 精确已知且 $G\subseteq C,\ G\cap B=\varnothing$。这一次的兼容模型族**恰为**

$$
 \mathcal R=\{R:L\subseteq R\subseteq U,\quad
                   e\Rightarrow R\cap C\ne\varnothing\},\qquad
 \mathcal R\ne\varnothing .
$$

$e$ 为独立完整目标非空证，若为真须有 $U\cap C\ne\varnothing$。没有额外的跨成员/跨世界相关限制；$e=0$ 表示没有该额外证，在此模型族中允许 $R=L$。OPEN 覆盖义务不在这组有限具体历史中。一般真实关系若有其它约束，下面的充分方向仍可用，但须按真正相容族核验必要性。

**命题2（精确强制性）。**

$$
\begin{aligned}
 &\forall R\in\mathcal R:\quad
       R\cap C\ne\varnothing\ \land\ R\subseteq G\\
 &\qquad\Leftrightarrow
       (L\cap C\ne\varnothing\ \lor\ e)\land U\subseteq G;\\[3pt]
 &\forall R\in\mathcal R:\ R\cap B\ne\varnothing\\
 &\qquad\Leftrightarrow
       (L\cap B\ne\varnothing)\ \lor\ (e\land U\cap C\subseteq B).
\end{aligned}
$$

证明：第一式中 $U\in\mathcal R$（由可行性），故强制全部好必有 $U\subseteq G$；若没有 $e$ 且 $L\cap C=\varnothing$，取 $R=L$ 即反证非空完整；反向由包含和非空直接推出。第二式右边第一项给出每个兼容模型中的共同坏见证；第二项则令每个模型至少一个完整响应必坏。反向，若两项均不成立，则 $L\cap B=\varnothing$；$e=0$ 时取 $R=L$，否则存在 $u\in(U\cap C)\setminus B$，取 $R=L\cup\{u\}$，得到无坏的兼容模型。

两个最小区分：

- $L=\varnothing,e=0,U=\{a\}\subseteq G$。空响应和唯一好响应都兼容，不能签发非空安全；独立补证 $e$ 才可得到正结论。
- $L=\varnothing,e=1,U=C=B=\{a,b\}$。每个兼容模型有坏响应，但没有共同具体坏成员（$\{a\}$ 和 $\{b\}$ 都兼容）。这是确定的**析取存在反证**，不能指定 $a$ 或 $b$ 已发生，也不能签发具体见证或时钟。

后一证据只需要「独立完整非空 + 所有完整候选均坏」，是拟复用的存在证书端口，**并未升级当前只认具体 lower witness 的 UNSAT 报告**；在没有此端口时保留原判定。若完整 upper 已证明必需输入没有任何完整响应，可另证非空条件失败（是否认定为坏按需求）；缺 lower 不能证明这一失败。

实际意义：前一种缺口应获取独立非空证，而不是继续计算已经确定的好值；后一种可先形成存在反证，只有需要具体 witness 时才细化身份。以 $G^-,B^-$ 作保守集合仍保留充分方向，但不声称必要。若额外约束强制 $R$ 必含 $a$ 而旧 lower 没列该成员，或已禁止 upper 中某 $b$ 却未剪掉，区间族就不是精确的兼容族。更不能将不同输入的极端兼容集合任意拼成同一世界。

## 3. 分组何时允许局部复用

在固定闭合 upper 中，对每个 $x$ 取互斥且覆盖的响应组 $F_i$；保留输入、同一响应/历史身份、作用域及观察。需要核验的量为

$$
 \begin{aligned}
 g_i&=[U_x\cap F_i\subseteq G^-_x],\\
 b_i&=[L_x\cap F_i\cap B^-_x\ne\varnothing],\\
 n_i&=[L_x\cap F_i\cap C_x\ne\varnothing].
 \end{aligned}
$$

合并的 exact 集合判据分别是 $\bigwedge_i g_i,\ \bigvee_i b_i,\ \bigvee_i n_i$；空组只贡献 universal-good 的真中性元，不证明全局非空，且未知证据不等于语义否定。$n_i$ 之外仍可有独立 $e_x$。证明由不交全覆盖的集合性质直接得到。

精细拆分一个父组时，可将原已证 $g_i$ 的 universal proof 按子域限制，无需重求该组全部值。原 $b_i/n_i$ 的具体 witness 必须仍属某个真实子组且保持其身份/时钟；如果只有存在析取证，保留析取而不编造某一子组见证。反向以 AND/OR 合并。若已经保存具体 bad witness，增补其它 lower 或缩小 upper 不必重算它的谓词值；若 exact upper-only 情况早有 BAD 值证，补证同一 member 成为 lower 时可复用原值证，但下界资格必须新获证。排除 upper 候选则须有关系排除证明。

只在未决/受影响组补证相关 role 的有资格联合前像、response/offer/tail 和证明依赖；覆盖核验及恢复 member 的成本另计。以上布尔量并非证据扩展、精确计数、最早坏钟或任意未来要求的充分统计量；这些输出须单独保留所需 member refs、exact membership/权重、完整 clock/前缀钟和 first-gap 证据。同一输入有10个好 lower 不证明另一输入有一个；OPEN 不计作一个具体响应。

例如 $TT,FF$ 与 $TF,FT$ 的 P、Q 各自边缘支持和权重完全相同，却对 forbidden $P\land Q$ 分别有1与0个坏响应。联合判定必须先在同一细响应上计算，再投影；矩形组合须另证。允许更多组合的粗 upper 可能支持保守分析，不能产生新的 lower。即使一个粗纤维有 lower 好实例，也不能据此宣称该纤维所有 upper 响应均好。与[联合读出最小性](qualified-role-readout.md)的需求相对商一致。

## 4. 细化观察与完成相位

同一进入相位内的合格角色 $(D,t,\Gamma)$：原有精确 typed value 或已证 ABSENT 保持，原 unqualified 可以获证为 VALUE 或 ABSENT；exact 缺字段不是某个未发现的 Bool。对于 ordered AND，先前 U 获证后可能继续读后项或短路，第一缺读可能移动；原已证 T/F 维持其实际进入读及相应证明。先前 F 后的未读项不因纯细化进入，先前 U 后的未读项在该 U 获证 T 时可以进入。source OPEN 的终端不能因纯观测资格增加进入；补证该目标的 source completion 后，才可能出现终端 F/T/observation U。所以 OPEN 数减少时 observation-U 数可能增加，并不违背命题1。

前缀后续的资格须核对同一 world、owner、epoch、共同细中间 occurrence、continuation offer、frame/外部干扰、ordered effects 和 clock。只有 upper 完整候选具有 model clock2，不等于已获证 known prefix clock2；若仅有前缀1，则当期目标钟仍可能未知。新增目标相位/时域/语义合同并非证据细化。原不可逆坏前缀只有在新需求仍含相同约束、坏观察及时间资格成立时能作新反证；旧末状态安全不推出下一响应安全。

## 5. 固定例子的续证预期及实现边界

[Stage88 合成 joint-response](../experiments/joint-response-identity/REPORT.md)由独立名册和两段 local rosters 接合生成（同一世界有序绑定、不把响应作输入动作）。原[预冻结 oracle](../experiments/joint-response-identity/archive/ORACLE.json)的8点16槽中12为完整 lower、2为完整 upper-only、2为 OPEN 义务槽；原核验64 member/32 point labels。下列为在同一固定条件模型下的**数学证据反事实**，不是新增试验、实际源资格或任意选择真实响应。每次排除、补证均需要独立证据。

| 原点/目标 | 原证据及判定 | 补证情形和预期 |
|---|---|---|
| A / bothTrue | A0=FF lower PASS；A1=TT upper-only BAD，UNKNOWN | 排除 A1 得 SAT；证明 A1 是 coherent lower 得 UNSAT |
| A / mismatch | 两 upper 全好，A0 完整 lower，SAT | 同上任一细化仍 SAT |
| V / noForbidden | V0 全好 upper-only，无非空证，UNKNOWN | 独立补 e 或 V0 lower，数学 SAT；仅 e 无具体 witness 不升级原 owner |
| B / mismatch | B0=TF lower BAD，B1 首相位 OPEN，UNSAT | 补证 B1 相容尾仍 UNSAT；保 B0 原身份/钟2 |
| O / mismatch | O0=FF lower PASS，O1 第二相位 OPEN、prefix1，UNKNOWN | 独立闭合且全好得 SAT；获同前缀 bad lower 得 UNSAT；尾完整仍缺读则未决 |
| E / mismatch | E0/E1 都是完整 RAISE（钟2），q 已证缺字段，UNKNOWN | 仅补相同 source/exit 的证明仍缺读，不填 q |

E 的 bothTrue 让 E1 false 短路、E0 缺读；noRaise 已有完整 lower bad。[Stage87 同一表达式顺序验证](../experiments/cross-language-role-order/REPORT.md)亦显示 Python8 先 K=RETURN 再 B=bool true 为8 PASS，反序为4 PASS+4 UNKNOWN_OBSERVATION；4个 RAISE 均是已完整钟1，不是 source OPEN。顺序改变是需求变化，不是旧需求证据细化；TS19 两序虽均5 BAD+14 PASS，也保留不同逻辑 read trace 和不同 response/journal identity。

[Stage83 条件撤回](../experiments/wave-evidence-dependency/REPORT.md)使 G2 从88 PASS 转为56 PASS+32 OPEN，是证据减少；[Stage84 合成读出](ssa-statement-goal-readout.md)缓存时序变体是新的语义。两者都不属于命题1的保持方向，旧证不得重新授权新关系。

目前可复用的是已有 typed role、精确 member/clock、独立响应覆盖/非空证和 native monitor。这些定理为后续的证据/响应组局部维护、存在证明端口提供依据，但未接入新的通用 solver、任意跨世界模型求解、自动 proof decomposition 或通用证据细化器。此文未运行任何源码或测试，未提升实际 authority。
