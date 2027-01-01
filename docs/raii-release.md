# 同一 owner 的 RAII release/reset 与 collect 完成关系

[实验报告](../experiments/raii-release/REPORT.md) · [独立请求](../experiments/raii-release/request.json) · [源码证书](../experiments/raii-release/receipts/proof.json) · [可选旧历史校准](../experiments/raii-release/receipts/historical-calibration.json)

区别三个范围：当前 Wave header 的字节匹配归档 typed declaration AST；当前
header 在明确的旧 retained-owner 串行夹具内的条件完整动作关系；真实测试与
应用调用。前二者可核验具体局部结构；第三者仍 OPEN。本期不重跑 Clang、
应用、真实测试或原件，不升级阶段58原 collect 的 composition 权限。

## 1. 资格和入口边界

[准入](../src/raii_release/admission.mjs)要求所给 header 与阶段38原字节相同，
使用既有 filtered Clang declaration AST（含捕获 stub），不冒充当前编译结果。
[独立 typed 检查](../src/raii_release/frontend.mjs)逐项核对 `Read` 的外层 owner
引用和直接 this 成员链；constructor 的参数、`owner_` 初始化和同一 reader
field ID 的 fetch_add、borrowed callback load，及 destructor 的单一
`fetch_sub(1, std::memory_order_seq_cst)` RMW、literal cast/receiver/order。
`Read` 没有 bases，仅 reference 与 raw pointer 成员，声明 copy/assignment
删除且没有 move 声明；destructor typed noexcept 并不另行保证实际环境成功。
不持久化 Clang 进程地址。外部原子、optional、vector 等的实现体不在 AST 内，
其标准操作的投影含义是固定夹具明确条件，不代替标准库全语义。

析构函数本体的 RMW **不是**一个可任意独立调用的 release 动作。旧捕获
`Fixture::run` 固定调用者源文本、两槽 `std::optional<Read>`、同一 owner emplace、
`8/9` 对应 `slot[0/1]`，且在 reset 前有 engaged guard，逐个源 span 核对。
没有调用者 typed AST；仅在固定已审查 caller 及下述标准 optional 条件下，
一个 admitted engaged reset 完成消耗一次这个 `Read` 出现，成为完整外层第1步。
对象成员析构、optional 内部 engaged 标志时序或实际线程时点不在时钟内；
slot absent 是 reset *完成*的投影事实，旧 `null` 输出是无返回值记号，不是
borrowing 指针的 null。另一个同 owner 的完整 collect return 才是第2步。

## 2. 同一作用域、完整投影 frame 与显式 offer

仅在阶段38已冻结的252个完整夹具状态（作为已声明 carrier，不推导新全局
可达性）和新明确的同 owner/epoch 完整调用合同内：

- one stable owner outlives all Reads；每个 engaged 槽持有恰一个同 owner
  已完成构造且未消耗的 Read 出现。无 copy/move/复用/重复析构；在完整 caller
  边界 n=活跃槽数，\(0\le n\le2\)。`X` 表示 absent，`N` 是 live null borrow，
  不能合并。只在目标槽 engaged 且 n>0 允许 reset，RMW 减1无 uint32 wrap；
  n=活跃数并不声称在 C++ 生命周期内部微步一直成立。
- A/B 是两个稳定、不同 pointee 及指定 strong control block；所有模型中
  current/retired 的各 A/B 符号共享其对应外部保留强 owner，不许可同 pointee
  不同 control block、不合格 owning alias、最后 owner/payload 析构或重入。
  标准原子及 optional 正常完成、无资源失败、无外部干扰（两完整动作串行）
  要求独立成立。物理内存、引用计数的全部效果和真实调度不在投影 frame 内。
- full projected state `fuel,current,callback,retired ordered vector,readers,slots`。
  Release 只改变 readers 与选中 slot 的完成占据位；fuel/current/callback、
  有序 retired 向量和另一槽保留。Collect 只在 n_r=0 执行 clear，否则向量保留；
  其它投影字段保留。即使向量本来为空，n_r=0 的 clear 仍有 WRITE 事件。

[关系计算](../src/raii_release/relation.mjs)以 pinned carrier 的状态值为名册，
独立源规则计算后继并核对同域完整状态与 frame；**不读取旧图 edges 或 native
rows 来产生这一关系**。显式 offer 是上述夹具的 exact guard，与语义未知区分：
504 个 state/slot 申请中352个条件完整 reset、152个 offer=false；后者在语义
关系上仍 OPEN，不声称实际 throw/reject/no-op。当前物理/其它 carrier 仍 OPEN。
每个行身份和 release/collect seam 绑定新 scopeRef、symbolic owner/epoch、
完整中间状态及 distinct projected location；选中对象出现为本假设入口内符号，
相同状态值并不证明真实对象的历史身份或任意多次调用时同一 generation。

## 3. 明确两步连接

令 b 为**开始 release 前** retired 非空，n 为开始的 reader count。在上节
合格 offer 内，release 后 \(n_r=n-1\)、\(b_r=b\)。Same-owner serial collect
检查 \(n_r=0\)，条件全后态向量为空当且仅当之前为空或 n_r=0，故

\[
 b_{\mathrm{final}}=b\wedge (n>1), \qquad
 \mathrm{ok}=\neg b\vee (n=1).
\]

不将两个操作视为同一原子动作，不允许外部读/发布/删除等在 seam 干扰。
Collect 的独立 AST roster 与旧阶段58六格及有序 effect/return 完整对照；
旧投影证明只供这个新 scope 的 explicit lift，另用完整向量和 frame 连接。
原阶段58仍 NOT_QUALIFIED composition，当前 chain 只对本新条件 scope 合格，
不是原 sourceRef 的通用组合或实际应用保证。旧历史校准可选，另查所有352旧
release 边界 before/after/out 及相应128个不同旧独立 collect 边界；两个旧记录
是在分别重建的夹具中，不能被拼作真实观测的连续两步、也不新增实际源行。
Routine source check 不复跑旧源码资格/原生历史；其 exact proof/AST/graph pins
独立复用，历史校准仅额外消费此前记录。

真实当前测试 `inFlightReadSurvivesReplaceAndStop` 的原字节仅作语法缺口。
外部 first/second handles 被 reset，最后 clear 可能涉及 last-owner custom
deleter/delete（测试意图断言 `destroyed==2`）；控制块、隐藏强 owner、正常
析构/析构副作用/重入尚未资格化。`assert` 内包含实际 publish/collect，NDEBUG
与当前预处理/编译、线程/semaphore/join 和 caller AST 都是必要补证。
真实生产 Qt callback、动态调用和 lifetime/并发 frame 也保持 OPEN；语法
位置或公开测试源码本身不是已运行测试结果。

核验见[报告](../experiments/raii-release/REPORT.md)。实际 runtime UNKNOWN。
