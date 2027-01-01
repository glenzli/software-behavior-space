# 从已资格化 typed AST 到有序 primitive 符号关系（阶段80）

该层不扩大来源资格：复用固定归档 Wave header/source/AST、原 Stage58 scalar 资格及原 Stage72 已独立复验 retained-owner source proof。实际库函数体、当前 caller typed AST、initialize/production/runtime、最后 strong owner effects、其它线程和后续动作不因此获证。只在旧明确完整 projected frame 和正常 primitive responses 条件下建立符号关系。实际运行 UNKNOWN，actual Rminus=[]、Rplus=OPEN，未签发新 source 资格或实际行。

## 精确来源端口与最小解释器

[来源 owner](../src/primitive_effect/wave.mjs)只读取固定归档资料，绑定原已验 source/header/AST/receipt SHA、scope/source/qualification/semantic refs、原 owner/epoch 和现有 typed frontend/primitive contract。旧 qualified-cut、cpp_qualification、raii_release、行为 parser 保持原字节。不尝试改宽旧 generic Clang lower（旧 Wave genericLower 为 UNKNOWN），不调用当前 source checker、编译、源程序或 native 测试。

现有 `raii_release/admission.load` 从固定 archive 入库；`inspectRelease` 重核 typed destructor RMW 和 reference owner 构造绑定，复用 `cpp_qualification/frontend.inspect` 的完整 collect AST guard/branch/ordered event roster。fixture caller reset 是归档 reviewed text + 原条件标准 optional 合同，caller AST absent，不视为真实当前 caller。其余外部库语义、normal response 和全部已声明投影的 frame 由原 retained-frame scope 的明确前提绑定：同一 owner lifetime/epoch、独立 A/B designated retained control blocks、live selected slot、无外部/alias/reentry 干扰、无 last-owner payload destruction/resource failure、条件正常标准库操作。AST spelling、void/noexcept、相同 pointer 或不出现字段的文本都不能代替此前提。

[primitive interpreter](../src/primitive_effect/tape.mjs)仅处理明确已验事件角色和小 term grammar。原 typed recognizer 负责 declaration/member receiver/argument/order 及完整源 control/response roster；该解释器本身只代入已提供的 op tape 和 source-supported scope，并非任意 tape 的完整 AST 授权。不一致 tape 即使给出数学候选也须由 sourceInputs、完整 branch admission、calibration、独立重放共同拒绝。所有 location/event 以稳定 field source anchor、owner/epoch、primitive catalogue/context/source anchor 绑定。Read.owner_ 为经构造绑定的引用，Read.session_ 为借用 local；header owner fields 与 fixture caller-model slots、fuel 明确分开，不能混同物理地址。

每条完整路径以 symbolic full projected store 为起始，执行有序 primitive：

1. load SeqCst 产生唯一 SSA r0；在已声明 serial/no external writer 条件下，r0 等于当前 store count（非任何 caller 的早先 n）。guard 明确从该已读寄存器比较 typed zero，receipt 保存原 SSA guard 与已替换的表达式；不是重新读取源字段。
2. zero path 的 clear 将整个有序 projected V 写 Empty，保留完整 WRITE expression 事件，即使 V 原来为空；nonzero path 不写 V。
3. empty() 读**当前** store 的 V，产生 SSA r1；normal method return 读取 r1。旧 scalar projection 把 Empty 映射到非空位 false、IsEmpty(Empty) 映射到 true、IsEmpty(V) 映射成 not(b)。生成 guard/更新/结果交回已有 scalar IR normalize/check，不新增解算器。
4. 另一条 enclosing reset tape 明确使用 caller engaged/positive count/occupied precondition、typed same-owner SeqCst fetch_sub unit old/new（old result discarded 仍有 read）、已资格化 optional reset 完成才将 selected slot 置 absent。typed destructor body 单独没有完整 method clock。只在原 normal enclosing reset 完成、完整同 owner/epoch intermediate seam 下把 symbolic store 传给 collect；非正常/OPEN response 无自动 fallthrough。

实际生成 guard、store term 和 ordered events 后才用旧 source row/旧 scalar outcomes 作独立校准，不以旧返回值、需求结果或边界计数拟合公式。projected may-write/保留 frame 仅在独立已有 complete normal response/frame 权威下成立，不等于物理完整 footprint。未知 primitive、作用域/frame/identity 不成立或未知 cleanup 时保留可用条件前缀，whole post/response/exit/clock null，Rplus OPEN，不从 lexical fields 猜 bounded havoc 或 identity；如将来另有独立完整 footprint 证据，可考虑受限 upper havoc，在本层不伪造。

## 机械生成的关系与目标支持

符号有序 V 只需两种 term：原完整 ordered input 和 Empty，任意 vector/ownership/append 不在新通用语义内。设 N 是 qualified before pair readers，o=(N=1)，b=nonempty(V)。完整 reset 后 count=N−1、V 不变；collect guard 由实际 load current count 得 eq(N−1,0)，仅旧 eligible positive n 域能化为 o。其机械推出的两个 complete conditional branch：

| guard | final ordered V | return | final V=before V | final contains L | clear occurrence |
|---|---|---|---|---|---|
| N−1=0 | Empty | true | IsEmpty(V) | false | 1 |
| N−1≠0 | 同一 V | IsEmpty(V) | true | ContainsLiteral(V,L) | 0 |

有序向量恒等/成员结论来自同一 full-frame store 代数，而不是前后边缘分布笛卡尔积、hash 或无序集合相等。方法 clock 是 enclosing reset+collect 两个已资格化完成（2），而非6/7条事件或实际耗时。clear 源表达式次数不是实际物理写字节或析构数。已资格化 branch 的 may-read/write 与每个目标所需观察是不同对象。

proof `WAVE_CONDITIONAL_PAIR_SYMBOLIC_ROLE_MAP_V1` 暴露 before/middle/final count、完整 V 与 slots、nonempty expressions、load SSA/guard、return、clear count、joint equality、membership、method clock 及有序事件、primitive/context/source/parent qualification refs。sufficientTermSupports **仅为选定已资格化 branch 后各表达式的自由变量充分支持**；全路径 selector/guard、缺口/观察授权、source response/frame 证据不能因此省略，也不声称全局最小或依据其消去有序 effect。后续查询可消费该 generated role map，不把旧手写 goal 值公式当新 normativity；本期未改变 Stage76/79 evaluator、持久 provider 或旧 Stage78 repeated seam。

publish AST 只保有12个 syntax sites，0 semantic rows。store 外层节点早于其子 get 的 AST preorder 不代表运行效应顺序；std::move 语法不是已确认的 ownership transfer，outer false 仍有 nested collect、潜在参数 cleanup 与响应未证。没有完整 may-write/alias/response 资格时 whole method OPEN。

## 离线验收入口

    node scripts/wave_primitive_effect.mjs > /tmp/wave-primitive-proof.json
    node scripts/wave_primitive_effect.mjs --check experiments/wave-primitive-effect/receipts/proof.json

只固定归档读、既有 typed recognizers、符号解释及归档比较；独立重放核对整个 certificate，checked 是本数学派生证书复验，不是新 source qualifier 或当前应用验收。不接受动态 AST、源文件或 caller 输入。输出 bounded 4 MiB。见 [报告](../experiments/wave-primitive-effect/REPORT.md)。
