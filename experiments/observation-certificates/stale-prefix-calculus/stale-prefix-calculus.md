# SBS：跨效果边界的陈旧捕获、双余式与前缀敏感判定

承接两个独立已验收的实际 source 实验。Paint 固定 6f740969ae0c6188e6845a9d62995f7890981669（prepare/reorder/Store/edit/preview/listener）。Storybook 固定 9e3353d39418f1577248dfe74d986099ebd4e16f（nativeSync/await/CAS/deferred 回收/退出）。本轮只读已接受的 9 个 source-bound artifacts，逐文件 SHA 检验；不重新执行 App、native、Git、现有 checker 的源码提取或使用任何 solver/Codex。数学定理独立于这两个应用，机器 sanity check 与已有原件受控 lower evidence 严格区别。

## 1. Cut 是 theorem 的类型，而不是注释

设状态 x 包含所需的 owner identity 与资源状态。一次尝试捕获 c（可包含 x 的某个投影、版本或能力），预先计算计划 p(c)。执行过程中存在一个带效果的关系 E，从捕获后的世界 z 到真正应用计划之前的世界 z'。世界应至少包含：

    z = (c, x, m, κ)

其中 κ 为同一 attempt/资源 owner 及相应 generation 的身份，m 是发生过的、对该需求必要的 prefix 监视值。E 可以含多个写、await、同步 listener reentry、未知外部函数；同一个 c 与 κ 必须沿关系携带，不能逐段选择独立 witness。对于查询中需要排序的效果，m 必须记录相应顺序信息；对「是否曾发生某类 effect」的查询可只记录存在性标签（第3节）。不同 cut 即便同样读出 q 值也不是同一个关系域。

固定批准的 action 字典，例如 a=apply-old（用 c 的计划）、b=abort（产生失败/拒绝）。R_a(z',o) 是从真正应用 cut 出发的可能 suffix 行为，o 包含输出/终端状态/后续效果。G(z',o) 是独立提出的要求，例如不覆盖 z' 上已合法完成的其他编辑、结构不变量、失败不提交本次写或更强的失败无任何已发生效果。每个 action 的准确安全余式定义为：

    A_a = {z' | 对每个 o，R_a(z',o) ⇒ G(z',o)}。
    Safe(z') = {a | z' ∈ A_a}。

若规格还要求 action 可执行、必须取得终态或服务进度，应在 A_a 中另加相应可用性/终止条件。例如关系非空只保证存在一条 suffix，而不是所有执行终止。不能靠空关系使全称安全虚成立；下面公式纯安全部分本身允许空关系，涉及 progress 时须使用扩展后的 A_a。这个余式关注真实应用前的 z'，不是旧 capture c 的结果自洽就够了。

## 2. 二分支 cut 余式、旧 guard 的有效性和可精化部分

**定理 1（跨效果 guard 的精确必要充分条件）。** 在实际应用 cut 的可达集合 T' 上，布尔 guard g(z') 决定 a 或 b；该策略安全当且仅当

    T' ∩ g⁻¹(true) ⊆ A_a，T' ∩ g⁻¹(false) ⊆ A_b。

直接代入 Safe 定义即得。对于早期 cut 可达集合 T，若在 E 之前已经确定分支，且两分支都执行这个 E 再运行对应 suffix，充要条件改为：

    T ∩ g⁻¹(true) ⊆ Pre∀_E(A_a)，
    T ∩ g⁻¹(false) ⊆ Pre∀_E(A_b)，

其中 Pre∀_E(A)={z | 每个 E(z,z') 都有 z'∈A}。证明：展开关系复合关系与两个条件，逐个真实共同见证 z' 得相同全称命题。按分支实际执行不同 E 时，必须分别使用 E_a 和 E_b；若 false 在 E 前立即 abort，则应使用该真实 abort relation（不是假装先走 E）。若过渡途中本来可以终止/抛错，需将那些 terminal-prefix 路径单列入相应 action relation，而不能只检查能到达 z' 的继续分支。

其工程用法：不能因为 guard 的 AST 检查正确，就把它沿未知 effect 复制到后面的 cut。若已知一条晚期充分 guard g1⇒A_a，则早期接受 g0 充分，当且仅当要保证其通过的所有真实 E 后继满足相应安全余式；证明 E 将 g0-true rows 映到 g1-true rows 是其中一条足够证书。保持 guard *真值*即可，不一定保持全部字段或完整 state；若一次查询只关心接受分支，false 是否依然 false 也非必需。反之，若 E 可能跨过这个边界，应在最后一个相关作用之后重新取 guard 或验证一个更精确的残余接口。所谓「最后一次」包括 guard 求值自身的 getter/callback、最后写之前的其他调用、重入与跨线程；尚未证明无隐式作用的 guard 不能凭源码位置获得原子性。

**定理 2（精确与一侧 coarse/fine guard policy）。** 给定 observation q:T'→O，可实现的策略只能使用 q。对每个非空 fiber F_o={z'∈T':q(z')=o}，存在安全确定性策略当且仅当交集 ∩_{z'∈F_o} Safe(z') 非空（有限 action 字典，逐 fiber 取一个共同 action 即充分；必要性由同一 observation 必须返回同一 action 得）。所以：
- 若每个具体 z' 自身有安全 action，但 fiber 交集为空，这是观测损失；可以针对造成冲突的状态对/有限不相容核局部 refinement。对 q 的真正 refinement 将每个 fiber 分成子集，原可选 action 仍可选，不会使已存在策略失效。
- 若某个真实 z' 已有 Safe(z')=∅，这不是观测损失；任何精度甚至完整状态都无解。必须改变 action 字典（例如重算并提交）、效果/事务边界或要求本身。不能用更精细的日志掩盖此矛盾。
- 若要求只是不出错且任意拒绝都合法，则 reject-all 可能是有效策略；不能在没有明确服务要求时宣布 observation 不充分。下述 Paint policy 明确要求对 fresh 计划应用、stale 计划不能原样覆盖，故 abort 并非 fresh case 的任意默认。

一侧证据：真实 cut 可达 L_T⊆T'⊆U_T，逐状态真实安全 action 集的界 S⁻(z')⊆Safe(z')⊆S⁺(z')。在全部 U_T fibers 中交 S⁻ 非空是充分肯定证书；只要某个 L_T fiber 上交 S⁺ 为空，就没有安全的 q-策略。证明分别取实际 fiber 子集、取已见真实状态子集以及 action 包含关系。二者都不成立时返回 UNKNOWN 或继续局部 refinement。S⁻ 可由 suffix 的保守上界逐输出证明 G；S⁺ 可借已证下界中的实际坏 suffix 排除对应 action。若要求可用性、终止或 fair progress，需要另外证明，不可通过「没看到坏输出」推断。上界里的假候选不能直接制造真实冲突；下界必须是同 scope 的共同 witness。

这给一个可验证的 obligation graph：绑定 capture/owner/attempt、要求、cut 和 observation；分别核对 E 的 coverage/效果契约、局部 suffix residual 的 polarity 与共同 witness；核对实际 guard 时刻及每个 fiber 的共同 action。可以复用既有 source-directed reduction/guard proof；但旧 query 改 cut、改观察或缺 callback frame 时必须失效，不能只重新封装 digest。

### 与陈旧覆盖的更窄定理

实际可用的充分条件通常比完整 x 相等更弱。若状态拆成 (u,v)，计划只由 u 计算，其确定性局部写为 f(u)，其余 v 取应用时的当前值；旧捕获 u_c 的 apply 写 (f(u_c),v_now)，在当前状态重新计划写 (f(u_now),v_now)。若规格仅要求 post-observation π(f(u),v) 一致，则旧计划在这条观察下安全恰当于两者 π 相同。特别是全写区域观察时等价于 f(u_c)=f(u_now)；u_c=u_now 充分但非必要。证明仅把真实 update 两个结果代入，要求 frame 不被隐式作用打破。若规格还比较 action 效果/成本/前缀，不可仅比较最终 state；需在上述带 m 的 G 中同时核对。此为选择 capture 支持与 residual 相关边界的办法，而非提倡所有字段 version 一致。Paint updater 从 *当前* doc 展开非 layers 字段、用已捕获 layers 覆盖树，因此不需要证明全部 doc identity；需要证明被覆盖树的兼容性及后续作用边界。旧计划造成的结果偶然与 fresh 相等也可能安全，不等于旧 guard 本身成立。

## 3. 前缀监视与无法由 refinement 消除的冲突

为避免将完整 history 塞进状态，若要求只依赖某些 occurrence 是否曾发生，选标签集合 M（须区分 owner/attempt，有真实 token/关联证据）和 μ(h)=已发生标签集合。对串接 h,k，μ(hk)=μ(h)∪μ(k)，所以在每一步仅携带这块有限监视值即可；它对该类存在性观察**精确**。例如 preview_commit、requested_commit、foreign_commit、write_request 是不同标签。要统计次数、配对真实 effect ID、顺序或「commit 之后失败」等属性，集合不是充分摘要，改用带身份关系/有序监视自动机。若一个 DFA 的状态转移正确 encode 目标语言，那么 h 的可续摘要为 run(DFA,h)；追加 k 用递推转移即可。两段共用实际起止状态，不能任取各自可达状态拼接。没有观测到 native_commit 不是观测到 absence；对不完整 prefix 用可证标签下界与可能标签上界，不能把 unknown 当无效。

**推论（单点 prefix 阻塞）**：假如规格要求某 terminal-failure 无任何某类已发生效果，而 z' 的真实 prefix 已包含该标签，则每一个会终端失败的 suffix 都违反该规格。因为追加 k 的 union 保留已发生标签，后续 abort/clear/恢复 state 不删除它。若同一 z' 上旧计划又不能安全提交，则在 only-old-apply/terminal-abort 行动字典中 Safe(z') 可能为空。这里的不可满足是 prefix 与 action 语义造成，不是 projection 太粗。若要求的是「最终状态无残余」而非「从未发生」，补偿有可能满足不同规格；这不能改变原 occurrence 命题。若允许重新规划并正常终止，或把先前合法 preview 的 commit 定义为另一事务，action/规格已经改变，需要重新评估，不是原矛盾被自动解决。

## 4. Paint：同一个早期 guard 的两个 context 与真实前缀

归档 AST/frozen source 证明正常 reorder 子程序满足局部树定理（真实 prepare、唯一 owner、锁/kind、深度余式、count 守恒），useLayerDrag.finish 的检测为 before.doc.layers 与 pointer.drag.layers 引用相同。然后预先计算 layers，editor.edit 先 commitPreview→publish listeners，再 apply 捕获的 layers。真实受控 store fixture 见 paint-composition/results.json：前置检测通过，发布 v2 [a,b]，一次订阅者同步 reentry 新增 c 发布 v3 [a,b,c]，随后旧 updater 发布 v4 [b,a]。此时 structure validator 仍成功。它是 old-apply 不保留 intervening layer 的同 scope lower witness；不是 production 真实 listener/React 可达性证明。另一个已验收无-preview normal fixture 观察到正常 reorder 版本推进/发布，表明 admitted scope 有正常 fresh 路径。

提出一条明确的二 action policy 规格：在真正 application cut 的逻辑树与 capture 兼容时服务旧 plan，否则不可原样覆盖而应 abort。这里 compatibility 保守取同一合法不可变逻辑 root/真实 prepare（不把原 root 引用自动当完整胜任条件）。在选择了这条规格的两类声明模型中，fresh row 的 Safe={apply-old}、stale row Safe={abort}，后者的 abort 是 hypothetical rule 分支的合同：不会 requested commit，而非已经在程序中实现/实测的修复。模型不宣称这两 row 穷尽 production 或任意实际 API 的全部执行。

- P-early：两个 row 在 earlyFresh=true 的同一 fiber，交集为空。旧 guard 不能区分两个 cut context，实际 stale reentry 已见证盲目 old apply 的坏结果。
- P-late：观察 lateFresh（在 preview/callbacks 已结束、真正应用前）区分两类 row。条件 policy 可证；晚期接受后仍须有 **no-further-relevant-interference-through-requested-commit** 的合同，以及 authenticated drag、逻辑 root 不可变、abort 不提交 requested move。未证明所有 callback/owner 都满足这些；实际源码也没有由这个试验改写为晚期 guard。
- P-late-atomic-error：若额外要求 terminal abort 无**本次 operator 已发生的 preview commit**，stale row 的 prefix monitor 已见 preview_commit，而 old apply 会覆盖 c。此处 Safe=∅，哪怕同时观察 lateFresh 和 previewCommitted 或完整 state 也不能在两 action 字典中满足。归档实际旧 apply lower 见证后一个冲突；前一个冲突由不可擦除的 occurrence 规则及声明 abort 语义推出，而非已运行的假想 abort trace。允许重算为第三 action，或设计 rollback 最终状态的不同要求，需要再开新的规格/证明。

真实 Store 另有三个 error scope 的 lower：无 preview 的 validation rejection（版本不变、发布0）；有 preview 的 validation rejection（版本推进、preview commit 已发布一次、无 requested commit）；正常 requested commit 后 listener 抛错（版本已推进、requested order 落入 store）。terminal=error 同一观测不够；publication count=1 也不能区分后两者。监视器必须区分 requested_commit 与 preview_commit：若失败禁止「本次 requested commit」，前缀 preview 仍可允许；若禁止「任何 own local commit」，preview 已构成反例。这些只关于 local Store/history/version，不是持久文件写入或真实用户数据损失。

## 5. Storybook：同一个 scalar 判据何时足够、何时因 cut/观察而不足

已有 obligation-closure source 证书在 await/verify 正常、written 已置真、finally 局部 deferred 为 falsy、同步无隐式副作用的 cut，给出精确引用关系：记 guard 前 nativeState=N、expected=E、捕获 state=S。

    N_after = S if N=E else N.
    ImmediateReturn(S) iff (N=E or N=S).
    ExecuteClearVersionKind iff (N=E and project.state=S at that branch).

最后一项是执行 clear assignment，而不是一定改变此前 versionKind 的值。允许 E=S 的退化情形，比较关系的所有一致组合共 5 类；再乘 local state 与 S 的相等/不等共10 row。此完全刻画的是上述条件路径的所选 observation，不是它们 production 全可达。已接受的实际三个受控原件运行都曾在 await 期间重绑 nativeState；最终 N=E、S、other，对应 return/return/continue，versionKind cleared/raw/raw（local state=S）。旧全历史 N=E invariant 不必证明；在正确 cut 用实际关系重新判断即可。

- S-return：q=(N=E or N=S) 是立即返回分类的足够 observation；两种 true identity 可合并。
- S-return-plus-clear-coarse：若要求同时区分 clear assignment，q 仍为 true 的两个实际 fixture 已给 distinct required outcome；在符号模型中还包括 localEqS=false 的情况，冲突成立。无须猜另一个业务字段。
- S-return-plus-clear-fine：q=(eitherIdentity,clearGuard) 可精确区分这两个要求的联合输出，只产生 continue-keep、return-keep、return-clear 三类。不是完整后续 state 的最小商。
- **改变 effect cut 的负控**：即使相同 N/E/S，在非空 genuine/fixture deferred 回收路径，N_after 可以再变。归档实际 success+above fixture 在正常 mocked transport success、base captured E，deferred 真正回收且 accepted=true，下一轮 call 被 STOP_AFTER_FIRST_ATTEMPT sentinel 停下；baseIsSubmitted=false。它明确否定将原 no-deferred 即时返回规则扩张到该受控路径。sentinel 只标记继续，不是 product 终端失败。cut premise 不可删，不能通过重封旧 certificate digest 复用。

另外，真实 switched-after-mock-resolve fixture 的 request occurrence 在 PROJECT_WORKSPACE_CHANGED terminal error 之前，同一 fixture attempt 的因果顺序有独立证据。因此「workspace error ⇒ 未发出写请求」被 lower 反驳。若换成「native production workspace error ⇒ 无真实 durable commit」，没有同 attempt 的 native effect receipt/owner-generation 关联，仍 UNKNOWN。这是两个不同 prefix monitor 谓词和 scope；不能把 mock resolve 当生产 durable effect。已有 Storybook effect-contract 的 native genuine event 两负环定理仍依赖那些尚未闭合的 native 环境前提，这次不把它们擅自关闭。

## 6. 可执行证书及负控

    python3 check.py > replay.json
    cmp replay.json results.json

两次结果逐字节一致。manifest.json 显式给 artifact pins、scope、cut、requirement、observation、premises、拟定 policy。checker 使用固定 source-bound archive 中已验收的 function/slice SHA、source revisions、实际受控证据；独立构造声明关系/引用 equality types，算每个 fiber 的共同 action，再核对 policy 和 context digest。不是自动从任意源语言提取所有效果，也未重跑原 source/Git/driver。源码实际 owner/parent actor 与回调闭包、运行时 data/外部实现语义仍是必须独立证明的 obligation。对未闭合条件的 outcome 明确 CONDITIONAL；可见的 production durability 仍 UNKNOWN。

六个 query 结果：P-early 观测不足，P-late 条件策略，P-late-atomic-error 单点无可用 branch；S-return 条件源分类，S-return-plus-clear-coarse 观测不足，S-return-plus-clear-fine 条件精确源分类。另对 Paint local error prefix 和 Storybook request/durable error scope 独立核对。证书不宣称这些承认的声明 rows 穷尽任何真实应用。

8 个负控：缺 guard（同 fiber 不可决策）、把晚期 read 提前用于早期 cut、无依据声称 no-reentry、漏掉最终复查后的 frame 契约、重新封签旧 proof 但换需求/observation、改变 deferred-effect cut、漏掉 falsy-deferred premise、将 Storybook 条件 cut 升级为 production，均拒绝/标记不足。额外 8,192 个两状态两 action 的一侧纤维有限代数 sanity（2,576 正肯定、272 负无策略证书，均与实际小模型一致）、1,024 pre-effect residual 枚举等价检查、64 prefix union 组合。它们检验有限 checker，不是一般定理的替代证明；一般结论来自第2–3节的量词/包含关系。

实践上，这个模式让统一 IR/solver 不必一律保存或分析所有历史：先确定实际 guard cut、capture 依赖和 prefix observation，允许以 verified frame 或局部 effect residual 跨一步；若不能，则仅向相关介入者回溯，或改变检查时刻。细化 observation 的目标是消除纤维中可选 action 冲突，不应把一个具体 cut state's Safe=∅ 当成需要更多状态位。后者要求检查真正的事务、退出、重入或重算策略。实际应用层的两案例说明这一区别，不声称给通用解法或生产 bug 的诊断。
