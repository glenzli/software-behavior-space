# 固定串行夹具上的多步监视与需求相关保留信息

[局部连接](partial-glue.md) · [单次方法评估](assessment-method.md) ·
[时域秩](horizon-rank.md) · [本轮归档](../experiments/fixture-assessment/REPORT.md)。

本入口共享一份固定来源准入，**分开两个有严格不同适用范围的模型验收**。
复验阶段61 的完整模型连接、阶段58/59 的 collectRetired 精确条件单次
行及原独立监视器；不修改来源资格、已有提供者名册或实际运行权限。
旧 Stage58/59 composition 仍为 NOT_QUALIFIED。

## 1. 固定 collect-only 完成边界与监视器残余

固定阶段38 单 owner、同一 fixture epoch、两 reader slot、外部 A/B 保活、
最多三次既有 publish 的完整模型。先明确从模型初态到所选入口的合格
初始化路径和保留 frame。本轮从 state0、74 或25 开始监视；74 与25 的
先前旧模型路径不是新 Stage58/59 资格化的真实 publish 链。所选后续
动作仅连续 collect，无环境插入。完成时钟只计该声明模型中完整的
collect 方法一次（false 正常返回也计一次）。不计实际物理时间或微步。

设 $n$ 是读者数，$b$ 是退休向量非空位。旧 collect 的完整模型后继
具有幂等性，保持 fuel、current、callback、readers、slots；零读者时
清空 retired，否则保持完整列表。阶段58 的条件 journal 在 $n=0$ 时
始终有一次 clear WRITE，即使 $b=false$；这是源投影操作出现，而非
实际物理内存写入或析构计数。

将监视器残余 $c$ 定义为从**所声明监视起点**的 clear 操作数（不是源
存储，也不自动知道同 epoch 更早历史）。上限 $K$ 时

$$
c' = \min(K+1,c+\mathbf1_{n=0}),
\qquad \operatorname{bad}\iff c'>K.
$$

在闭合 collect-only 小产品中用既有三值 monitor 核对原 journal、
独立末态谓词及 clear 条件；用既有 rank 的父链、闭包和最小距离核验
首次失效完整方法。生成产品直接按已获证的首次后态和固定点构造，
不寻找新策略、不枚举所有长度。独立复查使用 rank.verify，不调用
rank.issue 重建候选秩。若最短坏/未知/阻塞都不存在且闭合已核验，
对应模型每个有限完整长度安全；不是无限真实调度或运行进度证明。

零读者且初始空退休列表时，前后完整模型态和 true 返回始终相同，却
每次都出现一次 clear；至多一次 clear 的独立事件需求在第二个已完成
方法违反。不能从状态幂等推出监视器变换幂等。另一个末态不变量需求
在同模型每个有限完整长度安全，两个需求必须分别判断。

对固定计划 collect、publish:A、collect，在 state25 的第一个 collect
false 正常完成后，恰到 Stage59 已声明但未资格化的 publish 点
(before=(1,true), sessionSymbol=A)。记录前一已完成方法数1，下一
完成时钟、后继、结果和 journal 均 null；剩余 collect 未求值。
不将未知尝试计为第2个完成方法，也不借 Stage38 旧 publish 记录
悄悄填充当前 adapter 缺口。整条声明序列 UNKNOWN。

## 2. 固定模型反查：信息事实并非默认观察权限

独立于上述 collect-only 来源完成评估，使用 Stage38 已获证完整旧模型
作小规模信息需求对照。模型含九个候选事实：读者计数、是否零读者、
是否恰一读者、退休非空位、两个 slot 占用位、current、fuel、完整
有序 retired。保留事实集合 $F$ 定义人工连接：下一个源边可从任何与
当前状态在 $F$ 上取值相等的完整模型态开始。该上模型含原模型路径及
人工连接，不能把人工连接当成真实源见证。保持更多事实只会删除人工
连接，不会删除真实合格边。每个风险路径可由中间连接不相等的事实
集合解释；真实坏路径可完全没有此类阻断事实。

只在已声明的同一旧模型、同一动作机会和要求下解释此结果。固定事实
单位代价1 是本候选族中的对照，不是实际观测耗时、信息位数或允许读
用户内存。不同边界的事实选择是不同限制；早先丢失的真实世界关联
不能靠后面从另一世界重读数值修复。

- G1：false collect 后 release:0，再 collect 成功。所有合法 release0
  中有 36 个单读者起点成功，96 个两读者起点真实模型失败，故不能
  普遍保证。对独立选定的36个合法安全起点，若只要求已准入 release
  的结果，最少一个候选事实为 readerCount；若还要求所有表示的入口
  都提供 release0，则至少两个事实，例如 readerCount+slot0Active。
  分两个边界选择事实的最小代价分别2、3。
- G2：已成功 collect 后，在固定旧模型所有许可的非 publish 命令下，
  后续 collect 始终成功。70 个成功后态保持 retired 空；最少候选事实
  可用 retiredNonempty 或 retiredOrdered。state24 和28 在其它七个
  候选事实全部相同，唯退休列表为空/非空不同，后者 collect false。
  因此在该人工连接口径中不能同时丢这两个事实。无需实际新传感器；
  已获证的空列表 frame 不变量也可以维持这项信息。
- G3：成功后仅连续 collect，不得重复 clear。70个起点中的10个零读者
  有真实条件模型两次 clear，任何事实精细化都不会消除。其余60个
  非零读者区域在 collect-only scope 中安全；最少事实 readerCount
  或 readerZero。若还允许 release，所有70个起点均可通过合法释放
  到零后两次 clear；不可外推到任意非 publish 词。

证书不跑通用优化器。固定九事实枚举的参考结论被压为19个包含极小
合格事实集和11个包含极大失败事实集；逐一独立核验合格集的完整旧
模型关系和失败集的人工连接/真实模型反例，验证所有512个布尔事实
掩码恰被上闭合合格或下闭合失败覆盖。两边界 G1 只在已知存在可行解的
单位预算≤3内复核，没有大词枚举。中间人工连接与全部保留事实、阻断事实
和旧边身份可回查；这些数值不是软件实际故障，也不是任意黑盒观测的
全局最优。

## 复验

    python3 -B scripts/fixture_assessment.py --proof
    python3 -B scripts/fixture_assessment.py --check experiments/fixture-assessment/receipts/proof.json
    python3 -B -m unittest discover -s test/fixture_assessment -v

该固定证书不注册为运行提供者，不提升 Stage57 Rust、Stage58 publish
或真实跨调用资格；没有原生、源码解析、应用执行或新增实际行。
