# SBS × Paint：局部树重排余式与跨提交边界的充分契约

固定源 6f740969ae0c6188e6845a9d62995f7890981669。上一轮在 Storybook 验证 guarded frame，这次换成 Paint 的真实 prepareLayerDrag → layerDropDestination → reorderLayers → EditorStore.edit。研究两件事：(i) 合法局部移动在什么精确摘要下保证整个树仍有效；(ii) 为什么这还不足以保证调用方的更新不被其他副作用干扰。数学定理、固定源码条件映射、原件隔离执行分别给出。不是发现了已生产复现的 UI bug，也不是建议移除现有验证。无仓库写入、React/native App 构建、Codex、Lean 或联网。

## 1. 固定源与 admitted domain

- src/editor/layers.ts:14–28 findLayer 定位层的 stack/index/parents/clip kind；:37–53 selectedRoots 遇到已选项停止向其下递归，否则遍历 clip 和 group children；:122–129 checkLayerTree 递归检查 depth 与 count。
- src/editor/layer-reorder.ts:14–29 群高及 prepare，拒空选择、选中 root 或其祖先 locked、混合普通与剪贴选择、不同 clip stack；返回原 root、已选 location refs、ID Set、clip kind、移动子树最大高度。:31–44 目标守卫与目标 owner/stack/index；:46–67 对原 tree 做 remove→recursive rewrite→insert。
- src/ui/useLayerDrag.ts:92–114 finish，在调用 reorder 和 edit 前检查当前 root layers 引用与捕获引用相同；传给 editor.edit 的 updater 是返回 { ...doc,layers } 的闭包，其中 layers 已提前计算。
- src/editor/store.ts:140–145 commitPreview，:153–164 edit（先 commitPreview，再 update/validate，再 commit），:124–138 commit（history/state 后 publish），:53–64 publish（设置 snapshot 后同步调用 listeners）。
- src/editor/document.ts 定义普通层、组、剪贴调整的结构。冻结 source SHA 在 check.mjs 和 results.json。四个主要运行文件当前 live 与固定 bytes 相同；document.ts 当前 live 不同，且这里只用冻结类型边界/显式构造器 mock，绝不继承文档其他当前逻辑。

限定 domain：有限无环有序树/森林；所有层 ID 全局非空且唯一；一个 group 有 ordinary child stack，非 adjustment 可有 adjustment-only clip stack；调整层不递归；普通记录、稠密数组、标准 Array/Set/reference/对象 spread 语义，属性访问无 proxy/getter/隐藏回调或异常；同一不可变逻辑 capture，prepare 输出字段真实且未篡改，opaque 非结构 payload 不被这些操作修改。原树 depth≤12/count≤256。锁语义按源码：禁止 selected root 及其祖先锁定、目标祖先锁定、inside 目标组自身锁定；不是擅自强化成一个组内所有被携带后代均需解锁。普通 sibling drop 到 locked target 的旁边不由这条规则禁止。

这些 domain 条件不是运行时 TS 类型声明自动保证；特别是根引用相等不保证 descendants 的不可变性，checkLayerTree 也不保证 ID 唯一或正确 clip kind。全程序的 owner 及合法输入闭包未证明。

## 2. 一条真正的 source-derived 全局深度余式

记普通 stack 中群高度函数 H：非 group 的 H=0；group 的 H(g)=1+max(0,各 ordinary child 高度)。整座森林的高 D(T)=max(0,root 中各层 H)。这正是 checkLayerTree 的 depth 语义：空组也增加一级，因为递归调用了空 children stack；clip 调整不增加普通树深。计数 C(T) 统计所有普通层和其 clip 调整层。

prepare 的 selectedRoots 抽出反链 M（没有一个 root 是另一个的后代）。证明：遇到匹配 ID 时追加该 occurrence 并不访问其 descendants；若未匹配才沿两类边继续。因此所选 root 各自代表一棵完整、两两不交的子树；普通 group root 包括自己的 children/clips，选根与其显式选中后代不会重复移动。ID 唯一保证 findLayer/drag.ids 的匹配指向同一真实 occurrence。若 prepare 正常，M 非空且 kind/lock 条件有效。

删除 M 后留下森林 T₀（这些 subtree 作为 incoming 保留）。定义 H_M=max{H(m):m∈M}。设目标普通 stack 深度为 h（root h=0；一个组 children 的 h=该组祖先数+1；相邻普通层的 stack h=该目标的祖先数）。destination guard 排除 target 本身或其任何 parent 属于 M，因此目标 owner 在 T₀ 仍存在；若 root 目标则 root sentinel 永远在。clip 选择仅可在原同一 clip stack 内排序，不允许 inside/root/cross stack。注意 parent stack key 必须包括 (ownerId, clip/ordinary kind)：同一个 group 可同时拥有 children 与 clips，单 ownerId 不是唯一 insertion port。

**定理 A（精确深度余式）。** 对上述普通移动、同一合法捕获、真实 prepare 和 surviving destination，rewrite+insert 后 T' 满足

    D(T') = max(D(T₀), h + H_M).
    C(T') = C(T).

且所有 ID 的 occurrence 恰保留一次、移动 root 对象引用/其 subtree 原样保留、未移动 siblings 的相对顺序不变。对合法同 clip-stack 重排，D(T')=D(T)，C(T')=C(T)。

证明：

1. rewrite 每个 stack 过滤 drag.ids；因 M 反链、ID 唯一，恰删除这些根及整个 descendant subtree。对被删根不递归，因此其引用内容仍在 incoming，未删普通位置或 clip 位置递归处理。对每个 surviving owner，展开仅改变 child/clip 指针的浅拷贝，不修改 layer ID 或 opaque payload。
2. ownerId 及 clip flag 同时匹配，且目标 owner surviving/唯一，恰在一个 stack 插入 M 一次（null owner 只对应 root）。所以是同一批 occurrence 从旧位置移到新位置，count/唯一性保持。insertAt 为旧目标 index 之前未删除元素个数，等于删除之后目标栈的正确插入下标，原选择遍历顺序为 incoming 顺序。因 filter 不改变 surviving 顺序，其他 sibling 相对次序不变。
3. 在普通移动中，T₀ 的 surviving group 层级不变；新加入的每棵 m 从深度 h 开始，其最深 group stack 层级恰 h+H(m)（对非 group，目标 stack 本身的深度 h 即可达到）。这个最大值与 T₀ 最大层级取 max 即公式。若 clip 移动只涉及同一调整栈，任何普通祖先链不变，公式退化为原 D。count 是每个 occurrence 贡献 1，已由第2步。
4. 原 T 合法时 D(T₀)≤D(T)≤L=12 且 C(T)≤256。所以在其余目标/锁/身份前提满足时，保持全局 depth 的充要条件就是 h+H_M≤L。无需在符号目标选择时枚举所有树节点的最终搭配。count 已由守恒，不需新增计数约束。若初始非法，则仍需证明 D(T₀)≤L，不能仅检查移动部分。

真实 source 正好计算 H_M，inside guard 检查 target.parents.length+1+drag.depth，sibling guard 检查 target.parents.length+drag.depth；root 目标不另查高度，因为 h=0 且原捕获已合法。clip 只检 stack identity/kind。这个余式相较完整 rewrite 后再查树：在已具备真实 certificate 和原树合法性情况下，只需目标深度 h 与移动最大高度 H_M 即可决定全域 depth validity；不能据此删除原件下游 defensive check，后者仍保护不可信接口/整个编辑来源。

**最小类别（针对所有可能 destination 深度）**：对固定 L 的合法高度整数 0..L，若只要求在任意目标深度 h∈{0,…,L} 判断深度有效性，则 H_M 的 13 个值两两可区分。任取 0≤a<b≤L，选 h=L−a，a+h=L 通过，b+h>L 拒绝。实际可构造两棵合法初始树：独立移动 subtree 高 a 或 b，再放一个长度 h 的目标 group 链，选择 inside 最深目标；两棵初始树均不超过 L，ID/锁条件均满足。所以任何对所有这种 context 都保真的单独移动摘要必须区分 these 13 classes，H_M 恰充分。固定一个 h 后仅需 pass/fail 一 bit；因此不主张整个 LayerDrag 或任意查询存在唯一最粗商。checker 真实核验所有 78 对高度类的两侧 context（156 次 prepare/guard）。它们是这个必要性证明的有限原件佐证，不是通过有限树采样建立普遍结构定理。

## 3. 接口条件不是多余细节：三个真实原函数反例

这些是显式非法/过期输入构造，**不是当前产品普通交互已产生的错误**。均执行冻结 TS 原函数，无虚拟业务逻辑替代。

- **伪造高度**：初始森林有一个高1的 empty group 移动根，加一棵目标高12 的链。合法 prepare 返回 depth=1；drop inside 最深组（h=12）被拒。人为只将 LayerDrag.depth 改为0（root、items、IDs 未改），destination 接受，真实 rewrite 输出 D=13，checkLayerTree 拒绝。命题 A 需要 authenticated producer summary，不能信任形状正确的可变 struct。下游 validator 是有效防线，但只在这类深度/计数上。
- **陈旧锁权**：原普通根 [a,b]；prepare a（未锁定）；随后示例人为原地锁 a，root reference 仍同一。重新 prepare 会拒绝，而缓存 drag 实际仍将 a 移至 b 之后，结果 [b,a]，checkLayerTree 接受。这里暴露「root identity freshness⇒所有 capability 成立」的错误推论：必须有递归 snapshot 不可变/针对 selected read-set 的版本保障，或者重新检查受影响锁谓词。若程序别处确实完全禁止原地 mutation，可以独立证明并闭合此契约，不从该测试推断现实有违规 mutation。
- **非唯一 owner ID**：故意非法 [a,group(g),group(g)]，原 checkLayerTree 返回3，因为只查 depth/count。prepare a，drop inside g；两个同 ID ordinary ports 均匹配，真实重写将同一个 a 引用插入两处，返回 count4，validator 亦接受。故唯一 owner 和 stack kind 是 global count conservation 的真实前提，不是可丢弃的业务装饰。已有文件加载可能拒重 ID，而完整所有 writer 的唯一性保障没有在本次研究闭合。

一个候选局部接口 A 可供上层使用：root identity 或 verified revision、真实 selected antichain identities/subtree 边界、lock/read-set epoch、kind+stack owner、H_M、原 count/depth 不变式证明；目标阶段以 owner surviving+kind+lock+depth cut 产生 placement certificate。若唯一性、immutability 或 prepare provenance缺失，则这一 structural guarantee 返回 UNKNOWN 或重新提取验证，不把 validator 的 depth/count 成功等同所有性质成立。源码另有 clip kind 等类型 guard；本研究的 plain-data admitted domain 明确声明这些边界。

## 4. 结构安全不是组合更新安全：source commit boundary 的精确缺口

即使 A 在同一个 T 上证明 reorder 正确，调用方把提前计算的 T' 应用于另一棵 T_new，不能推出保留 T_new 的其他编辑。若全局要求「只移动选定根，其他在应用时已合法完成的修改仍保留」，还要让实际 update 的 prestate 同一真实 T，或证明自 T 后的变动与 move 可交换并重新构造结果。前面的树 theorem 与此合同正交。

实际 finish 的 root identity check 在 reorder 之前，随后 editor.edit(... doc => ({ ...doc, layers }))。edit 的第一步不是直接 update，而是 commitPreview：已有 preview 则先清槽、commit、publish；publish 调用任意注册 listeners。之后才将实际当前 state.doc 传给 updater。纯 module 的无写 contract 不能跨这个未知 callback 自动传播 freshness。EditorStore 的 public listener 接口也未限定 callback 不重入。

受控原 TS 运行（使用真实 EditorStore、真实 reorder，mock 只提供 blankDocument/newId，plans/mask 未调用）：

1. root [a,b]，先 preview b 的 metadata；捕获 preview root、prepare a，前置 root reference check **通过**；合法 reorder 提前算出 [b,a]。
2. 注册一次性受控 listener；outer edit 的 commitPreview 发布 v2 [a,b]；listener 同步重入真实 edit 新增 c，发布 v3 [a,b,c]。
3. outer edit 继续，将 updater 捕获的旧 [b,a] 放入当前 doc；真实 checkLayerTree 通过，发布 v4 [b,a]。合法 intervening c 被覆盖。

这个 trace 是真实冻结 Store API 在明确 listener 场景下的 lower witness，反驳「前置根引用检查 + 局部正确 reorder + 最终 structure valid，必然不丢 intervening update」的充分性。它并未运行 React 框架或证明实际 UI preview/disabled、pointer 事件及所有 listener 可构成同一场景，不能报 production 已复现。由源可得的修正义务是：最后一个可能改变 root 的 effect 后再次验证 capture token（或者将 reorder 在已验证的当前 root 上重新推导），或为 enclosing callback 证明 no-reentry 且实际 preview commit 不换回不相关 root。前置一次 check 不证明其后一直成立。如果有 arbitrary subscriber 可同步 reenter，则每个 publish 都是可能的新干预切点。

**终端状态也不够。** 同一真实 edit 的三个退出前缀不同：

- 未有 preview 时，纯 updater 提出上述非法 depth13，validation 抛错；受控测试 version 1→1，发布0，未落无效 tree。
- 已有合法 preview 时，对同样非法候选，先正常 commit/publish preview，再 validation 抛错；version 1→2，preview false，undoLabel=preview-edit，发布1；无效 tree 不落，但此前 preview effect 确实存在。
- 无 preview、合法 reorder 已 commit/settings snapshot 后，受控 listener 抛 FIXTURE_LISTENER_FAILURE。edit 抛出，version 1→2，真实 [b,a] 已写入 store。它是提交后的错误，不是 precommit validation rejection。

实际源序证明的结构安全结论仅在已验证旧 tree、无绕过 check 的 candidate、没有额外未受控 writer/throw 等约束下传播。不能把一切 error 都缩成 rejection-no-effect；如需该合同，至少需区分是否 preview committed、requested edit 是否真正 committed、在哪个 publish listener 发生后置错误；额外外部效果/持久文件不在本次前端模型中。一个合法 no-preview reorder fixture 确认 version+1、发布一次、selectedId=a，作为正常路径 lower；未证明所有正常 UI 路径都这样。

## 5. 检查器及结论范围

    node check.mjs > replay.json
    cmp replay.json results.json

两次输出完全一致。冻结 5 个文件完整 SHA，12 个函数/方法 AST slice SHA 与行段，固定现有 TS6.0.3 工具 SHA。checker 使用 TS compiler AST 检查具体 guards、recursive traversal、fresh array filter/map、唯一 insertion key、store 中调用顺序等；结构性 AST matcher 不等同完整别名/JavaScript semantics proof，typed domain contracts 承担隐式属性/array runtime assumptions。源 rewrite 中只检出 fresh next.splice，无对 input 的显式 assignment；selectedRoots 只写 fresh result.push；prepare 无这些 mutator。未知外部实施仍明确未证。私有 guard variant 删除 inside depth 拟使用原 proof 时被 AST matcher 拒绝，未改源码。

独立字级 oracle 将每个普通/clip stack 表成 owner+kind→有序 ID 词，selected antichain 根据祖先路径抽取，删除 ID 后对唯一 surviving port 拼接；它与递归 source clone 实现不同。共 4,234 次原件组合检查（1,620 prepare 拒绝；2,614 prepare 成功，其中1,839 drop 拒绝、775 合法；759 ordinary、16 clip、140 output reference 不变），含额外12 depth 边界和1 count=256 边界测试。合法结果的 stack word、ID 集合、actual checker count、精确深度 max 公式、移动 root 引用、input unchanged 全相符。另有78对不同 H_M 实际 guard context、三个非法/陈旧 capability 反例、preview/validation/error/reentry/正常 commit 实际 store fixtures。所有执行是内存 TS 原件函数，明确 mock 及条件，无应用、原生持久化或生产可达性测试。未测时钟性能、未称普适 solver superiority。

可复用的数学价值：在一个真实源中，合法性可精确分解为 capture provenance/唯一端口/锁与 kind 守卫/一个深度余式/计数守恒；后续 compositional freshness/效果合同是另一条 proof obligation。即使静态局部约束已完全关闭，也不能用它替代调用效果导致的 owner/version 关系。无需把整个 application 一次性抽成全状态积；针对这个 query 验证这些边界即可。
