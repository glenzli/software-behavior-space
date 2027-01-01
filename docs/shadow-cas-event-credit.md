# 局部事件信用与共享原子状态：Shadow 的条件组合界

数学研究札记，连接[有限时域秩](horizon-rank.md)、[有资格切面](qualified-cut.md)和[联合响应](response-evidence-refinement.md)。以下使用归档的真实 CAS 源片段及已验局部条件单元，定义独立的有限数学调度模型；不增加当前源/实际运行资格。不会把 selected CAS 钟当成物理时间或完整方法完成钟。

## 1. 固定局部单元与声明的组合模型

Shadow 原 [claim_terminal](../experiments/observation-certificates/shadow-preview-cas/claim-method.rs) 在 token lookup 后对 state 执行强 CAS1，观察 CANCELLED 后进入同一 state 的强 CAS2。原 [局部证据](../experiments/observation-certificates/shadow-preview-cas/evidence.json) 中四个获证条件单元如下（original.rows 零基索引）。记 C=CANCELLED、T=TERMINAL_CLAIMED，Z=Cancelled、X=TerminalAlreadyClaimed。

| 行 | phase | shared in/out | response | next | terminal increment |
|---:|---|---|---|---|---:|
| 4 | 1 | C→C | observed_cancelled | 2 | 0 |
| 5 | 1 | T→T | X | done | 0 |
| 7 | 2 | C→T | Z | done | 1 |
| 8 | 2 | T→T | X | done | 0 |

行6 CAS2/ACTIVE 原证明确为 UNREACHABLE_IF_MONOTONIC，不可忽略可能 regression 的新环境。CAS1 观察 C 只是该 invocation 进入 CAS2 的资格，不是终端 claim 或成功 cancellation 的完成事实。

声明模型：固定 $n\ge1$ 个不同 invocation，均已获得同一 live retained Arc allocation $\alpha$ 与 entry lineage/epoch；初始 shared state C，全部 actor 位于 phase1。四行构成此数学模型的完整局部 CAS 响应合同。每个 selected step 选择一名未 terminal actor 的**自身下一** CAS occurrence，处于同一 $\alpha$ 的原子修改序中。进入 phase2 需要本 actor 的合格 CAS1 C 观察，绝不能借另一 actor 的重试证；shared state 此间可因模型内另一 claimant 变为 T，但共同资源、世界、顺序、生命周期及 frame 组合资格必须保持。无其它 writer、新 actor、reset/regression、idle、interruption 或未证中间 step；只计 selected CAS microstep。讨论全体终态时取不能继续的最大合格调度（非任意提前停止前缀），目标是每 actor 的 modeled terminal CAS branch outcome 已确定。

源中真实 token→Arc/epoch lookup、外部信号、实际 actor offer/进度、外层返回/释放、cache/UI publication 尚未由此资格化。参见 [原 source boundary](../experiments/observation-certificates/shadow-preview-cas/source-boundary.json) 与 [lookup 义务](rust-lookup-obligations.md)。$n$ 的一般化是上述四行在明确固定多人数学模型中的条件组合证明，并非已获证现实任意 n 调用。

## 2. 局部剩余事件信用的组合规则

设有限 actor 的声明转换状态为 $(s,q_1,\ldots,q_n)$，$s$ 为 shared store，$q_i$ 为局部阶段。计价事件是一次合法选择 actor 下一 step。在可达域上设整数信用 $r_i(s,q_i)\ge0$，且 $r_i=0$ 当且仅当 actor 达到本次 declared target。若每次选 i：

1. 共同世界/资源/phase/资格的 glue 与 frame 已证；未选 actor 的 $q_j$ 保持，但 shared $s$ 可改变。
2. $r_i$ 至少降1，且所有其他 $r_j$ 在该 shared 更新下不增；

则总势 $\Phi=\sum_i r_i$ 每步至少降1，从当前状态连续进行的计价步骤至多 $\Phi$。证明：对 own-decrease 与其它 nonincrease 求和，长度归纳即可。若 shared 更新可能增加他人信用，另一充分条件是获证非负整数信用 $c$ 单调下降，且每个计价 step 已证

$$
 \sum_i (r_i'-r_i)\le -1+K(c-c'),\qquad K\ge0.
$$

此时 $\sum_i r_i+Kc$ 仍每步至少降1；新增信用须真正由已消耗 shared credit 支付。

排名界本身只排除无限**计价**步。另有独立义务：非终态至少一个下一计价 step 有完整合法资格，所考察调度取该关系中的最大路径，没有允许在正势停止的未决 tail、死锁或无限不计费 stutter。在这些前提下，任何最大调度以给定势为步数界抵达目标，否则未达目标却停止与独立 enabledness 矛盾。没有从 local rank 推断物理调度、公平性或现实时间上界。

这给出可组合 certificate 的局部检查项：各 admitted guard/step 的 own-credit decrease、其它 actor frame 和 rank monotonicity（或 shared-credit charge），独立初始化/共同身份、必要动作、完整尝试/响应覆盖、目标边界与 clock。可针对 actor 角色/共享 guard 做有限局部证明，无须枚举每个具体 actor 配置；但真实语义的 trace adequacy 仍必须独立证明。

## 3. CAS 的精确剩余界与唯一成功

令 $u=$ 尚处 phase1 的 actor 数，$w=$ 已由自身 CAS1 观察 C、等待 phase2 的 actor 数，$s\in\{C,T\}$。已 terminal 的局部 rank0；phase2 rank1；phase1 在 C 内 rank2、在 T 内 rank1。取

$$
 \Phi(s,u,w)=u+w+u\,\mathbf1_{s=C}.
$$

四行的变化（降量 $\Delta\Phi=\Phi-\Phi'$）：

| 行 | 组合状态转移 | $\Delta\Phi$ |
|---:|---|---:|
| 4 | $(C,u,w)\to(C,u-1,w+1)$ | 1 |
| 7 | $(C,u,w)\to(T,u,w-1)$ | $1+u$ |
| 5 | $(T,u,w)\to(T,u-1,w)$ | 1 |
| 8 | $(T,u,w)\to(T,u,w-1)$ | 1 |

行7中选中 actor 降1，共享成功还使全部未开始 phase1 actors 各降1；其余行只改变选中者的信用。每非终态 $u+w>0$ 有声明局部合同允许的下一 step，$\Phi=0$ 当且仅当全体 modeled outcomes 已确定。初态 $\Phi=2n$，故至多 $2n$ selected steps 达完整目标。

该上界在每个可达状态精确：T 下所有剩余 actor 各需一步，恰 $u+w$；C 下可以先让全部 $u$ actors 做 phase1，随后全部 $u+w$ waiters 做 phase2，恰 $2u+w=\Phi$（第一个 phase2 成功）。反向的最少剩余：T 下仍 $u+w$；C 下如 $w>0$，先由一名 waiter 成功，所有未完成各一步，恰 $u+w$；若 $w=0$，至少一名 actor 需两步，取 $u+1$。这些构造全部在声明调度关系中合法。

设 $z$ 为 terminalIncrement 累积，初态0。四行给出不变量 $z=\mathbf1_{s=T}$：唯一写入行7将 C→T，无回退。C 内 actor 不能不成功而 terminal；因此全体 modeled outcomes 决定必有这次成功。恰一个 Z、其余 X、没有 Completed，任意前缀至多一成功。非空及最大调度/完整响应是「恰一」而不仅是「至多一」的独立前提。

设首次成功前已有 $k$ 个不同 actor 做过 phase1（$1\le k\le n$）。成功前仍 C，任何 phase2 都会成功，故此前恰有 k 个 first steps；首次成功之后剩余 $n-1$ actors 各需一步。于是

$$
 t_{\mathrm{success}}=k+1,\qquad t_{\mathrm{all}}=n+k,\qquad
 2\le t_{\mathrm{success}}\le n+1,\quad n+1\le t_{\mathrm{all}}\le2n .
$$

每个 k 可由先选任意 k 名 actor 的 phase1 实现，故各界均 sharp。任意可达 C 前缀的成功剩余上界 $u+1$（先执行所有未开始的 phase1 再做一次 phase2），最少1（已有 waiter）或2（没有 waiter）。不能把成功 horizon 与全体 outcome horizon 混用。

## 4. 两 actor 归档单元校准、词数与匿名商

$n=2$ 时，从第一 actor 后的两种选择（先做自身 phase2、或先让对方做 phase1）及换名可穷尽全部最大词：

| word | A/B | 首次成功钟 | 两 actor modeled terminal 钟 A/B | 全体钟 |
|---|---|---:|---|---:|
| A1 A2 B1 | Z/X | 2 | 2/3 | 3 |
| A1 B1 A2 B2 | Z/X | 3 | 3/4 | 4 |
| A1 B1 B2 A2 | X/Z | 3 | 4/3 | 4 |
| B1 B2 A1 | X/Z | 2 | 3/2 | 3 |
| B1 A1 B2 A2 | X/Z | 3 | 4/3 | 4 |
| B1 A1 A2 B2 | Z/X | 3 | 3/4 | 4 |

每个 word 最终 T、总 terminal increment1；两种 joint outcome 各3个 word，非概率。长度0/1/2/3/4 的合法前缀词数为1/2/4/6/4（已终点词不再延长）。在 H=3 共6个前缀上成功均已发生，只有第一/第四行全体 modeled terminal，所以 H=3 不够完整 outcome，H=4 才保证。oneWinner/noDouble/noZero/noCompleted 六行均 PASS；aMustWin 在第1/2/6行 PASS，bMustWin 在第3/4/5行 PASS；twoEach 仅第1/4行 BAD，与独立的六调度 oracle 手算一致。全是同一 declared source-fragment 数学调度，不是实际已观测的 scheduler words。

一般 n 的最大 word 数按成功前 k 分类。k 次 phase1 的有序选择 $(n)_k=n!/(n-k)!$ 种；k 名 waiter 中任一可成为成功者；剩余 $n-1$ 名 actor 各一步、任意排列 $(n-1)!$ 种。每词唯一决定该三段，反之每个选择唯一形成合法词。因此

$$
 N_k=k(n)_k(n-1)!,\qquad N=\sum_{k=1}^n N_k .
$$

置换 actor 名给出每名成为唯一 winner 的词数 $N/n$（每个 k 也可用 $N_k/n$），仍不是调度概率。两 actor 各自的边缘 support 都为 $\{Z,X\}$，但 joint support 恰 $\{(Z,X),(X,Z)\}$；独立 product 伪造双胜/无胜，最终 T 亦不记录谁赢、哪个 prior retry 或实际 occurrence。

对仅关心匿名 progress、success count 与 modeled all-terminal 的需求，可取 $(s,u,w)$ 商。相同三元组有相同的 enabled **actor phase** 类型和相同 successor quantities/credit；任何 positive-count 类别可选真实模型中的相应 actor，故有限角色类别词的步骤可逐步提升。初态/目标及需核验的匿名观察保持。C 内 $u+w=n$ 有 $n+1$ 类；T 内唯一 winner 已完成，$u,w\ge0,u+w\le n-1$ 有 $n(n+1)/2$ 类，全部可达（先令指定 waiters 与 winner 做 phase1，再 winner success，后将指定 loser 完成）。总数 $(n+1)(n+2)/2$。对应的完整 actor 标号的局部阶段/终态状态数为 $2^n+n3^{n-1}$：C 中每名处 phase1/2，T 中 winner 任一，其他各为 phase1/2/loser done；同上构造证明均可达。n2 为6 anonymous vs10 labeled states。

这里的状态数仅指不携带完整历史、全局 step-clock 或 occurrence ledger 的局部配置；不同长度的前缀可能同匿名状态。该商证明剩余 rank/匿名角色转移，并不将实际 actor-labeled words、路径重数、每 actor witness、历史完成钟全部压成同一类。若需求要精确时钟值，须从初始化合格词长/另存时钟恢复；若需具体 winner、每 actor 成功/失败或 joint evidence，另保相应 actor/occurrence/资源身份和有序历史，不能因数值相同直接替换。

## 5. 明确的失效边界

- 允许 A 在 phase1 后永不再 offer/无限停顿，则正势可一直存在；排名并非物理 liveness。
- token 或当前值相同不能证真实 Arc/epoch 一致。若两 actor 分别在不同 C allocation 上工作，可各自成功。
- 外部 reset T→C 会破坏单调信用、可再次成功；即使无回退，未列 actor 抢走 C→T，也可使原两 actor 都 X。
- 初态 T 时全体各一步 X、零成功；ACTIVE 需其它行且可有 Completed。改变作用域/初态不是原证明的反例。

归档方法中的真实 lookup、外部写入/资源生命期、实际 CAS 进度与外层尾部仍各是独立义务；方法实际完成/物理 elapsed time、native cancellation 信号及 publication/cache 没有从这个 finite selected-step rank 获得资格。文中未运行源码、测试或真实探针；n-actor 的界、词数和匿名商是固定四行条件模型的数学定理，不是实际并发保证或性能测量。
