# Python retained-reference cut：当前值商、精确目标商、未来继续语言

只基于固定旧归档 async-frame 的两个 retained cut model records（曾逐点与原隔离 source prefix 比较），以及已发布 sbs-core-spec/qualified-role-readout/response-evidence-refinement 的资格方向。以下是静态数学判断和明确声明的 symbolic controls；不重新核验当前源、执行旧 native runner或实际应用，不生成新的实际源/指针/调用钟/广域 source proof。

## 1. 精确局部例与最小可见修正

旧归档 experiments/observation-certificates/async-frame/results.json SHA1db61c28…，replay 同 bytes。原 PagedContextEngine.process_query 只观察 first await 后 candidate_manifests cut；不是 enclosing method return。归档实际 source prefix 的 runner 先计算 model/native 并断言相等，再存 model row（run.py L243–244），探针原 record 由这些 cross-checked rows 产生；没有 raw runtime pointer identity/所有2176行原对象的日志。旧计数8704 native comparisons 和68 environment words 是历史范围资料，不补齐本次两行以外的 carrier。两点的原 mode=actual 是旧登记命名，不代表当前实际 source/runtime。

固定初态 initial_index（I indexed A、B free）、synthetic query，条件 normalized router IDs=[B,I]（环境响应，不是公共可操控选择）。原 probe 2 clear_old_alias 与 probe 5 irrelevant_write 分别 isolated reset world。设 E=before.offered，J=afterPrefix.requestAfter，R=afterPrefix.returned，L=afterPrefix.liveProjection。两点所有 E,J,R 均为同一个合格 canonical manifest vector M=[I,B]（286 canonical JSON bytes, SHA2b568922…）；clear 的 L=[]，irrelevant 的 L=M。此处等式是 canonical typed values，不是内存指针/物理 bytes identity。源码条件含 retained ips_all,p_all across await，old allocation 仍可访问；clear 重绑 current owner roots 而非清除 old referent，irrelevant 只改不在 manifest observer 的 Page.content。真实动态 owner/lifetime/其他 aliases 仍未知，不能把同名引用当作两世界的一条连续历史。

固定两行的 exact readout（forbidden真为BAD）：

| goal | 数学好条件 | clear | irrelevant |
|---|---|---|---|
| entryFrame | R=E | PASS | PASS |
| requestImmutable | J=E | PASS | PASS |
| liveOwnerFrame | R=L | BAD | PASS |
| jointEntryAndLive | R=E 且 R=L | BAD | PASS |

原 router IDs 正覆盖这两个例子的 offered 名册；较一般 selection subset 不应采用 R=E 作为普遍 entry frame 约束。表中两个 PASS 只证明固定比较集，不是完整源上界；两 BAD 是旧条件模型中同记录的反例，不是当前实际 caller/runtime violation。cut status=VALUE 与源方法 RETURN 不同，whole invocation clock null。

**命题1（目标的最小精度）。** 令 $X$ 是保留细身份的固定合格 cut roster；$V_Q:X\to Y_Q$ 为给定独立需求的精确输出（按目标含标签、定义性/首诊断、相位和钟、必要证据 strata）。一个 lossy projection $\pi:X\to Z$ 对该输出精确当且仅当

$$
 \ker\pi\subseteq\ker V_Q .
$$

证明：若输出经 $\pi$ 因子化，同 fiber 必相等；反向定义 $\bar V_Q(z)$ 为任一 fiber member 的 $V_Q$，良定义性正由包含得。恢复逐成员输出仍需保留 exact membership/weights；要具体 witness/journal 则另保原细身份证据。对一族需求取各 kernel 的交；未资格化 observation 不得被伪构造成常值。

在本例 $\pi_0=(E,J,R)$ 两点同一 fiber，entryFrame/requestImmutable 因子化，liveOwnerFrame/joint 不因子化。为同时保持这四项的 label（而非重建今后任何 L）增加一 bit $b=[R=L]$ 即充分；clear b=0 与 irrelevant b=1，且任何修复这一 fiber 的精确摘要须至少能区分这两种值，故在区分容量意义上是最小。并非宣称该 bit 的真实获取免费：它须由独立合格的同记录 R,L 读取或其已证明 joint frame 产生；当前只承接旧归档，未增加当前 observation permission。

更一般 joint 目标使用 ordered AND，已证 R=E 为假时后项不必取得 L；先项 U 亦停，只有已证真域需要判 R=L。故可在该当前活跃 fiber 上按此 Bool 前像作**需求特定细化**，不必为了旧 entry/request 目标存每个 live 值。若新目标要返回 L 的精确元素、journal identity 或观测不同字段，需相应更细信息，不可把这 bit 当作完整 source 状态。对 evidence withdrawal/new view 必须重新核对 complete/role/clock 等证明支撑；保持数值不等于保持资格。

## 2. 从当前相等到未来继续语言的必要充分条件

固定源/初始/环境和控制合同、作用域及 typed observer family O、目标 horizon H 和 clock。对细前缀 p，令 $E_H(p)$ 是同一真实细历史/世界的合格可继续轨迹集合；可以是截至 H 或本目标完成/明确停止的尝试，须纳入 required offer、非完成/拒绝、终态及相关前缀事件等**目标需要**的区别，不能只取成功路径而删未决。未来需求使用原 actor/owner/epoch 和合法观察机制，不能从 proof-side hidden labels 提供额外运行时读取或控制权。OPEN 是未关闭的覆盖义务，不是人为增加的具体终态。若要论 eventual progress，须另处理无限/非完成行为，而非由每个有限观察词虚构终止。

给定已资格化 context 中**联合** suffix readout $\lambda_O$（如有多个合法共同角色，将同一响应中的顺序/定义状态/clock/exit/target 标记一并投影），定义

$$
 \mathcal L_{O,H}(p)=\{\lambda_O(v):v\in E_H(p)\}.
$$

这是指定语义/horizon/observer 的未来语言，非 raw source journal 或路径 multiplicity。两个 suffix 都意义为同一 word 的情况，不应因别的 witness/发生次数而重算词数。若要求 multiplicity、具体 member identity、实际观测序列或策略，把对应结构另列入目标并独立资格化。当前 readout $V_0(p)$ 与非空/相位适用性也须按需求保留。

**命题2（未来语言的精确商）。** 若 $E_H$ 与投影在同一 scope 都已完整 qualification，且允许的需求族能区分任一不同 projected word（例如获准的“存在 word w”单点查询，或禁止某个单词的全称查询，按相同完整目标范围），则投影 $\pi$ 对所有该族的纯 suffix-support 查询精确的必要充分条件是

$$
 \pi(p)=\pi(q)\ \Longrightarrow
 \mathcal L_{O,H}(p)=\mathcal L_{O,H}(q)
$$

（同时保持任何被问及的 $V_0$、phase/定义性与非空/offer 信息）。证明：充分性任一关于该语言的查询经公共 fiber language 计算；若两个语言不同，取对称差的 word，合法 separating query 的答案不同，反驳相同摘要。对受限需求族只能断言其查询输出相等（传统目标相对 kernel）；不能默认所有单点词测试在其授权观察/DSL内。等价需要的是同一联合 suffix projection（若请求多个值的合取，则不能分别投影每个 value support 后取交）；同单独观察的语言可能有不同 joint response 相关性。

若似乎当前值相等却担心未来差异，判断依据不是 memory hash，而是**可否在合法未来 context 区分**。两种对旧 Python 记录的 symbolic continuations（没有从原 source 实际继续）：

- 若另证一个未来同-owner fresh read 在这两个细 cut 上合法、目标边界与 observation 时点绑定、无中间相关写/epoch变化，且 exact value=L，则该 read 的两个 suffix 分别携带 [] 和 M，立刻区分 $\pi_0$。这需要真正的 same-world continuation/读取资格，不能因现有 L 数值存在就称原程序果真可执行此读。
- 另一声明符号模型只许可读取已保留 R，且无其它 owner-dependent action/target/观测，未来每点仅该固定读，两个语言可同为返回 M。虽然 latent L 不同，restricted observer 下并无区分；没有必要无条件精细化全部状态。

这说明 $\ker\pi_0\subseteq\ker V_{\mathrm{entry}}$ 和 $\ker\pi_0\subseteq\ker V_{\mathrm{live}}$ 是不同当前命题；二者都不等同于未获证的 actual continuation equivalence。原 Python source 只给上述两个第一 await cut，不提供任意未来 call/goal 的 $E_H$ 资格。真实未来是否区分仍 UNKNOWN。更粗观测等价只是相对于特定观察协议，不是物理同一对象或语义等同。

## 3. 部分证据与安全、共同词、见证分别维护

如果仅有同语义下语言上下界 $L_p^-\subseteq\mathcal L_p\subseteq L_p^+$，严格保持 typed word/clock/phase/source/world，未闭合 carrier 时 upper 仍有外部覆盖义务，不能将目前枚举词当 complete。两个实用充分判据：

- 已有 $w\in L_p^-\setminus L_q^+$（q upper 真实完整覆盖该 word 的可能性）即可**证非等价**，保留 p 的合格 coherent witness；若 q 未闭合，不能作不存在结论。
- 若 $F$ 为非空精确 fiber，且所有相关 upper 已覆盖，在共同 typed vocabulary 内
  $ \bigcup_{p\in F}L_p^+\subseteq\bigcap_{p\in F}L_p^- $
  则所有 actual languages 相等（两侧由包含夹住）。此为强但可核验的 equality certificate，并非 evidence loose 时的必要条件；也可由独立 simulation 资格证等价。仅 lower supports 相等不足，upper 相等也不足。

对于上目标的保守聚合，$\bigcup_{p\in F}L_p^+$ 某 eligible BAD 只是待分辨；若全在已证 good set 内，且每个必需 input/完整目标有独立 nonempty/attempt/exit coverage，则可证明该 fiber 的 universal good。不能把一个成员的非空证给其它成员。$\bigcap_{p\in F}L_p^-$ 内的词提供每个成员各自至少一条 coherent 实现（$\forall p\,\exists$ witness），不保证同一个物理见证、同一世界的拼接、或有一个可执行的统一策略（$\exists$ 共同策略面对所有 p）。lower union 只支持至少一个 member，不是逐成员可达。

在实际接口里可先复用已确定当前 goal 的原 fiber，只把不足的新目标局部细化，保持 unchanged qualification；未来 language equality/extension 证须另带相容 source/phase/owner/epoch/clock 的 transport。改变 source/requirement/实际 observer/menu 或 clock，即使碰巧旧数值/样本词相同也不能迁移结论。这与前一证据细化和 Storybook terminal-transport 的条件一致。

## 4. 为什么未来语言相等仍不自动是逐步行为商

以下是独立 finite symbolic controls，不涉及实际 Python runtime。一组可见合法动作词：p --a--> r，r 有 b 和 c 可继续；q --a--> s 或 t，s 仅可继续 b，t 仅可继续 c；s,t 的当前观察和 r 相同，所有 b/c 后均 terminal 同观察。两根的完整合法词均 $\{ab,ac\}$（前缀 support 也同）；但 a 后的 successor languages 分别 $\{b,c\}$ 与 $\{b\},\{c\}$，逐步后继支持不等。这是精确语言等价比强局部商弱的最小类型反例。若将 a 后环境分支隐藏、b/c 为 caller 必选且不得预知分支，p 可统一选 b，q 对两个世界无共同合法下一动作。只看合法词 support 会丢失这一统一策略条件；若观察语言明确包含实际 offer/拒绝或多世界策略结构，相应新目标须另核验（不能宣称此例对该更强语言仍等价）。

**命题3（强局部充分证与有限构造）。** 给定一闭合已资格的 labeled transition model，声明标签包含完整合法 action、typed response/effect/observation、阶段/clock 增量（在固定目标上）、相关 authority 及前缀坏标记。若一个分组 $\pi$ 保持 initial/terminal/current required observations、enabled/required offer、控制主体和目标边界，且对同组任意 p,q，有

$$
 \{(\ell,\pi(p')):p\xrightarrow{\ell}p'\}
 =\{(\ell,\pi(q')):q\xrightarrow{\ell}q'\},
$$

则按类的边支持是该固定模型的精确 strong quotient：任意 concrete edge 投影到 quotient；任意 quotient edge 在当前 fiber 每个真实模型 member 都有同标签的某个可提升下一步。由长度归纳保留 finite prefix/terminal 支持（需按目标保持初终观察及 clock），但不等于 path 或 actor identities 的重数保持。若真实源关系不是精确闭合模型，上下覆盖和实际 coherent lifts 仍逐项独立核验。弱/隐藏 step 需另证明有限 lift、前缀安全及 divergence，不由此定理免费得到。

一个实际可检验的有限精化：$P_0$ 按已资格 current/phase/offer/clock-relevant 等目标属性分组；每一轮按旧组与该 state 到上一轮类的完整 labeled successor-support signature 再分割。每次严格分割增加类数，有限 N 状态最多 N-1 次严格变化；达到稳定分区则上式成立。第 h 轮按归纳给 h 层 branching observation 保持，故 suffices finite h-step 诉求；对一般 nondeterminism 并非 coarsest trace-language quotient（上反例）。不任意合并独立标签的 successor coordinates。检查精确标签/同组 membership/覆盖须付相应成本，不作本次耗时/性能估计。

若欲把商用于**策略**而不是路径存在，另需声明谁选择 action、哪些 response 是 environment，局部模拟覆盖各真实环境响应、每个共同 observation belief 的合法控制菜单以及实际 observation delivery。新 quotient state 不得使 hidden p/q 变成 controller 免费可见信息。即使强关系 quotient 保留全部标签路径，若 policy 看到证明侧细态而非真实 authorized readout，策略迁移也不成立；需在原观察协议下统一构造/核验策略。

## 5. 接入边界与已冻结接受条件

两旧 records 可支持严格的 exact-cut labels 与一位 target-specific refinement（two classes from one returned-value class），需保存 distinct world/member/source/role identity，不能把 canonical M 相等重标同一真实 observation/witness。旧 archive 不具备完整2176成员表或实际 runtime pointer/未来语义 qualification；有 BAD 也仅固定 source-conditioned comparison 的原模型记录反例，全域 source/actualRuntime 仍 UNKNOWN。未来若独立获得合格 next-source transition/caller/fresh read 契约，按 Cont(p) 与 local simulation 判新观察需要的细化，而不是直接将旧 L 的预料导出源结论。

本报告的实例来源是原 async-frame 两 raw probe records、prior typed caller source qualification/alias environment proof、fixed 独立 oracle f4ae318b…；未来语言 examples 是上述独立 finite symbolic 关系，不是实际 source 或已测试代码。未执行原 runner/native/current/任何新 test，无速度或 arbitrary source concurrency 断言。
